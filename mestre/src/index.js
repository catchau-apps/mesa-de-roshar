/* =========================================================================
   Mestre virtual da Mesa de Roshar — Cloudflare Worker + Durable Object.

   Cada mesa é uma "Sala" (Durable Object) com o estado da campanha. Os
   jogadores entram por WebSocket; quando todos agiram (ou alguém pede), a
   Sala chama a IA (Gemini, com Groq de reserva) e manda a narração a todos.
   ========================================================================= */

import { DurableObject } from 'cloudflare:workers';
import { perguntarAoMestre } from './ia.js';
import { montarPedido, periciasDoJogo, condicoesDoJogo } from './prompt.js';
import { limparDuvida, montarDuvida, arrumarResposta, montarTermos, termosValidos, limparTermos } from './duvida.js';

const LIMITE_DUVIDAS = 400;   // perguntas por dia, somando todo o grupo

const LOG_MAXIMO = 300;       // entradas guardadas por mesa
const LOG_ENVIADO = 120;      // entradas mandadas a cada atualização
const OCUPADO_MAXIMO = 120_000;

const normalizar = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const corta = (s, n) => String(s ?? '').slice(0, n);
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function cabecalhosCors(origem) {
  return { 'access-control-allow-origin': origem || '*', vary: 'origin' };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origem = req.headers.get('origin') || '';
    const permitidas = String(env.ORIGENS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const origemOk = !origem || permitidas.includes(origem);

    if (url.pathname === '/' || url.pathname === '/saude') {
      // diz o que está configurado, sem revelar nenhum valor
      return Response.json({
        ok: true,
        gemini: Boolean(env.GEMINI_API_KEY),
        groq: Boolean(env.GROQ_API_KEY),
        senha: Boolean(env.CHAVE_MESA),
        teste: env.IA_FALSA === '1',
      }, { headers: cabecalhosCors(origemOk ? origem : '') });
    }

    // Tirador de dúvidas: um pedido e uma resposta, sem sala. O contador do
    // dia mora num Durable Object só dele.
    if (url.pathname === '/duvida') {
      if (!origemOk) return new Response('Origem não permitida', { status: 403 });
      const cors = { ...cabecalhosCors(origem), 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' };
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (req.method !== 'POST') return new Response('Use POST', { status: 405, headers: cors });
      const resposta = await env.SALA.get(env.SALA.idFromName('_duvidas')).fetch(req);
      return new Response(resposta.body, { status: resposta.status, headers: { ...cors, 'content-type': 'application/json' } });
    }

    const m = url.pathname.match(/^\/sala\/([A-Z0-9]{4,10})$/);
    if (!m) return new Response('Não encontrado', { status: 404 });
    if (!origemOk) return new Response('Origem não permitida', { status: 403 });
    if (req.headers.get('upgrade') !== 'websocket') return new Response('Use WebSocket', { status: 426 });

    const sala = env.SALA.get(env.SALA.idFromName(m[1]));
    return sala.fetch(req);
  },
};

function estadoNovo() {
  return {
    versao: 1,
    campanha: null,
    resumo: '',
    cena: { lugar: '', situacao: '' },
    combate: null,
    aguardando: '',
    log: [],
    jogadores: {},      // pid -> { jogador, personagem, visto }
    acoes: {},          // pid -> { texto, trechos, t }
    testes: [],         // { id, pid, personagem, pericia, cd, trama, motivo, resultado }
    ocupadoDesde: 0,
    erro: '',
    motor: null,
    pausados: {},
    uso: { dia: '', n: 0 },
  };
}

export class Sala extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.estado = null;
  }

  async carregar() {
    if (!this.estado) this.estado = { ...estadoNovo(), ...((await this.ctx.storage.get('estado')) || {}) };
    return this.estado;
  }

  async gravar() {
    const e = this.estado;
    if (e.log.length > LOG_MAXIMO) e.log = e.log.slice(-LOG_MAXIMO);
    await this.ctx.storage.put('estado', e);
  }

  async fetch(req) {
    if (new URL(req.url).pathname === '/duvida') return this.responderDuvida(req);
    const par = new WebSocketPair();
    this.ctx.acceptWebSocket(par[1]);
    par[1].serializeAttachment({ pid: null, ok: false });
    return new Response(null, { status: 101, webSocket: par[0] });
  }

  /* ---------------------------------------------------------- quem está aqui */
  conectados() {
    return this.ctx.getWebSockets()
      .map((ws) => ({ ws, info: ws.deserializeAttachment() || {} }))
      .filter((c) => c.info.ok && c.info.pid);
  }

  pidsOnline() {
    return [...new Set(this.conectados().map((c) => c.info.pid))];
  }

  publico() {
    const e = this.estado;
    const online = new Set(this.pidsOnline());
    const ocupado = e.ocupadoDesde && Date.now() - e.ocupadoDesde < OCUPADO_MAXIMO;
    return {
      campanha: e.campanha,
      resumo: e.resumo,
      cena: e.cena,
      combate: e.combate,
      aguardando: e.aguardando,
      log: e.log.slice(-LOG_ENVIADO),
      jogadores: Object.entries(e.jogadores).map(([pid, j]) => ({
        pid, jogador: j.jogador, personagem: j.personagem?.nome || '', online: online.has(pid),
      })),
      acoes: Object.entries(e.acoes).map(([pid, a]) => ({ pid, texto: a.texto })),
      testes: e.testes,
      pensando: Boolean(ocupado),
      erro: e.erro,
      motor: e.motor,
    };
  }

  transmitir() {
    const msg = JSON.stringify({ tipo: 'estado', estado: this.publico() });
    for (const { ws } of this.conectados()) {
      try { ws.send(msg); } catch (e) { /* caiu */ }
    }
  }

  enviar(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (e) { /* caiu */ }
  }

  /* ---------------------------------------------------------- mensagens */
  async webSocketMessage(ws, cru) {
    let msg;
    try { msg = JSON.parse(cru); } catch (e) { return; }
    await this.carregar();
    const info = ws.deserializeAttachment() || {};

    if (msg.tipo === 'entrar') return this.entrar(ws, msg);
    if (!info.ok) { this.enviar(ws, { tipo: 'erro', codigo: 'sem-entrar', texto: 'Entre na mesa primeiro.' }); return; }
    const pid = info.pid;
    const e = this.estado;

    switch (msg.tipo) {
      case 'ficha':
        if (e.jogadores[pid]) e.jogadores[pid].personagem = limparPersonagem(msg.personagem);
        await this.gravar();
        this.transmitir();
        return;

      case 'acao': {
        const texto = corta(msg.texto, 1500).trim();
        if (!texto) return;
        e.acoes[pid] = { texto, trechos: limparTrechos(msg.trechos), t: Date.now() };
        e.erro = '';
        await this.gravar();
        this.transmitir();
        if (this.todosProntos()) await this.chamarMestre(ws);
        return;
      }

      case 'desfazer-acao':
        delete e.acoes[pid];
        await this.gravar();
        this.transmitir();
        return;

      case 'rolagem': {
        const teste = e.testes.find((t) => t.id === msg.teste && t.pid === pid && !t.resultado);
        if (!teste) return;
        const total = Math.round(Number(msg.total) || 0);
        teste.resultado = {
          total, d20: Math.round(Number(msg.d20) || 0),
          selo: msg.selo === 'O' || msg.selo === 'C' ? msg.selo : null,
          conta: corta(msg.conta, 160),
        };
        const sucesso = total >= teste.cd;
        e.log.push({
          id: novoId(), tipo: 'rolagem', pid, autor: teste.personagem, t: Date.now(),
          texto: `${teste.personagem} — ${teste.pericia} (dificuldade ${teste.cd}): ${total}, ${sucesso ? 'sucesso' : 'falha'}${seloTexto(teste.resultado.selo)}`,
          conta: teste.resultado.conta,
        });
        await this.gravar();
        this.transmitir();
        if (this.todosProntos()) await this.chamarMestre(ws);
        return;
      }

      case 'continuar':
        await this.chamarMestre(ws, { forcado: true });
        return;

      case 'campanha': {
        if (this.ocupado()) { this.enviar(ws, { tipo: 'erro', texto: 'O Mestre está escrevendo. Espere ele terminar.' }); return; }
        const jogadores = e.jogadores;
        const pausados = e.pausados;
        const uso = e.uso;
        this.estado = { ...estadoNovo(), jogadores, pausados, uso };
        this.estado.campanha = {
          titulo: corta(msg.titulo, 80).trim(),
          premissa: corta(msg.premissa, 1200).trim(),
          tom: ['aventura', 'misterio', 'sombria', 'leve'].includes(msg.tom) ? msg.tom : 'aventura',
          jogo: msg.jogo === 'mistborn' ? 'mistborn' : 'stormlight',
          criadaEm: Date.now(),
          criadaPor: jogadores[pid]?.jogador || '',
        };
        await this.gravar();
        this.transmitir();
        await this.chamarMestre(ws, { inicio: true });
        return;
      }

      case 'resumo':
        e.resumo = corta(msg.resumo, 1500);
        e.log.push({ id: novoId(), tipo: 'sistema', t: Date.now(), texto: `${e.jogadores[pid]?.jogador || 'Alguém'} corrigiu o resumo da campanha.` });
        await this.gravar();
        this.transmitir();
        return;

      case 'sair':
        delete e.jogadores[pid];
        delete e.acoes[pid];
        e.testes = e.testes.filter((t) => t.pid !== pid || t.resultado);
        await this.gravar();
        ws.serializeAttachment({ pid: null, ok: false });
        this.transmitir();
        try { ws.close(1000, 'saiu'); } catch (err) { /* já fechado */ }
        return;
    }
  }

  async entrar(ws, msg) {
    const e = this.estado;
    const chave = String(msg.chave || '');
    if (!this.env.CHAVE_MESA) {
      this.enviar(ws, { tipo: 'erro', codigo: 'servidor', texto: 'O servidor do Mestre ainda não tem a senha da mesa configurada.' });
      return;
    }
    if (!iguais(chave, this.env.CHAVE_MESA)) {
      this.enviar(ws, { tipo: 'erro', codigo: 'senha', texto: 'A senha da mesa deste aparelho não confere com a do Mestre. Entre de novo com a senha do grupo.' });
      try { ws.close(4001, 'senha'); } catch (err) { /* já fechado */ }
      return;
    }
    const pid = corta(msg.pid, 40).replace(/[^a-z0-9]/gi, '');
    if (!pid) return;
    ws.serializeAttachment({ pid, ok: true });
    e.jogadores[pid] = {
      jogador: corta(msg.jogador, 40).trim() || 'Jogador',
      personagem: limparPersonagem(msg.personagem),
      visto: Date.now(),
    };
    if (e.ocupadoDesde && Date.now() - e.ocupadoDesde >= OCUPADO_MAXIMO) e.ocupadoDesde = 0;
    await this.gravar();
    this.enviar(ws, { tipo: 'bem-vindo', pid });
    this.transmitir();
  }

  async webSocketClose(ws) {
    await this.carregar();
    ws.serializeAttachment({ pid: null, ok: false });
    this.transmitir();
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  /* ---------------------------------------------------------- o Mestre */
  ocupado() {
    const d = this.estado.ocupadoDesde;
    return Boolean(d && Date.now() - d < OCUPADO_MAXIMO);
  }

  /** Todos que estão online agiram e não há teste esperando rolagem. */
  todosProntos() {
    const e = this.estado;
    if (!e.campanha) return false;
    if (e.testes.some((t) => !t.resultado)) return false;
    const online = this.pidsOnline();
    const temResultado = e.testes.some((t) => t.resultado);
    if (temResultado && !e.testes.some((t) => !t.resultado)) return true;
    return online.length > 0 && online.every((pid) => e.acoes[pid]);
  }

  async chamarMestre(ws, { inicio = false, forcado = false } = {}) {
    const e = this.estado;
    if (this.ocupado()) return;
    if (!e.campanha) { this.enviar(ws, { tipo: 'erro', texto: 'Comecem uma campanha primeiro.' }); return; }
    if (forcado && e.testes.some((t) => !t.resultado)) {
      const faltam = e.testes.filter((t) => !t.resultado).map((t) => t.personagem).join(', ');
      this.enviar(ws, { tipo: 'erro', texto: `Falta rolar o teste de ${faltam}.` });
      return;
    }

    const hoje = new Date().toISOString().slice(0, 10);
    if (e.uso.dia !== hoje) e.uso = { dia: hoje, n: 0 };
    const limite = Number(this.env.LIMITE_DIARIO) || 300;
    if (e.uso.n >= limite) {
      e.erro = 'Esta mesa já usou o limite de respostas do Mestre por hoje. Volta amanhã.';
      this.transmitir();
      return;
    }

    e.ocupadoDesde = Date.now();
    e.erro = '';
    await this.gravar();
    this.transmitir();

    const online = new Set(this.pidsOnline());
    const jogadores = Object.entries(e.jogadores).map(([pid, j]) => ({ pid, ...j, online: online.has(pid) }));
    const nomeDe = (pid) => e.jogadores[pid]?.personagem?.nome || e.jogadores[pid]?.jogador || 'Alguém';
    const acoes = Object.entries(e.acoes).map(([pid, a]) => ({ pid, personagem: nomeDe(pid), texto: a.texto, trechos: a.trechos }));
    const resultados = e.testes.filter((t) => t.resultado).map((t) =>
      `${t.personagem}, ${t.pericia} (dificuldade ${t.cd}${t.trama ? ', com dado de trama' : ''}) para ${t.motivo || 'o teste'}: tirou ${t.resultado.total} → ${t.resultado.total >= t.cd ? 'SUCESSO' : 'FALHA'}${seloTexto(t.resultado.selo)}`);

    let resposta;
    try {
      e.uso.n += 1;
      resposta = await perguntarAoMestre(this.env,
        (orcamento) => montarPedido(e, { jogadores, acoes, resultados, inicio }, orcamento),
        e.pausados);
    } catch (err) {
      e.ocupadoDesde = 0;
      e.erro = mensagemDeErro(err);
      console.log('mestre falhou', err.message, JSON.stringify(err.erros || []));
      await this.gravar();
      this.transmitir();
      return;
    }

    this.aplicar(resposta, acoes);
    e.ocupadoDesde = 0;
    await this.gravar();
    this.transmitir();
  }

  aplicar({ json, provedor, modelo }, acoes) {
    const e = this.estado;
    const agora = Date.now();
    const porNome = {};
    for (const [pid, j] of Object.entries(e.jogadores)) {
      if (j.personagem?.nome) porNome[normalizar(j.personagem.nome)] = { pid, nome: j.personagem.nome };
    }
    const acharPj = (nome) => {
      const n = normalizar(nome);
      if (porNome[n]) return porNome[n];
      return Object.entries(porNome).find(([k]) => k.split(/\s+/)[0] === n.split(/\s+/)[0])?.[1] || null;
    };

    // as ações e os testes desta jogada viram história
    for (const a of acoes) {
      e.log.push({ id: novoId(), tipo: 'acao', pid: a.pid, autor: a.personagem, texto: a.texto, t: agora });
    }
    e.acoes = {};
    e.testes = [];

    const efeitos = [];
    for (const ef of Array.isArray(json.efeitos) ? json.efeitos.slice(0, 8) : []) {
      const pj = acharPj(ef.personagem);
      if (!pj) continue;
      const condicao = condicoesDoJogo(e.campanha?.jogo).find((c) => normalizar(c) === normalizar(ef.condicao)) || '';
      const vida = Math.max(-200, Math.min(200, Math.round(Number(ef.vida) || 0)));
      const foco = Math.max(-50, Math.min(50, Math.round(Number(ef.foco) || 0)));
      if (!vida && !foco && !condicao) continue;
      efeitos.push({ pid: pj.pid, personagem: pj.nome, vida, foco, condicao, motivo: corta(ef.motivo, 120) });
    }

    e.log.push({
      id: novoId(), tipo: 'mestre', t: agora,
      texto: corta(json.narracao, 6000).trim(),
      efeitos,
      motor: provedor === 'gemini' ? 'principal' : provedor === 'groq' ? 'reserva' : 'teste',
    });

    for (const t of Array.isArray(json.testes) ? json.testes.slice(0, 6) : []) {
      const pj = acharPj(t.personagem);
      const pericia = periciasDoJogo(e.campanha?.jogo).find((p) => normalizar(p) === normalizar(t.pericia));
      if (!pj || !pericia || e.testes.some((x) => x.pid === pj.pid)) continue;
      e.testes.push({
        id: novoId(), pid: pj.pid, personagem: pj.nome, pericia,
        cd: Math.max(5, Math.min(30, Math.round(Number(t.cd) || 15))),
        trama: Boolean(t.trama), motivo: corta(t.motivo, 120), resultado: null,
      });
    }

    if (json.combate === null || json.combate === undefined) {
      // fora de combate: mantém o que havia só se o Mestre não falou nada
    } else if (json.combate.ativo === false) {
      e.combate = null;
    } else if (typeof json.combate === 'object') {
      e.combate = {
        ativo: true,
        rodada: Math.max(1, Math.round(Number(json.combate.rodada) || 1)),
        inimigos: (Array.isArray(json.combate.inimigos) ? json.combate.inimigos : []).slice(0, 12).map((i) => ({
          nome: corta(i.nome, 60), vida: Math.round(Number(i.vida) || 0), vidaMax: Math.round(Number(i.vidaMax) || Number(i.vida) || 0),
          defesas: corta(i.defesas, 40), nota: corta(i.nota, 120),
        })),
      };
    }
    if (json.cena && typeof json.cena === 'object') {
      e.cena = { lugar: corta(json.cena.lugar, 80), situacao: corta(json.cena.situacao, 200) };
    }
    if (typeof json.resumo === 'string' && json.resumo.trim()) e.resumo = corta(json.resumo, 1500);
    e.aguardando = corta(json.aguardando, 200);
    e.motor = { provedor, modelo };
  }
}

/* ---------------------------------------------------------- utilidades */
Sala.prototype.responderDuvida = async function responderDuvida(req) {
  const erro = (status, texto) => Response.json({ ok: false, texto }, { status });
  let corpo;
  try { corpo = await req.json(); } catch (e) { return erro(400, 'Pedido ilegível.'); }
  if (!this.env.CHAVE_MESA) return erro(503, 'O servidor ainda não tem a senha da mesa configurada.');
  if (!iguais(String(corpo?.chave || ''), this.env.CHAVE_MESA)) {
    return erro(401, 'A senha da mesa deste aparelho não confere. Entre de novo com a senha do grupo.');
  }
  const pedido = limparDuvida(corpo);
  if (pedido.pergunta.length < 3) return erro(400, 'Escreva a pergunta.');

  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);   // dia de Brasília
  const uso = (await this.ctx.storage.get('uso-duvidas')) || { dia: '', n: 0 };
  if (uso.dia !== hoje) { uso.dia = hoje; uso.n = 0; }
  if (uso.n >= LIMITE_DUVIDAS) return erro(429, 'O grupo já fez muitas perguntas hoje. O limite volta à meia-noite.');
  uso.n += 1;
  await this.ctx.storage.put('uso-duvidas', uso);

  this.pausadosDuvida ||= {};
  if (corpo.etapa === 'termos') {
    // não conta no limite do dia: é barata e não leva texto dos livros
    uso.n -= 1; await this.ctx.storage.put('uso-duvidas', uso);
    try {
      const { json } = await perguntarAoMestre(this.env, () => montarTermos(pedido), this.pausadosDuvida,
        { temperatura: 0.1, valido: termosValidos });
      return Response.json({ ok: true, termos: limparTermos(json) });
    } catch (err) {
      return Response.json({ ok: true, termos: [] });   // sem termos, a busca segue só com a pergunta
    }
  }
  try {
    const { json, provedor } = await perguntarAoMestre(this.env, (orc) => montarDuvida(pedido, orc), this.pausadosDuvida,
      { temperatura: 0.2, valido: (j) => typeof j.resposta === 'string' && j.resposta.trim() });
    return Response.json({ ok: true, ...arrumarResposta(json, pedido.trechos), reserva: provedor === 'groq' });
  } catch (err) {
    return erro(503, mensagemDeErro(err).replace('Toque em "Mestre, continue" para tentar de novo.', 'Tente de novo daqui a pouco.'));
  }
};

function iguais(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function seloTexto(selo) {
  return selo === 'O' ? ', com Oportunidade' : selo === 'C' ? ', com Complicação' : '';
}

function limparPersonagem(p) {
  p = p && typeof p === 'object' ? p : {};
  const s = (k, n) => corta(p[k], n);
  const num = (k) => (p[k] == null ? null : Math.round(Number(p[k]) || 0));
  return {
    nome: s('nome', 60) || 'Sem nome',
    ancestralidade: s('ancestralidade', 30), cultura: s('cultura', 40), trilhas: s('trilhas', 60),
    ordem: s('ordem', 30), nivel: num('nivel'),
    vida: num('vida'), vidaMax: num('vidaMax'), foco: num('foco'), focoMax: num('focoMax'),
    investidura: num('investidura'),
    defesas: s('defesas', 40), pericias: s('pericias', 500), talentos: s('talentos', 400),
    armas: s('armas', 200), condicoes: s('condicoes', 120), proposito: s('proposito', 200),
  };
}

function limparTrechos(lista) {
  return (Array.isArray(lista) ? lista : []).slice(0, 4).map((t) => ({
    livro: corta(t.livro, 30), pagina: corta(t.pagina, 10), texto: corta(t.texto, 900),
  })).filter((t) => t.texto);
}

function mensagemDeErro(err) {
  if (err.message === 'sem-chaves') return 'O Mestre ainda não tem as chaves da IA configuradas no servidor.';
  if (err.message === 'todos-pausados') return 'As cotas grátis da IA acabaram por agora. Tente de novo em 15 minutos; a cota do dia volta às 5h (horário de Brasília).';
  const cota = (err.erros || []).every((x) => /HTTP 429|pausado/.test(x));
  if (cota) return 'As cotas grátis da IA acabaram por hoje. Elas voltam às 5h (horário de Brasília).';
  return 'O Mestre não conseguiu responder agora. Toque em "Mestre, continue" para tentar de novo.';
}
