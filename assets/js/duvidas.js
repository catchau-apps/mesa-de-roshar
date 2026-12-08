/* =========================================================================
   duvidas.js — "Pergunte às regras": tirador de dúvidas com IA.
   1. O aparelho acha nos livros os trechos mais ligados à pergunta.
   2. Manda pergunta + trechos ao servidor do Mestre, que chama a IA.
   3. A IA responde só com os trechos e cita [n]; aqui o [n] vira
      "livro, página", e tocar mostra o trecho que ela leu.
   ========================================================================= */

import { trechosParaPergunta } from './pacote.js';
import { enderecoServidor, chaveDaMesa } from './painel-mestre.js';
import { esc } from './ui.js';

const EXEMPLOS = {
  stormlight: ['Como funciona agarrar alguém?', 'O que acontece quando a vida chega a zero?', 'Quanto de Investidura gasta para curar?'],
  mistborn: ['Posso me empurrar com Aço no meio de um salto?', 'O que acontece quando fico sem metal?', 'Como funciona guardar força numa mente de metal?'],
};

const estado = { rascunho: '', conversa: [], carregando: '', erro: '', jogo: '' };

const urlDuvida = () => enderecoServidor().replace(/^ws/, 'http') + '/duvida';

/** O texto da IA vira HTML: parágrafos, listas, negrito e as citações. */
function formatar(texto, trechos, indice) {
  const linhas = esc(texto).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').split('\n');
  let html = '', lista = false;
  for (const l of linhas) {
    const item = l.match(/^\s*[-•]\s+(.*)/);
    if (item) { if (!lista) { html += '<ul>'; lista = true; } html += `<li>${item[1]}</li>`; continue; }
    if (lista) { html += '</ul>'; lista = false; }
    if (l.trim()) html += `<p>${l}</p>`;
  }
  if (lista) html += '</ul>';
  return html.replace(/\[(\d+)\]/g, (m, n) => {
    const t = trechos[Number(n) - 1];
    return t ? `<button type="button" class="fonte" data-acao="duvida-fonte" data-conversa="${indice}" data-trecho="${Number(n) - 1}"
      aria-label="Fonte: ${esc(t.livro)}, página ${esc(t.pagina)}">${esc(t.livro)}, p. ${esc(t.pagina)}</button>` : '';
  });
}

function bolha(item, i) {
  const aberto = item.aberto ?? -1;
  return `
    <div class="duvida__troca">
      <p class="duvida__pergunta">${esc(item.pergunta)}</p>
      <div class="duvida__resposta${item.achou ? '' : ' duvida__resposta--sem'}">
        ${formatar(item.resposta, item.trechos, i)}
        ${aberto >= 0 && item.trechos[aberto] ? `
          <blockquote class="duvida__trecho"><cite>${esc(item.trechos[aberto].livro)}, página ${esc(item.trechos[aberto].pagina)}</cite>${esc(item.trechos[aberto].texto.replace(/\s+/g, ' ').trim())}</blockquote>` : ''}
        ${item.reserva ? '<p class="duvida__nota">Respondido pela IA reserva (a principal estava sem cota).</p>' : ''}
      </div>
    </div>`;
}

export function cartaoDuvidas(jogo) {
  if (estado.jogo && estado.jogo !== jogo) { estado.conversa = []; estado.erro = ''; }
  estado.jogo = jogo;
  const ultima = estado.conversa.at(-1);
  const sugestoes = estado.carregando ? [] : ultima ? ultima.sugestoes : EXEMPLOS[jogo];
  return `
    <section class="cartao duvida">
      <div class="cartao__corpo">
        ${estado.conversa.length ? `
          <div class="duvida__conversa" aria-live="polite">${estado.conversa.map(bolha).join('')}</div>` : `
          <p class="duvida__explica">Pergunte do seu jeito. A IA lê os trechos dos livros de ${jogo === 'mistborn' ? 'Mistborn' : 'Stormlight'} que combinam com a pergunta e diz em que página está cada coisa.</p>`}
        ${estado.carregando ? `<p class="duvida__carregando" role="status"><span class="girando" aria-hidden="true"></span>${estado.carregando}</p>` : ''}
        ${estado.erro ? `<p class="duvida__erro" role="alert">${esc(estado.erro)}</p>` : ''}
        <form class="duvida__form" data-duvida-form>
          <label class="campo__rotulo" for="duvida-texto">${estado.conversa.length ? 'Outra pergunta' : 'Sua pergunta'}</label>
          <textarea id="duvida-texto" data-duvida-texto rows="2" maxlength="600"
            placeholder="Ex.: ${esc(EXEMPLOS[jogo][0])}" ${estado.carregando ? 'disabled' : ''}>${esc(estado.rascunho)}</textarea>
          <div class="duvida__botoes">
            <button class="btn btn--principal" type="submit" ${estado.carregando ? 'disabled' : ''}>
              ${estado.carregando ? 'Perguntando…' : 'Perguntar'}</button>
            ${estado.conversa.length && !estado.carregando ? '<button class="btn btn--fantasma" type="button" data-acao="duvida-nova">Começar outra conversa</button>' : ''}
          </div>
        </form>
        ${sugestoes?.length ? `
          <div class="duvida__sugestoes">
            <span>${ultima ? 'Para continuar:' : 'Exemplos:'}</span>
            ${sugestoes.map((s) => `<button type="button" class="etiqueta alternavel" data-acao="duvida-sugestao" data-texto="${esc(s)}">${esc(s)}</button>`).join('')}
          </div>` : ''}
        <p class="duvida__aviso">A IA pode errar: confira na página citada. O texto dos trechos vai para a IA do Google (Gemini), que no plano grátis pode usá-lo para melhorar os produtos dela.</p>
      </div>
    </section>`;
}

async function perguntar(pergunta, redesenhar) {
  pergunta = pergunta.trim();
  if (pergunta.length < 3 || estado.carregando) return;
  estado.erro = ''; estado.rascunho = pergunta;
  const chave = await chaveDaMesa();
  if (!chave) { estado.erro = 'Falta a senha da mesa neste aparelho. Digite-a na aba Mestre.'; redesenhar(); return; }

  estado.carregando = 'Procurando nos livros…'; redesenhar();
  const historico = estado.conversa.slice(-3).map((c) => ({ pergunta: c.pergunta, resposta: c.resposta }));
  const anterior = estado.conversa.slice(-2).map((c) => c.pergunta).join(' ');
  try {
    // 1) a IA diz que nomes de regra procurar (só a pergunta vai nesta etapa)
    let termos = [];
    try {
      const r0 = await fetch(urlDuvida(), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ etapa: 'termos', chave, jogo: estado.jogo, pergunta, historico }),
        signal: AbortSignal.timeout(25_000),
      });
      termos = (await r0.json().catch(() => ({}))).termos || [];
    } catch (e) { /* segue só com a pergunta */ }
    // 2) o aparelho busca nos livros; 3) a IA responde com os trechos
    const trechos = trechosParaPergunta(pergunta, { jogo: estado.jogo, anterior, termos });
    estado.carregando = 'Lendo os trechos e montando a resposta…'; redesenhar();
    const r = await fetch(urlDuvida(), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chave, jogo: estado.jogo, pergunta, trechos, historico,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok || !dados.ok) throw new Error(dados.texto || 'O servidor não respondeu direito. Tente de novo.');
    estado.conversa.push({ pergunta, trechos, termos, resposta: dados.resposta, achou: dados.achou, sugestoes: dados.sugestoes || [], reserva: dados.reserva });
    estado.rascunho = '';
  } catch (e) {
    estado.erro = e.name === 'TimeoutError' || e.name === 'TypeError'
      ? 'Não consegui falar com o servidor. Confira a internet e tente de novo.'
      : e.message;
  }
  estado.carregando = '';
  redesenhar();
  const conversa = document.querySelector('.duvida__conversa');
  conversa?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/** Liga os eventos uma vez, no painel de Regras. */
export function ligarDuvidas(raiz, redesenhar) {
  raiz.addEventListener('submit', (ev) => {
    if (!ev.target.matches('[data-duvida-form]')) return;
    ev.preventDefault();
    perguntar(ev.target.querySelector('[data-duvida-texto]').value, redesenhar);
  });
  raiz.addEventListener('input', (ev) => {
    if (ev.target.matches('[data-duvida-texto]')) estado.rascunho = ev.target.value;
  });
  raiz.addEventListener('keydown', (ev) => {
    // Enter pergunta; Shift+Enter quebra a linha
    if (ev.target.matches('[data-duvida-texto]') && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      ev.target.form.requestSubmit();
    }
  });
  raiz.addEventListener('click', (ev) => {
    const alvo = ev.target.closest('[data-acao^="duvida-"]');
    if (!alvo) return;
    const acao = alvo.dataset.acao;
    if (acao === 'duvida-sugestao') perguntar(alvo.dataset.texto, redesenhar);
    if (acao === 'duvida-nova') { estado.conversa = []; estado.erro = ''; estado.rascunho = ''; redesenhar(); raiz.querySelector('[data-duvida-texto]')?.focus(); }
    if (acao === 'duvida-fonte') {
      const item = estado.conversa[Number(alvo.dataset.conversa)];
      const n = Number(alvo.dataset.trecho);
      item.aberto = item.aberto === n ? -1 : n;
      redesenhar();
    }
  });
}
