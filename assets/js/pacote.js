/* =========================================================================
   pacote.js — o conteúdo dos livros do próprio jogador
   O pacote é grande demais para o localStorage, então mora no IndexedDB.
   Ele nunca sai do navegador: não há servidor para onde mandar.
   ========================================================================= */

import { jogoAtual } from './sistema.js';
const BANCO = 'mesa-roshar';
const ARMAZEM = 'pacote';
const CHAVE = 'atual';

function abrirBanco() {
  return new Promise((ok, erro) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(ARMAZEM)) req.result.createObjectStore(ARMAZEM);
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => erro(req.error);
  });
}

function transacao(modo, acao) {
  return abrirBanco().then((db) => new Promise((ok, erro) => {
    const t = db.transaction(ARMAZEM, modo);
    const pedido = acao(t.objectStore(ARMAZEM));
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => erro(pedido.error);
  }));
}

export const gravarPacote = (dados) => transacao('readwrite', (loja) => loja.put(dados, CHAVE));
export const lerPacote    = ()      => transacao('readonly',  (loja) => loja.get(CHAVE));
export const apagarPacote = ()      => transacao('readwrite', (loja) => loja.delete(CHAVE));


export const normalizar = (s) =>
  String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* O pacote na memória, já com o texto normalizado para a busca não refazer
   esse trabalho a cada tecla. É lido por um acessor, e não por um export
   mutável: binding que muda depois do import é fonte de bug silencioso. */
let PACOTE = null;
let VISTA_MISTBORN = null;

/* Em ficha de Mistborn, o pacote é visto pelo lado de Mistborn: os talentos,
   culturas, conjuntos e perícias de lá ocupam os mesmos campos, para o
   construtor e o catálogo funcionarem sem saber de qual jogo vieram.
   radiantes = trilhas de Nascido do Metal + Artes Metálicas;
   cantor = talentos de ancestralidade (Kandra e Sangue de Koloss). */
export function pacoteAtual() {
  if (!PACOTE || jogoAtual() !== 'mistborn') return PACOTE;
  if (!PACOTE.mistborn) return { ...PACOTE, talentos: { heroicos: [], radiantes: [], cantor: [] },
                                 culturas: [], conjuntos: [], pericias: [], semMistborn: true };
  if (!VISTA_MISTBORN) {
    const m = PACOTE.mistborn;
    VISTA_MISTBORN = {
      ...PACOTE,
      talentos: {
        heroicos: m.talentos.heroicos || [],
        radiantes: [...(m.talentos.nascidos || []), ...(m.talentos.artes || [])],
        cantor: m.talentos.ancestrais || [],
        nascidos: m.talentos.nascidos || [],
        artes: m.talentos.artes || [],
      },
      culturas: m.culturas || [], conjuntos: m.conjuntos || [], pericias: m.pericias || [],
    };
  }
  return VISTA_MISTBORN;
}

/* Que livros a busca olha em cada jogo. */
const ehDeMistborn = (livro) => /mistborn/i.test(livro);
/* Aventuras prontas (Primeiros Passos, Ponte Nove) não são regra: ficam fora
   da busca, da aba Regras e dos trechos que vão para o Mestre. */
const ehAventura = (livro) => /primeiros passos|ponte nove/i.test(livro);
const livroDoJogo = (livro, jogo = jogoAtual()) =>
  !ehAventura(livro) && (jogo === 'mistborn') === ehDeMistborn(livro);

/* Nome de arquivo que o grupo subiu vira nome legível. O livro antigo de
   Mistborn é de outro sistema de regras: fica no jogo Mistborn, avisado. */
const NOMES_DOS_LIVROS = {
  'vdoc.pub_mistborn-adventure-': 'Mistborn antigo (outro sistema, em inglês)',
  Player_Quick_Reference: 'Referência rápida',
  Regras: 'Guia de Regras',
  Mundo: 'Guia do Mundo de Roshar',
  'Visão Geral MJ': 'Resumo para o mestre',
  Mistborn: 'Guia de Regras de Mistborn',
};
export const nomeDoLivro = (livro) => NOMES_DOS_LIVROS[livro] || livro;

export function validarPacote(dados) {
  if (!dados || typeof dados !== 'object') throw new Error('Arquivo vazio ou ilegível.');
  if (dados.formato !== 'mesa-roshar/pacote') {
    throw new Error('Isso não parece um pacote da Mesa de Roshar. Gere um com ferramentas/gerar_pacote.py.');
  }
  if (!Array.isArray(dados.paginas)) throw new Error('O pacote não tem páginas indexadas.');
  return dados;
}

export function prepararPacote(dados) {
  dados.paginas.forEach((p) => { p.norm = normalizar(p.texto); });
  dados.talentos ??= { heroicos: [], radiantes: [], cantor: [] };
  PACOTE = dados;
  VISTA_MISTBORN = null;
  return dados;
}

export async function carregarPacoteSalvo() {
  try {
    const guardado = await lerPacote();
    if (guardado) return prepararPacote(guardado);
  } catch (e) {
    console.warn('Não consegui abrir o pacote guardado.', e);
  }
  return null;
}

export async function instalarPacote(arquivo) {
  const dados = validarPacote(JSON.parse(await arquivo.text()));
  await gravarPacote(dados);
  return prepararPacote(dados);
}

export async function removerPacote() {
  await apagarPacote();
  PACOTE = null;
  VISTA_MISTBORN = null;
  // sem isso a senha guardada reinstalaria o pacote na próxima abertura
  localStorage.removeItem('mesa-roshar:senha');
  localStorage.removeItem('mesa-roshar:pacote-id');
}

/* ---- Pacote da mesa: vem junto com o site, trancado com a senha do grupo.
   Quem digita a senha uma vez não precisa mais dela neste navegador; se o
   pacote do site mudar, ele é aberto de novo sozinho com a senha guardada. */

const SENHA_GUARDADA = 'mesa-roshar:senha';
const ID_INSTALADO = 'mesa-roshar:pacote-id';
const PASTA_MESA = new URL('../mesa/', import.meta.url);

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function lerMetaDaMesa() {
  try {
    const r = await fetch(new URL('pacote.meta.json', PASTA_MESA), { cache: 'no-cache' });
    if (!r.ok) return null;
    const meta = await r.json();
    return meta.formato === 'mesa-roshar/cifrado' ? meta : null;
  } catch (e) {
    return null;  // sem internet: segue com o que estiver guardado
  }
}

async function abrirPacoteDaMesa(meta, senha) {
  const r = await fetch(new URL(`pacote.bin?v=${meta.id}`, PASTA_MESA));
  if (!r.ok) throw new Error('Não consegui baixar o pacote da mesa.');
  const cifrado = await r.arrayBuffer();
  // sem acento e sem maiúscula: o teclado do celular não derruba ninguém
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalizar(senha).trim()), 'PBKDF2', false, ['deriveKey']);
  const chave = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: b64(meta.sal), iterations: meta.iteracoes },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
  let gz;
  try {
    gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(meta.iv) }, chave, cifrado);
  } catch (e) {
    throw new Error('Senha errada.');
  }
  const texto = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return validarPacote(JSON.parse(texto));
}

/** Abre o pacote da mesa com a senha, guarda tudo e deixa pronto para uso. */
export async function destrancarPacote(meta, senha) {
  const dados = await abrirPacoteDaMesa(meta, senha.trim());
  await gravarPacote(dados);
  localStorage.setItem(SENHA_GUARDADA, senha.trim());
  localStorage.setItem(ID_INSTALADO, meta.id);
  return prepararPacote(dados);
}

/** Na abertura: usa o guardado, ou atualiza sozinho com a senha já digitada.
    Devolve 'pronto', 'pedir-senha' (há pacote da mesa e falta a senha) ou 'sem-pacote'. */
export async function prepararPacoteDaMesa() {
  const guardado = await carregarPacoteSalvo();
  const meta = await lerMetaDaMesa();
  if (!meta) return guardado ? 'pronto' : 'sem-pacote';
  const senha = localStorage.getItem(SENHA_GUARDADA);
  if (guardado && localStorage.getItem(ID_INSTALADO) === meta.id) return 'pronto';
  if (senha) {
    try { await destrancarPacote(meta, senha); return 'pronto'; } catch (e) { /* senha trocou */ }
  }
  return guardado ? 'pronto' : 'pedir-senha';
}

/**
 * Busca no texto dos livros.
 * A frase inteira vale muito mais que os termos soltos, mas com retorno
 * decrescente — um bloco de estatísticas que repete o termo não pode vencer
 * a página que define a regra. Título de seção batendo vale mais ainda.
 */
export function buscar(consulta, { livro = '', limite = 40, jogo = jogoAtual() } = {}) {
  if (!PACOTE) return [];
  const alvo = normalizar(consulta).trim();
  if (alvo.length < 2) return [];
  const termos = alvo.split(/\s+/).filter(Boolean);
  const achados = [];

  // "Regras" é o livro de regras do jogo da ficha
  const alvoLivro = livro === 'Regras' && jogo === 'mistborn' ? 'Mistborn' : livro;
  for (const pagina of PACOTE.paginas) {
    if (alvoLivro ? pagina.livro !== alvoLivro : !livroDoJogo(pagina.livro, jogo)) continue;

    let pontos = 0;
    let temTodos = true;
    for (const termo of termos) {
      const vezes = pagina.norm.split(termo).length - 1;
      if (!vezes) { temTodos = false; break; }
      pontos += vezes;
    }
    if (!temTodos) continue;

    if (termos.length > 1) {
      const frases = pagina.norm.split(alvo).length - 1;
      pontos += Math.min(frases, 3) * 120;
    }
    const titulos = pagina.titulos || [];
    if (titulos.some((t) => normalizar(t).includes(alvo))) pontos += 300;
    else if (titulos.some((t) => normalizar(t).includes(termos[0]))) pontos += 60;
    if (pagina.livro === 'Regras' || pagina.livro === 'Mistborn') pontos += 8;   // a mecânica costuma estar lá

    achados.push({ pagina, pontos });
  }

  achados.sort((a, b) => b.pontos - a.pontos);
  return achados.slice(0, limite).map(({ pagina }) => {
    let i = pagina.norm.indexOf(alvo);
    if (i < 0) i = pagina.norm.indexOf(termos[0]);
    const inicio = Math.max(0, i - 220);
    return {
      livro: pagina.livro,
      pagina: pagina.pagina,
      trecho: (inicio > 0 ? '…' : '') + pagina.texto.slice(inicio, inicio + 1400),
      termos,
    };
  });
}

export const livrosDoPacote = (jogo = jogoAtual()) =>
  PACOTE ? [...new Set(PACOTE.paginas.map((p) => p.livro))].filter((l) => livroDoJogo(l, jogo)) : [];

/** O pacote tem os livros de Mistborn? */
export const temMistborn = () => !!PACOTE?.paginas.some((p) => ehDeMistborn(p.livro));

/** Realce sem acento: "persuasao" acha "Persuasão". */
const CLASSES = { a: '[aáàâã]', e: '[eéê]', i: '[ií]', o: '[oóôõ]', u: '[uú]', c: '[cç]' };

export function realcar(texto, termos, escapar) {
  let html = escapar(texto);
  for (const termo of termos) {
    if (termo.length < 2 || !/^[a-z0-9]+$/.test(termo)) continue;
    const padrao = termo.split('').map((c) => CLASSES[c] || c).join('');
    html = html.replace(new RegExp(`(${padrao})`, 'gi'), '<mark>$1</mark>');
  }
  return html;
}
