/* =========================================================================
   painel-mestre.js — jogar com o Mestre virtual

   O Mestre mora num servidor (pasta mestre/). Esta tela entra numa mesa
   pelo código, mostra a história para todos ao mesmo tempo, manda a ação do
   jogador com os trechos de regra que o próprio aparelho achou no pacote, e
   rola no aparelho os testes que o Mestre pedir, com a ficha de verdade.
   ========================================================================= */

import { ST, fichaAtual, salvar, registrarRolagem } from './estado.js';
import { pacoteAtual, buscar, normalizar } from './pacote.js';
import {
  PERICIAS, FLUXOS, CONDICOES, ACOES, REACOES, condicaoPorNome, modificador,
  vidaMaxima, focoMaximo, defesaFisica, defesaCognitiva, defesaEspiritual,
} from './sistema.js';
import { rolarTeste, sinal } from './dados.js';
import { $, esc, recado, confirmar, ligarAcoes, tremer } from './ui.js';

const CH = {
  sala: 'mesa-roshar:mestre-sala',
  pid: 'mesa-roshar:mestre-pid',
  ficha: 'mesa-roshar:mestre-ficha',
  aplicados: 'mesa-roshar:mestre-efeitos',
  servidor: 'mesa-roshar:servidor-mestre',
};

const TONS = [
  ['aventura', 'Aventura'], ['misterio', 'Mistério'], ['sombria', 'Sombria'], ['leve', 'Leve'],
];

let raiz;
let ws = null;
let conexao = 'desligado';     // desligado · conectando · conectado · caiu · recusado
let erroConexao = '';
let tentativas = 0;
let religar = null;
let estado = null;             // o que o servidor mandou
let primeiroEstado = true;
let convite = '';              // código vindo de ?sala=
let enviando = false;
let tomEscolhido = 'aventura';
let querNova = false;           // pediu outra campanha e ainda não começou
let rascunhoAcao = '';         // texto devolvido ao campo por "Mudar ação"
const desenhado = {};          // html de cada região, para não redesenhar à toa

/* ------------------------------------------------------------ identidade */
const meuPid = () => {
  let pid = localStorage.getItem(CH.pid);
  if (!pid) {
    pid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    localStorage.setItem(CH.pid, pid);
  }
  return pid;
};

const salaGuardada = () => localStorage.getItem(CH.sala) || '';

function fichaNaMesa() {
  const id = localStorage.getItem(CH.ficha);
  return ST.fichas.find((f) => f.id === id) || fichaAtual();
}

export function enderecoServidor() {
  const proprio = localStorage.getItem(CH.servidor);
  if (proprio) return proprio.replace(/\/$/, '');
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return 'ws://127.0.0.1:8787';
  return 'wss://mesa-roshar-mestre.catchau-apps.workers.dev';
}

export async function chaveDaMesa() {
  const senha = localStorage.getItem('mesa-roshar:senha');
  if (!senha) return null;
  const bytes = new TextEncoder().encode('mesa-roshar-mestre:' + normalizar(senha).trim());
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const codigoNovo = () => {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => letras[b % letras.length]).join('');
};

const limparCodigo = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);

/* ------------------------------------------------------------ a ficha para o Mestre */
function resumoDaFicha(f) {
  const todas = [...PERICIAS, ...FLUXOS];
  const treinadas = todas.filter((p) => (p.reino === 'fluxo' ? f.fluxos?.[p.nome] : f.pericias?.[p.nome]) > 0);
  return {
    nome: f.nome, jogo: f.jogo || 'stormlight',
    ancestralidade: f.ancestralidade, cultura: f.cultura, trilhas: f.trilhas,
    poderes: (f.poderes || []).map((x) => `${x.arte} de ${x.metal}${x.completo ? '' : ' (nascente)'}`).join(', '),
    mentes: (f.mentes || []).map((m) => `${m.metal} ${m.cargas || 0} cargas`).join(', '),
    ordem: f.radiante ? f.ordem : '', nivel: f.nivel,
    vida: f.vida, vidaMax: vidaMaxima(f), foco: f.foco, focoMax: focoMaximo(f),
    investidura: f.investidura || 0,
    defesas: `F${defesaFisica(f)} C${defesaCognitiva(f)} E${defesaEspiritual(f)}`,
    pericias: treinadas.map((p) => `${p.nome} ${sinal(modificador(f, p))}`).join(', '),
    talentos: (f.talentos || []).join(', '),
    armas: (f.armas || []).map((a) => `${a.nome} ${a.dano || ''}`.trim()).join(', '),
    condicoes: (f.condicoes || []).map((c) => (typeof c === 'string' ? c : c.nome)).join(', '),
    proposito: f.proposito || '',
  };
}

/* ------------------------------------------------------------ trechos de regra */
const GATILHOS = [
  [/atac|golpe|golpei|acert|corto|esfaqu|disparo|atiro/, 'Golpear'],
  [/escond|esgueir|furtiv|sem ser vist/, 'Furtividade'],
  [/convenc|persuad|negoci|implor/, 'Persuasão'],
  [/mint|mentir|engan|blef|disfar/, 'Dissimulação'],
  [/procur|examin|observ|vasculh|olho em volta/, 'Percepção'],
  [/curar|ferid|trato|tratar|atadura/, 'Medicina'],
  [/luz das tempestades|investidura|esfera/, 'Investidura'],
  [/frasco|beb[oe] o metal|engul/, 'Beber o Frasco'],
  [/queim|alomanc/, 'Alomancia'],
  [/mente de metal|feruquem|guard[oa] (for[cç]a|peso|sa[uú]de|mem[oó]ria)/, 'Feruquemia'],
  [/fractal/, 'Fractal'],
  [/escal|pul[oa]|nado|nadar|corro|correr/, 'Atletismo'],
  [/esquiv/, 'Esquivar'],
  [/agarr/, 'Agarrar'],
  [/empurr/, 'Empurrar'],
  [/descans/, 'Descanso'],
  [/amea[cç]|intimid/, 'Intimidação'],
];

function trechosPara(texto, f) {
  if (!pacoteAtual()) return [];
  const alvo = normalizar(texto);
  const vocabulario = [
    ...PERICIAS.map((p) => p.nome), ...FLUXOS.map((p) => p.nome),
    ...CONDICOES.map((c) => c.nome), ...ACOES.map((a) => a[0]), ...REACOES.map((r) => r[0]),
    ...(f.talentos || []), ...(f.armas || []).map((a) => a.nome),
  ];
  const termos = [];
  for (const termo of vocabulario) {
    const n = normalizar(termo);
    if (n.length > 3 && alvo.includes(n) && !termos.includes(termo)) termos.push(termo);
  }
  for (const [padrao, termo] of GATILHOS) {
    if (padrao.test(alvo) && !termos.includes(termo)) termos.push(termo);
  }
  const trechos = [];
  const paginas = new Set();
  for (const termo of termos.slice(0, 4)) {
    // o livro antigo de Mistborn é de outro sistema: o Mestre não segue as regras dele
    const achado = buscar(termo, { limite: 3 }).find((x) => !/^vdoc.pub_mistborn/.test(x.livro));
    if (!achado || paginas.has(`${achado.livro}:${achado.pagina}`)) continue;
    paginas.add(`${achado.livro}:${achado.pagina}`);
    trechos.push({ livro: achado.livro, pagina: String(achado.pagina), texto: achado.trecho.slice(0, 850) });
    if (trechos.length >= 3) break;
  }
  return trechos;
}

/* ------------------------------------------------------------ conexão */
async function conectar(codigo) {
  clearTimeout(religar);
  const chave = await chaveDaMesa();
  if (!chave) { conexao = 'desligado'; desenharMestre(); return; }

  if (ws) { ws.onclose = null; try { ws.close(); } catch (e) {} ws = null; }
  localStorage.setItem(CH.sala, codigo);
  conexao = 'conectando';
  erroConexao = '';
  primeiroEstado = true;
  desenharMestre();

  let socket;
  try {
    socket = new WebSocket(`${enderecoServidor()}/sala/${codigo}`);
  } catch (e) {
    conexao = 'caiu';
    erroConexao = 'Não consegui falar com o servidor do Mestre.';
    desenharMestre();
    return;
  }
  ws = socket;

  socket.onopen = () => {
    const f = fichaNaMesa();
    localStorage.setItem(CH.ficha, f.id);
    socket.send(JSON.stringify({
      tipo: 'entrar', chave, pid: meuPid(),
      jogador: f.jogador || 'Jogador', personagem: resumoDaFicha(f),
    }));
  };

  socket.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.tipo === 'bem-vindo') { conexao = 'conectado'; tentativas = 0; erroConexao = ''; return; }
    if (msg.tipo === 'estado') {
      conexao = 'conectado';
      receberEstado(msg.estado);
      return;
    }
    if (msg.tipo === 'erro') {
      if (msg.codigo === 'senha' || msg.codigo === 'servidor') {
        conexao = 'recusado';
        erroConexao = msg.texto;
        desenharMestre();
      } else {
        recado(msg.texto);
        enviando = false;
        desenharMestre();
      }
    }
  };

  socket.onclose = (ev) => {
    if (ws !== socket) return;
    ws = null;
    if (conexao === 'recusado' || ev.code === 4001) { conexao = 'recusado'; desenharMestre(); return; }
    if (!salaGuardada()) { conexao = 'desligado'; desenharMestre(); return; }
    conexao = 'caiu';
    tentativas += 1;
    const espera = Math.min(15_000, 1000 * 2 ** Math.min(tentativas, 4));
    religar = setTimeout(() => { if (salaGuardada()) conectar(salaGuardada()); }, espera);
    desenharMestre();
  };
}

function mandar(obj) {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    recado('Sem conexão com a mesa. Tentando de novo…');
    return false;
  }
  ws.send(JSON.stringify(obj));
  return true;
}

function receberEstado(novo) {
  const antigo = estado;
  estado = novo;
  enviando = false;

  // efeitos na ficha (dano, foco, condição) que o Mestre aplicou em mim
  const aplicados = new Set(JSON.parse(localStorage.getItem(CH.aplicados) || '[]'));
  const f = fichaNaMesa();
  let mudou = false;
  for (const entrada of estado.log) {
    (entrada.efeitos || []).forEach((ef, i) => {
      const chave = `${entrada.id}:${i}`;
      if (ef.pid !== meuPid() || aplicados.has(chave)) return;
      aplicados.add(chave);
      if (primeiroEstado) return;   // histórico antigo: não aplica de novo
      if (ef.vida) f.vida = Math.max(0, Math.min(vidaMaxima(f), (Number(f.vida) || 0) + ef.vida));
      if (ef.foco) f.foco = Math.max(0, Math.min(focoMaximo(f), (Number(f.foco) || 0) + ef.foco));
      if (ef.condicao && !(f.condicoes || []).some((c) => (c.nome || c) === ef.condicao)) {
        const def = condicaoPorNome(ef.condicao);
        const nova = { nome: ef.condicao };
        if (def?.valor) nova.valor = 1;
        if (def?.valor === 'atributo') nova.atributo = 'for';
        f.condicoes.push(nova);
      }
      mudou = true;
      const partes = [];
      if (ef.vida) partes.push(`${sinal(ef.vida)} de vida`);
      if (ef.foco) partes.push(`${sinal(ef.foco)} de foco`);
      if (ef.condicao) partes.push(ef.condicao);
      recado(`Sua ficha mudou: ${partes.join(', ')}`);
      tremer([20, 40, 20]);
    });
  }
  localStorage.setItem(CH.aplicados, JSON.stringify([...aplicados].slice(-400)));
  if (mudou) {
    salvar();
    mandar({ tipo: 'ficha', personagem: resumoDaFicha(f) });
  }

  // avisa quando o Mestre responde ou pede um teste meu
  if (antigo && !primeiroEstado) {
    const ultimoAntes = antigo.log.at(-1)?.id;
    const novaNarracao = estado.log.at(-1)?.tipo === 'mestre' && estado.log.at(-1).id !== ultimoAntes;
    if (novaNarracao) anunciar('O Mestre respondeu.');
    const meuTeste = estado.testes.find((t) => t.pid === meuPid() && !t.resultado);
    const testeNovo = meuTeste && !antigo.testes.some((t) => t.id === meuTeste.id);
    if (testeNovo) tremer([30, 60, 30]);
    // marca a aba quando a novidade chega com o jogador em outra tela
    const botaoDaAba = document.querySelector('[data-aba="mestre"]');
    if (raiz?.hidden && botaoDaAba && (novaNarracao || testeNovo)) botaoDaAba.dataset.novidade = 'true';
  }
  primeiroEstado = false;
  desenharMestre();
}

function anunciar(texto) {
  const caixa = raiz?.querySelector('[data-anuncio]');
  if (caixa) caixa.textContent = texto;
}

/* ------------------------------------------------------------ desenho */
export function iniciarMestre(elemento) {
  raiz = elemento;
  const q = new URLSearchParams(location.search);
  convite = limparCodigo(q.get('sala'));
  if (convite && convite === salaGuardada()) convite = '';
  ligar();
  // volta sozinho para a mesa em que estava
  if (salaGuardada() && !convite) conectar(salaGuardada());
  document.addEventListener('pacote:mudou', () => {
    if (salaGuardada() && conexao !== 'conectado') conectar(salaGuardada());
    else desenharMestre();
  });
}

export function desenharMestre() {
  if (!raiz || raiz.hidden) return;
  const botaoDaAba = document.querySelector('[data-aba="mestre"]');
  if (botaoDaAba) delete botaoDaAba.dataset.novidade;
  const tela = qualTela();
  if (raiz.dataset.tela !== tela) {
    raiz.dataset.tela = tela;
    Object.keys(desenhado).forEach((k) => delete desenhado[k]);
    raiz.innerHTML = esqueleto(tela);
  }
  if (tela === 'jogo' || tela === 'comecar') {
    regiao('topo', topo());
    if (tela === 'jogo') {
      regiao('combate', cartaoCombate());
      regiao('historia', historia(), { rolarParaFim: true });
      regiao('situacao', situacao());
      regiao('vez', suaVez());
      const campo = raiz.querySelector('[data-campo-mestre="acao"]');
      if (rascunhoAcao && campo) { campo.value = rascunhoAcao; campo.focus(); rascunhoAcao = ''; }
      regiao('extra', extras());
    } else {
      regiao('comecar', formularioComeco());
    }
  } else {
    regiao('corpo', telaSimples(tela));
  }
}

function qualTela() {
  if (!localStorage.getItem('mesa-roshar:senha')) return 'sem-senha';
  if (conexao === 'recusado') return 'recusado';
  if (!salaGuardada() || conexao === 'desligado') return 'entrada';
  if (!estado) return 'conectando';
  return estado.campanha && !querNova ? 'jogo' : 'comecar';
}

function esqueleto(tela) {
  const cabeca = `
    <div class="painel__cabeca">
      <div><h2>Mestre virtual</h2><p>Uma IA conduz a história para o grupo todo, ao mesmo tempo.</p></div>
    </div>
    <p class="mestre__anuncio" data-anuncio aria-live="polite"></p>`;
  if (tela === 'jogo') {
    return cabeca + `
      <div class="mestre">
        <div data-regiao="topo"></div>
        <div data-regiao="combate"></div>
        <section class="cartao mestre__historia" aria-label="História">
          <div class="mestre__rolo" data-regiao="historia" tabindex="0"></div>
        </section>
        <div data-regiao="situacao"></div>
        <div data-regiao="vez"></div>
        <div data-regiao="extra"></div>
      </div>`;
  }
  if (tela === 'comecar') {
    return cabeca + `<div class="mestre"><div data-regiao="topo"></div><div data-regiao="comecar"></div></div>`;
  }
  return cabeca + '<div data-regiao="corpo"></div>';
}

function regiao(nome, html, { rolarParaFim = false } = {}) {
  if (desenhado[nome] === html) return;
  const caixa = raiz.querySelector(`[data-regiao="${nome}"]`);
  if (!caixa) return;
  const pertoDoFim = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 80;
  const primeira = desenhado[nome] === undefined;

  // guarda o que estava sendo digitado e o foco
  const ativo = document.activeElement;
  const campoAtivo = caixa.contains(ativo) ? ativo.dataset.campoMestre : null;
  const valores = {};
  caixa.querySelectorAll('[data-campo-mestre]').forEach((c) => { valores[c.dataset.campoMestre] = c.value; });

  caixa.innerHTML = html;
  desenhado[nome] = html;

  caixa.querySelectorAll('[data-campo-mestre]').forEach((c) => {
    if (valores[c.dataset.campoMestre] !== undefined) c.value = valores[c.dataset.campoMestre];
  });
  if (campoAtivo) caixa.querySelector(`[data-campo-mestre="${campoAtivo}"]`)?.focus();
  if (rolarParaFim && (primeira || pertoDoFim)) caixa.scrollTop = caixa.scrollHeight;
}

/* ---- telas simples: sem senha, entrada, conectando, recusado */
function telaSimples(tela) {
  if (tela === 'sem-senha') {
    return `
      <section class="cartao"><div class="cartao__corpo mestre__centro">
        <h3>Falta a senha da mesa</h3>
        <p>O Mestre usa as regras dos livros do grupo. Para jogar, este aparelho precisa da senha que vocês combinaram.</p>
        <button class="btn btn--principal" data-acao="mestre-senha">Digitar a senha da mesa</button>
      </div></section>`;
  }
  if (tela === 'recusado') {
    return `
      <section class="cartao"><div class="cartao__corpo mestre__centro">
        <h3>Não deu para entrar</h3>
        <p>${esc(erroConexao)}</p>
        <div class="linha" style="justify-content:center">
          <button class="btn" data-acao="mestre-sair-local">Voltar</button>
          <button class="btn btn--principal" data-acao="mestre-senha">Digitar a senha de novo</button>
        </div>
      </div></section>`;
  }
  if (tela === 'conectando') {
    return `
      <section class="cartao"><div class="cartao__corpo mestre__centro" aria-busy="true">
        <h3>${conexao === 'caiu' ? 'Sem conexão com a mesa' : `Entrando na mesa ${esc(salaGuardada())}…`}</h3>
        <p>${conexao === 'caiu' ? esc(erroConexao || 'Tentando de novo sozinho. Confira a internet deste aparelho.') : 'Só um instante.'}</p>
        <button class="btn" data-acao="mestre-sair-local">Cancelar</button>
      </div></section>`;
  }
  // entrada
  const f = fichaAtual();
  return `
    ${convite ? `
      <div class="aviso mestre__convite" role="status">
        <div><strong>Você foi convidado para a mesa ${esc(convite)}.</strong><br>
        Confira seu nome e personagem e toque em "Entrar na mesa".</div>
      </div>` : ''}
    <section class="cartao">
      <div class="cartao__cabeca"><h3>Quem vai jogar</h3></div>
      <div class="cartao__corpo">
        <p class="mestre__quem">Personagem: <strong>${esc(f.nome)}</strong>${f.nivel ? ` · nível ${f.nivel}` : ''}</p>
        <p class="campo__dica">Para jogar com outro personagem, troque no seletor de fichas lá em cima.</p>
        <label class="campo" style="margin-top:.8rem">
          <span class="campo__rotulo">Seu nome</span>
          <input data-campo-mestre="jogador" value="${esc(f.jogador || '')}" autocomplete="nickname" maxlength="40" placeholder="Como os amigos te chamam">
        </label>
      </div>
    </section>

    <section class="cartao" style="margin-top:1rem">
      <div class="cartao__cabeca"><h3>Entrar numa mesa</h3></div>
      <div class="cartao__corpo">
        <label class="campo">
          <span class="campo__rotulo">Código da mesa</span>
          <input data-campo-mestre="codigo" value="${esc(convite)}" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="10" placeholder="Ex.: K7QMP">
        </label>
        <p class="campo__dica">Quem criou a mesa vê o código no topo da tela dela.</p>
        <div class="linha" style="margin-top:.8rem">
          <button class="btn btn--principal" data-acao="mestre-entrar">Entrar na mesa</button>
        </div>
      </div>
    </section>

    <section class="cartao" style="margin-top:1rem">
      <div class="cartao__cabeca"><h3>Ou criar uma mesa nova</h3></div>
      <div class="cartao__corpo">
        <p>Você recebe um código para mandar aos amigos. Cada um entra com o próprio personagem.</p>
        <div class="linha" style="margin-top:.8rem">
          <button class="btn" data-acao="mestre-criar">Criar mesa nova</button>
        </div>
      </div>
    </section>`;
}

/* ---- topo: código, convite, quem está na mesa */
function topo() {
  const jogadores = estado?.jogadores || [];
  const agiram = new Set((estado?.acoes || []).map((a) => a.pid));
  const reserva = estado?.motor?.provedor === 'groq';
  return `
    <section class="cartao mestre__topo">
      <div class="cartao__corpo">
        <div class="mestre__linha-topo">
          <div>
            <span class="campo__rotulo">Mesa</span>
            <strong class="mestre__codigo num">${esc(salaGuardada())}</strong>
          </div>
          <button class="btn btn--pequeno" data-acao="mestre-convidar">Convidar amigos</button>
        </div>
        ${conexao !== 'conectado' ? `<p class="mestre__alerta" role="status">Sem conexão. Tentando de novo…</p>` : ''}
        <ul class="mestre__jogadores" aria-label="Quem está na mesa">
          ${jogadores.map((j) => `
            <li class="${j.online ? '' : 'fora'}">
              <span class="mestre__ponto" aria-hidden="true"></span>
              <span><b>${esc(j.personagem || 'Sem personagem')}</b> <small>${esc(j.jogador)}${j.online ? '' : ' · fora'}</small></span>
              ${agiram.has(j.pid) ? '<span class="etiqueta etiqueta--luz">já agiu</span>' : ''}
            </li>`).join('')}
        </ul>
        ${estado?.cena?.lugar ? `<p class="mestre__cena"><b>${esc(estado.cena.lugar)}</b>${estado.cena.situacao ? ` — ${esc(estado.cena.situacao)}` : ''}</p>` : ''}
        ${reserva ? '<p class="campo__dica">Usando a IA reserva: a cota grátis da principal acabou por hoje. Ela volta às 5h.</p>' : ''}
      </div>
    </section>`;
}

/* ---- combate */
function cartaoCombate() {
  const c = estado?.combate;
  if (!c?.ativo) return '';
  return `
    <section class="cartao mestre__combate">
      <div class="cartao__cabeca"><h3>Combate</h3><span class="cartao__fonte">rodada ${c.rodada}</span></div>
      <div class="cartao__corpo">
        <p class="campo__dica" style="margin-top:0">Ordem: personagens rápidos → inimigos rápidos → personagens lentos → inimigos lentos.</p>
        <ul class="mestre__inimigos">
          ${c.inimigos.map((i) => {
            const pct = i.vidaMax ? Math.max(0, Math.min(100, Math.round((i.vida / i.vidaMax) * 100))) : 0;
            return `
              <li>
                <div class="mestre__inimigo-linha"><b>${esc(i.nome)}</b><span class="num">${i.vida <= 0 ? 'fora de combate' : `${i.vida} de ${i.vidaMax} de vida`}</span></div>
                <div class="mestre__barra" role="img" aria-label="${pct}% da vida"><i style="width:${pct}%"></i></div>
                ${i.defesas || i.nota ? `<small>${esc([i.defesas && `defesas ${i.defesas}`, i.nota].filter(Boolean).join(' · '))}</small>` : ''}
              </li>`;
          }).join('')}
        </ul>
      </div>
    </section>`;
}

/* ---- história */
function formatarNarracao(texto) {
  return esc(texto)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .split(/\n{2,}|\n/).filter((p) => p.trim())
    .map((p) => `<p>${p}</p>`).join('');
}

function historia() {
  const log = estado?.log || [];
  if (!log.length) {
    return `<div class="vazio"><strong>A história vai aparecer aqui</strong><p>O Mestre está preparando a primeira cena.</p></div>`;
  }
  const eu = meuPid();
  return log.map((e) => {
    if (e.tipo === 'mestre') {
      const efeitos = (e.efeitos || []).map((ef) => {
        const partes = [];
        if (ef.vida) partes.push(`${sinal(ef.vida)} de vida`);
        if (ef.foco) partes.push(`${sinal(ef.foco)} de foco`);
        if (ef.condicao) partes.push(ef.condicao);
        return `<li><b>${esc(ef.personagem)}</b>: ${esc(partes.join(', '))}${ef.motivo ? ` <small>(${esc(ef.motivo)})</small>` : ''}</li>`;
      }).join('');
      return `
        <article class="fala fala--mestre">
          <span class="fala__quem">Mestre</span>
          <div class="fala__texto">${formatarNarracao(e.texto)}</div>
          ${efeitos ? `<ul class="fala__efeitos">${efeitos}</ul>` : ''}
        </article>`;
    }
    if (e.tipo === 'acao') {
      return `
        <article class="fala fala--acao ${e.pid === eu ? 'fala--minha' : ''}">
          <span class="fala__quem">${esc(e.autor)}</span>
          <div class="fala__texto"><p>${esc(e.texto)}</p></div>
        </article>`;
    }
    if (e.tipo === 'rolagem') {
      return `<p class="fala fala--rolagem"><span aria-hidden="true">🎲</span> ${esc(e.texto)}${e.conta ? ` <small class="num">${esc(e.conta)}</small>` : ''}</p>`;
    }
    return `<p class="fala fala--sistema">${esc(e.texto)}</p>`;
  }).join('');
}

/* ---- o que está acontecendo agora */
function situacao() {
  if (!estado) return '';
  if (estado.pensando) {
    return `<p class="mestre__pensando" role="status"><span class="mestre__pontinhos" aria-hidden="true"><i></i><i></i><i></i></span> O Mestre está escrevendo…</p>`;
  }
  if (estado.erro) {
    return `
      <div class="aviso mestre__erro" role="alert">
        <div>${esc(estado.erro)}</div>
        <button class="btn btn--pequeno" data-acao="mestre-continuar">Tentar de novo</button>
      </div>`;
  }
  if (estado.aguardando) return `<p class="mestre__aguardando">${esc(estado.aguardando)}</p>`;
  return '';
}

/* ---- a vez do jogador: teste pedido, ação, esperar os outros */
function suaVez() {
  if (!estado) return '';
  const eu = meuPid();
  const f = fichaNaMesa();
  const meuTeste = estado.testes.find((t) => t.pid === eu && !t.resultado);
  const outrosTestes = estado.testes.filter((t) => t.pid !== eu && !t.resultado);
  const minhaAcao = estado.acoes.find((a) => a.pid === eu);
  const online = estado.jogadores.filter((j) => j.online);
  const faltam = online.filter((j) => !estado.acoes.some((a) => a.pid === j.pid)).map((j) => j.personagem || j.jogador);
  const travado = estado.pensando || conexao !== 'conectado';

  let html = '';
  if (meuTeste) {
    const p = [...PERICIAS, ...FLUXOS].find((x) => x.nome === meuTeste.pericia);
    const mod = p ? modificador(f, p) : 0;
    html += `
      <section class="cartao mestre__teste">
        <div class="cartao__corpo">
          <span class="campo__rotulo">O Mestre pede um teste</span>
          <h3>${esc(meuTeste.pericia)} <small class="num">dificuldade ${meuTeste.cd}</small></h3>
          ${meuTeste.motivo ? `<p>${esc(meuTeste.motivo)}</p>` : ''}
          ${meuTeste.trama ? '<p class="campo__dica">Com dado de trama: pode trazer uma Oportunidade ou uma Complicação.</p>' : ''}
          <button class="btn btn--principal btn--bloco" data-acao="mestre-rolar" data-teste="${esc(meuTeste.id)}" ${travado ? 'disabled' : ''}>
            Rolar ${esc(meuTeste.pericia)} (${sinal(mod)})
          </button>
        </div>
      </section>`;
  }
  if (outrosTestes.length) {
    html += `<p class="mestre__esperando">Esperando a rolagem de ${esc(outrosTestes.map((t) => `${t.personagem} (${t.pericia})`).join(', '))}.</p>`;
  }

  if (minhaAcao) {
    html += `
      <section class="cartao mestre__acao-enviada">
        <div class="cartao__corpo">
          <span class="campo__rotulo">Sua ação</span>
          <p>${esc(minhaAcao.texto)}</p>
          <div class="linha">
            <button class="btn btn--pequeno" data-acao="mestre-mudar" ${travado ? 'disabled' : ''}>Mudar ação</button>
          </div>
        </div>
      </section>`;
  } else {
    html += `
      <section class="cartao mestre__compositor">
        <div class="cartao__corpo">
          <label class="campo">
            <span class="campo__rotulo">O que ${esc(f.nome)} faz?</span>
            <textarea data-campo-mestre="acao" rows="3" maxlength="1500" placeholder="Ex.: Me aproximo devagar do vulto, com a lança pronta, e pergunto quem está aí."></textarea>
          </label>
          <p class="campo__dica">Descreva o que o personagem faz ou fala. O Mestre responde quando todos da mesa mandarem.</p>
          <div class="linha" style="margin-top:.6rem">
            <button class="btn btn--principal" data-acao="mestre-agir" ${travado || enviando ? 'disabled' : ''}>${enviando ? 'Enviando…' : 'Enviar ação'}</button>
          </div>
        </div>
      </section>`;
  }

  const podeContinuar = !estado.testes.some((t) => !t.resultado);
  html += `
    <div class="mestre__continuar">
      <p class="campo__dica">${faltam.length && estado.acoes.length
        ? `Ainda não agiram: ${esc(faltam.join(', '))}.`
        : 'Sem pressa: o Mestre espera todos agirem.'}</p>
      ${podeContinuar ? `<button class="btn btn--pequeno" data-acao="mestre-continuar" ${travado ? 'disabled' : ''}>Mestre, continue sem esperar</button>` : ''}
    </div>`;
  return html;
}

/* ---- resumo, nova campanha, sair */
function extras() {
  const c = estado?.campanha || {};
  return `
    <details class="cartao mestre__extras">
      <summary class="cartao__cabeca"><h3>Resumo e opções da mesa</h3><span class="cartao__fonte">${esc(c.titulo || 'campanha sem título')}</span></summary>
      <div class="cartao__corpo">
        <label class="campo">
          <span class="campo__rotulo">O que o Mestre lembra da campanha</span>
          <textarea data-campo-mestre="resumo" rows="5" maxlength="1500">${esc(estado?.resumo || '')}</textarea>
        </label>
        <p class="campo__dica">O Mestre esquece o que sai deste resumo. Se ele errou um nome ou um fato, corrija aqui.</p>
        <div class="linha" style="margin-top:.6rem">
          <button class="btn btn--pequeno" data-acao="mestre-resumo">Salvar resumo</button>
        </div>
        <hr class="mestre__divisor">
        <div class="linha">
          <button class="btn btn--pequeno" data-acao="mestre-nova">Começar outra campanha</button>
          <button class="btn btn--pequeno btn--perigo" data-acao="mestre-sair">Sair da mesa</button>
        </div>
      </div>
    </details>`;
}

/* ---- começar a campanha */
function formularioComeco() {
  return `
    <section class="cartao">
      <div class="cartao__cabeca"><h3>Comecem a história</h3></div>
      <div class="cartao__corpo">
        <p>Quem começar, começa para todos na mesa. Esperem os amigos entrarem antes.</p>
        <p class="campo__dica">Mundo: <strong>${fichaAtual()?.jogo === 'mistborn' ? 'Scadrial (Mistborn)' : 'Roshar (Stormlight)'}</strong>, o da sua ficha aberta. Para jogar no outro, abra uma ficha dele antes.</p>
        <label class="campo" style="margin-top:.8rem">
          <span class="campo__rotulo">Nome da campanha (opcional)</span>
          <input data-campo-mestre="titulo" maxlength="80" placeholder="Ex.: A Ponte Esquecida">
        </label>
        <label class="campo" style="margin-top:.8rem">
          <span class="campo__rotulo">Sobre o que é a história? (opcional)</span>
          <textarea data-campo-mestre="premissa" rows="3" maxlength="1200" placeholder="${fichaAtual()?.jogo === 'mistborn' ? 'Ex.: Um nobre desaparece nas brumas de Luthadel e o bando é contratado para achá-lo.' : 'Ex.: Uma caravana some nas Planícies Quebradas e o grupo é contratado para achá-la.'} Deixe em branco e o Mestre inventa."></textarea>
        </label>
        <fieldset class="mestre__tons">
          <legend class="campo__rotulo">Clima</legend>
          <div class="linha">
            ${TONS.map(([id, nome]) => `<button type="button" class="etiqueta alternavel" data-acao="mestre-tom" data-tom="${id}" aria-pressed="${tomEscolhido === id}">${nome}</button>`).join('')}
          </div>
        </fieldset>
        <div class="linha" style="margin-top:1rem">
          ${querNova ? '<button class="btn" data-acao="mestre-voltar">Voltar para a história atual</button>' : ''}
          <button class="btn btn--principal" data-acao="mestre-comecar" ${conexao !== 'conectado' || enviando ? 'disabled' : ''}>${enviando ? 'Começando…' : 'Começar a história'}</button>
        </div>
      </div>
    </section>`;
}

/* ------------------------------------------------------------ ações */
function ligar() {
  ligarAcoes(raiz, {
    'mestre-senha'() { document.dispatchEvent(new CustomEvent('pedir-senha-mesa')); },

    'mestre-criar'() {
      if (!guardarNome()) return;
      convite = '';
      estado = null;
      conectar(codigoNovo());
    },

    'mestre-entrar'() {
      const codigo = limparCodigo(raiz.querySelector('[data-campo-mestre="codigo"]')?.value);
      if (codigo.length < 4) { recado('Digite o código da mesa (4 letras ou mais)'); raiz.querySelector('[data-campo-mestre="codigo"]')?.focus(); return; }
      if (!guardarNome()) return;
      convite = '';
      estado = null;
      history.replaceState(null, '', location.pathname + '#mestre');
      conectar(codigo);
    },

    'mestre-voltar'() { querNova = false; desenharMestre(); },

    'mestre-sair-local'() {
      sairLocal();
    },

    async 'mestre-convidar'() {
      const link = `${location.origin}${location.pathname}?sala=${salaGuardada()}#mestre`;
      const texto = `Vem jogar Cosmere comigo! Mesa ${salaGuardada()}: ${link}`;
      try {
        if (navigator.share) { await navigator.share({ title: 'Mesa de Roshar', text: texto }); return; }
      } catch (e) { if (e.name === 'AbortError') return; }
      try {
        await navigator.clipboard.writeText(texto);
        recado('Convite copiado. Cole no grupo dos amigos.');
      } catch (e) {
        recado(`Código da mesa: ${salaGuardada()}`);
      }
    },

    'mestre-tom'(alvo) {
      tomEscolhido = alvo.dataset.tom;
      raiz.querySelectorAll('[data-acao="mestre-tom"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tom === tomEscolhido)));
      delete desenhado.comecar;
    },

    'mestre-comecar'() {
      const titulo = raiz.querySelector('[data-campo-mestre="titulo"]')?.value || '';
      const premissa = raiz.querySelector('[data-campo-mestre="premissa"]')?.value || '';
      if (mandar({ tipo: 'campanha', titulo, premissa, tom: tomEscolhido, jogo: fichaAtual()?.jogo || 'stormlight' })) {
        enviando = true;
        querNova = false;
        desenharMestre();
      }
    },

    'mestre-agir'() {
      const campo = raiz.querySelector('[data-campo-mestre="acao"]');
      const texto = campo?.value.trim();
      if (!texto) { recado('Escreva o que o personagem faz'); campo?.focus(); return; }
      const f = fichaNaMesa();
      mandar({ tipo: 'ficha', personagem: resumoDaFicha(f) });
      if (mandar({ tipo: 'acao', texto, trechos: trechosPara(texto, f) })) {
        enviando = true;
        campo.value = '';
        desenharMestre();
      }
    },

    'mestre-mudar'() {
      const minha = estado?.acoes.find((a) => a.pid === meuPid());
      if (!mandar({ tipo: 'desfazer-acao' })) return;
      // devolve o texto para o campo, para só ajustar
      rascunhoAcao = minha?.texto || '';
    },

    'mestre-rolar'(alvo) {
      const teste = estado?.testes.find((t) => t.id === alvo.dataset.teste);
      if (!teste) return;
      const f = fichaNaMesa();
      const p = [...PERICIAS, ...FLUXOS].find((x) => x.nome === teste.pericia);
      const mod = p ? modificador(f, p) : 0;
      const r = rolarTeste({ rotulo: `${teste.pericia} (Mestre)`, modificador: mod, trama: teste.trama });
      registrarRolagem(r.total, r.rotulo, r.conta);
      if (mandar({ tipo: 'rolagem', teste: teste.id, total: r.total, d20: r.d20, selo: r.selo, conta: r.conta })) {
        tremer(12);
        recado(`${teste.pericia}: ${r.total}${r.extra ? ' — ' + r.extra : ''}`);
        alvo.disabled = true;
      }
    },

    'mestre-continuar'() {
      mandar({ tipo: 'continuar' });
    },

    'mestre-resumo'() {
      const resumo = raiz.querySelector('[data-campo-mestre="resumo"]')?.value || '';
      if (mandar({ tipo: 'resumo', resumo })) recado('Resumo salvo para todos');
    },

    async 'mestre-nova'() {
      const ok = await confirmar({
        titulo: 'Começar outra campanha?',
        texto: 'A história atual some para todos na mesa e não dá para desfazer. As fichas continuam como estão.',
        confirmar: 'Começar outra campanha', perigo: true,
      });
      if (!ok) return;
      querNova = true;
      desenharMestre();
    },

    async 'mestre-sair'() {
      const ok = await confirmar({
        titulo: 'Sair desta mesa?',
        texto: 'Seu personagem sai da mesa. Para voltar, use o código de novo.',
        confirmar: 'Sair da mesa',
      });
      if (!ok) return;
      mandar({ tipo: 'sair' });
      sairLocal();
    },
  });

  raiz.addEventListener('keydown', (ev) => {
    // Ctrl+Enter envia a ação
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && ev.target.dataset.campoMestre === 'acao') {
      ev.preventDefault();
      raiz.querySelector('[data-acao="mestre-agir"]')?.click();
    }
    if (ev.key === 'Enter' && ev.target.dataset.campoMestre === 'codigo') {
      ev.preventDefault();
      raiz.querySelector('[data-acao="mestre-entrar"]')?.click();
    }
  });
}

function guardarNome() {
  const campo = raiz.querySelector('[data-campo-mestre="jogador"]');
  const nome = campo?.value.trim();
  if (!nome) { recado('Diga seu nome para os amigos saberem quem é quem'); campo?.focus(); return false; }
  const f = fichaAtual();
  f.jogador = nome;
  localStorage.setItem(CH.ficha, f.id);
  salvar();
  return true;
}

function sairLocal() {
  clearTimeout(religar);
  localStorage.removeItem(CH.sala);
  if (ws) { ws.onclose = null; try { ws.close(); } catch (e) {} ws = null; }
  conexao = 'desligado';
  estado = null;
  desenharMestre();
}
