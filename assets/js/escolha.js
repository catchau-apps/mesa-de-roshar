/* =========================================================================
   lista-escolha.js — lista de lista-escolha no lugar do <select> nativo
   O <select> continua na página e continua sendo a fonte da verdade: os
   painéis leem .value e escutam 'change' nele como sempre. Este módulo só
   põe na frente um botão e, ao tocar, uma lista que mostra todas as opções,
   marca a atual, agrupa (optgroup), busca quando a lista é longa e, no
   celular, abre por baixo da tela. Um <select data-nativo> fica como está.
   ========================================================================= */

const BUSCA_A_PARTIR_DE = 9;
const CELULAR = matchMedia('(max-width: 640px)');
let aberta = null;   // { sel, botao, caixa }
let sequencia = 0;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const normalizar = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function rotuloDe(sel) {
  if (sel.getAttribute('aria-label')) return sel.getAttribute('aria-label');
  const lab = sel.closest('label') || (sel.id && document.querySelector(`label[for="${sel.id}"]`));
  return lab ? (lab.querySelector('.campo__rotulo')?.textContent || lab.textContent).trim() : '';
}

function textoAtual(sel) {
  const op = sel.options[sel.selectedIndex];
  return op ? op.textContent.trim() : '';
}

function atualizarBotao(sel) {
  const botao = sel._escolha;
  if (!botao) return;
  botao.querySelector('.lista-escolha-botao__texto').textContent = textoAtual(sel) || '—';
  botao.disabled = sel.disabled;
  const vazio = sel.value === '' && sel.options[sel.selectedIndex]?.value === '';
  botao.classList.toggle('lista-escolha-botao--vazio', vazio);
}

/* .value e .selectedIndex mudados por código também atualizam o botão. */
function vigiarValor(sel) {
  for (const prop of ['value', 'selectedIndex']) {
    const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
    Object.defineProperty(sel, prop, {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) { desc.set.call(this, v); atualizarBotao(this); },
    });
  }
}

function melhorar(sel) {
  if (sel._escolha || sel.multiple || sel.hasAttribute('data-nativo') || Number(sel.size) > 1) return;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'lista-escolha-botao';
  botao.setAttribute('aria-haspopup', 'listbox');
  botao.setAttribute('aria-expanded', 'false');
  const rot = rotuloDe(sel);
  if (rot && !sel.closest('label')) botao.setAttribute('aria-label', rot);
  botao.innerHTML = `<span class="lista-escolha-botao__texto"></span>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  if (sel.style.cssText) {
    // a largura escolhida para o select vale para o botão; borda e enchimento não
    for (const p of ['max-width', 'min-width', 'width', 'flex']) {
      const v = sel.style.getPropertyValue(p);
      if (v) botao.style.setProperty(p, v);
    }
  }
  // antes do select: o <label> que envolve os dois passa a apontar para o botão
  sel.before(botao);
  sel.classList.add('lista-escolha-escondida');
  sel.tabIndex = -1;
  sel.setAttribute('aria-hidden', 'true');
  sel._escolha = botao;
  botao._sel = sel;
  sel.focus = (o) => botao.focus(o);
  vigiarValor(sel);
  sel.addEventListener('change', () => atualizarBotao(sel));
  // opções trocadas por innerHTML (redesenho parcial) também atualizam
  new MutationObserver(() => atualizarBotao(sel)).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
  botao.addEventListener('click', () => (aberta?.sel === sel ? fechar() : abrir(sel)));
  botao.addEventListener('keydown', (ev) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(ev.key)) { ev.preventDefault(); abrir(sel); }
  });
  atualizarBotao(sel);
}

function itensDe(sel) {
  const itens = [];
  for (const filho of sel.children) {
    if (filho.tagName === 'OPTGROUP') {
      itens.push({ grupo: filho.label });
      for (const op of filho.children) itens.push({ op, dentro: true });
    } else if (filho.tagName === 'OPTION') itens.push({ op: filho });
  }
  return itens;
}

function pintarLista(caixa, sel, filtro) {
  const alvo = normalizar(filtro).trim();
  const itens = itensDe(sel);
  let html = '';
  let grupoPendente = null;
  let algum = false;
  for (const it of itens) {
    if (it.grupo != null) { grupoPendente = it.grupo; continue; }
    const op = it.op;
    if (op.hidden) continue;
    const texto = op.textContent.trim();
    if (alvo && !normalizar(texto).includes(alvo)) continue;
    if (grupoPendente != null && it.dentro) {
      html += `<li class="lista-escolha__grupo" role="presentation">${esc(grupoPendente)}</li>`;
      grupoPendente = null;
    }
    const atual = op.selected;
    html += `<li role="option" id="${sel._idLista}-${op.index}" data-indice="${op.index}"
      class="lista-escolha__item${it.dentro ? ' lista-escolha__item--dentro' : ''}"
      aria-selected="${atual}" ${op.disabled ? 'aria-disabled="true"' : ''}>
      <svg class="lista-escolha__marca" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>${esc(texto)}</span></li>`;
    algum = true;
  }
  const ul = caixa.querySelector('.lista-escolha__lista');
  ul.innerHTML = algum ? html : '<li class="lista-escolha__nada" role="presentation">Nada com esse nome</li>';
}

function posicionar() {
  if (!aberta) return;
  const { botao, caixa } = aberta;
  if (CELULAR.matches) { caixa.classList.add('lista-escolha--folha'); caixa.style.cssText = ''; return; }
  caixa.classList.remove('lista-escolha--folha');
  const r = botao.getBoundingClientRect();
  const largura = Math.max(r.width, 240);
  const abaixo = innerHeight - r.bottom - 12;
  const acima = r.top - 12;
  const praCima = abaixo < 260 && acima > abaixo;
  const altura = Math.min(420, praCima ? acima : abaixo);
  caixa.style.left = `${Math.min(Math.max(8, r.left), innerWidth - largura - 8)}px`;
  caixa.style.width = `${Math.min(largura, innerWidth - 16)}px`;
  caixa.style.maxHeight = `${Math.max(160, altura)}px`;
  caixa.style.top = praCima ? '' : `${r.bottom + 4}px`;
  caixa.style.bottom = praCima ? `${innerHeight - r.top + 4}px` : '';
}

function ativo(caixa) { return caixa.querySelector('.lista-escolha__item[data-ativo]'); }
function marcarAtivo(caixa, li) {
  ativo(caixa)?.removeAttribute('data-ativo');
  if (!li) return;
  li.setAttribute('data-ativo', '');
  li.scrollIntoView({ block: 'nearest' });
  (caixa.querySelector('.lista-escolha__filtro') || caixa.querySelector('.lista-escolha__lista'))
    .setAttribute('aria-activedescendant', li.id);
}
function mover(caixa, passo) {
  const todos = [...caixa.querySelectorAll('.lista-escolha__item:not([aria-disabled])')];
  if (!todos.length) return;
  const i = todos.indexOf(ativo(caixa));
  marcarAtivo(caixa, todos[i < 0 ? 0 : Math.min(todos.length - 1, Math.max(0, i + passo))]);
}

function escolher(indice) {
  const { sel } = aberta;
  const mudou = sel.selectedIndex !== indice;
  fechar(true);
  if (mudou) {
    sel.selectedIndex = indice;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function abrir(sel) {
  fechar();
  if (sel.disabled) return;
  const botao = sel._escolha;
  sel._idLista ||= `escolha-${++sequencia}`;
  const longa = sel.options.length >= BUSCA_A_PARTIR_DE;
  const caixa = document.createElement('div');
  caixa.className = 'lista-escolha';
  caixa.setAttribute('popover', 'manual');
  const titulo = rotuloDe(sel);
  caixa.innerHTML = `
    <div class="lista-escolha__cabeca">
      <strong>${esc(titulo || 'Escolha')}</strong>
      <button type="button" class="lista-escolha__fechar" aria-label="Fechar a lista">✕</button>
    </div>
    ${longa ? `<input class="lista-escolha__filtro" type="search" placeholder="Buscar na lista" aria-label="Buscar em ${esc(titulo || 'opções')}" autocomplete="off" aria-controls="${sel._idLista}">` : ''}
    <ul class="lista-escolha__lista" role="listbox" id="${sel._idLista}" tabindex="-1" aria-label="${esc(titulo || 'Opções')}"></ul>`;
  // dentro do <dialog> aberto, senão o modal deixa a lista sem resposta
  (botao.closest('dialog[open]') || document.body).append(caixa);
  pintarLista(caixa, sel, '');
  caixa.showPopover?.();
  aberta = { sel, botao, caixa };
  botao.setAttribute('aria-expanded', 'true');
  posicionar();
  const atual = caixa.querySelector('.lista-escolha__item[aria-selected="true"]');
  marcarAtivo(caixa, atual || caixa.querySelector('.lista-escolha__item:not([aria-disabled])'));
  (caixa.querySelector('.lista-escolha__filtro') || caixa.querySelector('.lista-escolha__lista')).focus({ preventScroll: true });

  caixa.addEventListener('click', (ev) => {
    if (ev.target.closest('.lista-escolha__fechar')) { fechar(true); return; }
    const li = ev.target.closest('.lista-escolha__item');
    if (li && !li.hasAttribute('aria-disabled')) escolher(Number(li.dataset.indice));
  });
  caixa.addEventListener('input', (ev) => {
    if (!ev.target.matches('.lista-escolha__filtro')) return;
    ev.stopPropagation();
    pintarLista(caixa, sel, ev.target.value);
    marcarAtivo(caixa, caixa.querySelector('.lista-escolha__item:not([aria-disabled])'));
  });
  let digitado = '', relogio;
  caixa.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Escape') { ev.preventDefault(); fechar(true); return; }
    if (ev.key === 'ArrowDown') { ev.preventDefault(); mover(caixa, 1); return; }
    if (ev.key === 'ArrowUp') { ev.preventDefault(); mover(caixa, -1); return; }
    if (ev.key === 'Home' && !longa) { ev.preventDefault(); mover(caixa, -1e6); return; }
    if (ev.key === 'End' && !longa) { ev.preventDefault(); mover(caixa, 1e6); return; }
    if (ev.key === 'Enter') { ev.preventDefault(); const li = ativo(caixa); if (li) escolher(Number(li.dataset.indice)); return; }
    if (ev.key === 'Tab') { fechar(true); return; }
    if (!longa && ev.key.length === 1) {   // digitar a letra pula para a opção
      digitado += normalizar(ev.key); clearTimeout(relogio); relogio = setTimeout(() => (digitado = ''), 600);
      const li = [...caixa.querySelectorAll('.lista-escolha__item:not([aria-disabled])')]
        .find((x) => normalizar(x.textContent.trim()).startsWith(digitado));
      if (li) marcarAtivo(caixa, li);
    }
  });
}

function fechar(voltarFoco = false) {
  if (!aberta) return;
  const { botao, caixa } = aberta;
  aberta = null;
  botao.setAttribute('aria-expanded', 'false');
  try { caixa.hidePopover?.(); } catch (e) { /* já fechada */ }
  caixa.remove();
  if (voltarFoco && botao.isConnected) botao.focus({ preventScroll: true });
}

/* tocar fora fecha; rolar a página reposiciona; trocar de tamanho também */
document.addEventListener('pointerdown', (ev) => {
  if (!aberta) return;
  if (aberta.caixa.contains(ev.target) || aberta.botao.contains(ev.target)) return;
  fechar();
}, true);
addEventListener('resize', posicionar);
document.addEventListener('scroll', (ev) => {
  if (aberta && !aberta.caixa.contains(ev.target)) posicionar();
}, true);

/** Melhora todo <select> que existe agora e todo que aparecer depois. */
export function ligarEscolhas(raiz = document.body) {
  raiz.querySelectorAll('select').forEach(melhorar);
  new MutationObserver((mudancas) => {
    for (const m of mudancas) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.tagName === 'SELECT') melhorar(n);
      else n.querySelectorAll?.('select').forEach(melhorar);
    }
    if (aberta && !aberta.botao.isConnected) fechar();
  }).observe(raiz, { childList: true, subtree: true });
}
