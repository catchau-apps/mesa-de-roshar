/* =========================================================================
   catalogo.js — consultar o livro sem sair da ficha

   Duas janelas: o catálogo de talentos (buscar, filtrar, ler a descrição
   inteira e mandar direto para a ficha) e a descrição de uma perícia.
   Tudo sai do pacote de dados do próprio jogador.
   ========================================================================= */

import { pacoteAtual, normalizar, buscar } from './pacote.js';
import { condicaoPorNome, ACOES_RADIANTE, ehMistborn } from './sistema.js';
import { conferirPreRequisitos } from './prerequisitos.js';
import { esc, recado } from './ui.js';

const SITUACAO = {
  atende:     { rotulo: 'você atende',         classe: 'etiqueta--luz' },
  falta:      { rotulo: 'falta pré-requisito', classe: 'etiqueta--granada' },
  indefinido: { rotulo: 'confira com o mestre',    classe: 'etiqueta--ambar' },
};

const MARCA_CLAUSULA = {
  true:  { sinal: '✓', titulo: 'você atende esta condição' },
  false: { sinal: '✕', titulo: 'esta condição ainda não é atendida' },
  null:  { sinal: '?', titulo: 'depende do que aconteceu na mesa — o app não tem como saber' },
};

/** As cláusulas de pré-requisito, com o sinal e a explicação de cada uma. */
export function chipsDeClausulas(clausulas) {
  if (!clausulas.length) {
    return `<span data-ok="true" title="este talento não exige nada">✓ sem pré-requisito</span>`;
  }
  return clausulas.map((c) => {
    const marca = MARCA_CLAUSULA[String(c.resultado)];
    return `<span data-ok="${c.resultado}" title="${esc(marca.titulo)}">${marca.sinal} ${esc(c.texto)}</span>`;
  }).join('');
}

/** Todos os talentos com este nome — o mesmo nome existe em ordens diferentes. */
function acharTalentos(nome) {
  const alvo = normalizar(nome);
  return todosOsTalentos().filter((t) => normalizar(t.nome) === alvo);
}

/** A ficha do livro sobre um talento que já está na ficha do personagem. */
export function abrirDescricaoDoTalento(nome, ficha) {
  const achados = acharTalentos(nome);

  const dlg = document.createElement('dialog');
  dlg.innerHTML = `
    <div class="dialogo__cabeca">
      <h2>${esc(nome)}</h2>
      <button class="btn btn--fantasma" type="button" data-fechar
        aria-label="Fechar" style="margin-left:auto;width:38px;padding:0">✕</button>
    </div>
    <div class="dialogo__corpo" style="max-height:70vh;overflow:auto">
      ${achados.length ? achados.map((t) => {
        const { situacao, clausulas } = conferirPreRequisitos(t, ficha);
        return `
          <article class="talento" data-situacao="${situacao}" style="margin-bottom:.6rem">
            <p class="talento__origem" style="margin-top:0">
              ${esc(t.grupo || t.tipo)}${t.especializacao ? ' · ' + esc(t.especializacao) : ''}
              ${t.pagina ? ' · p.' + t.pagina : ''}
              ${t.ativacao ? ' · <strong>' + esc(t.ativacao) + '</strong>' : ''}
            </p>
            <p class="talento__pre">${chipsDeClausulas(clausulas)}</p>
            <p class="talento__texto">${t.descricao ? esc(t.descricao) : `O texto deste talento não saiu certo do livro: leia na página ${t.pagina || "do livro"}.`}</p>
          </article>`;
      }).join('')
      : `<p class="campo__dica">${pacoteAtual()
          ? 'Esse talento não está no pacote — deve ser anotação sua. O texto fica por sua conta.'
          : 'Digite a senha da mesa na aba Regras para ler a descrição do livro aqui.'}</p>`}
    </div>`;
  document.body.append(dlg);
  const fechar = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('click', (ev) => { if (ev.target.closest('[data-fechar]')) fechar(); });
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); fechar(); });
  dlg.showModal();
}

/** Todos os talentos do pacote, com o grupo já normalizado. */
function todosOsTalentos() {
  const p = pacoteAtual();
  if (!p?.talentos) return [];
  if (p.talentos.artes) {   // Mistborn
    return [
      ...(p.talentos.heroicos || []).map((t) => ({ ...t, tipo: 'Trilha heroica' })),
      ...(p.talentos.nascidos || []).map((t) => ({ ...t, tipo: 'Nascido do Metal' })),
      ...(p.talentos.artes || []).map((t) => ({ ...t, tipo: 'Arte Metálica' })),
      ...(p.talentos.cantor || []).map((t) => ({ ...t, tipo: 'Ancestralidade' })),
    ];
  }
  return [
    ...(p.talentos.heroicos || []).map((t) => ({ ...t, tipo: 'Trilha heroica' })),
    ...(p.talentos.radiantes || []).map((t) => ({ ...t, tipo: 'Ordem Radiante' })),
    ...(p.talentos.cantor || []).map((t) => ({ ...t, tipo: 'Ancestralidade' })),
  ];
}

export const temCatalogo = () => todosOsTalentos().length > 0;

/** Uma janela simples de texto, usada por condições e ações. */
function janela(titulo, corpo) {
  const dlg = document.createElement('dialog');
  dlg.innerHTML = `
    <div class="dialogo__cabeca">
      <h2>${esc(titulo)}</h2>
      <button class="btn btn--fantasma" type="button" data-fechar
        aria-label="Fechar" style="margin-left:auto;width:38px;padding:0">✕</button>
    </div>
    <div class="dialogo__corpo" style="max-height:70vh;overflow:auto">${corpo}</div>`;
  document.body.append(dlg);
  const fechar = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('click', (ev) => { if (ev.target.closest('[data-fechar]')) fechar(); });
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); fechar(); });
  dlg.showModal();
}

/** O que uma condição faz: o resumo da mecânica e, se houver pacote, o livro. */
export function abrirDescricaoDaCondicao(nome) {
  const definicao = condicaoPorNome(nome);
  const doLivro = pacoteAtual() ? buscar(nome, { livro: 'Regras', limite: 1 })[0] : null;
  janela(nome, `
    <p class="talento__texto"><strong>${esc(definicao?.texto || '')}</strong></p>
    ${doLivro
      ? `<p class="campo__dica" style="margin:.75rem 0 .25rem">Guia de Regras, página ${doLivro.pagina}</p>
         <p class="talento__texto">${esc(doLivro.trecho.slice(0, 900))}</p>`
      : `<p class="campo__dica" style="margin-top:.75rem">Digite a senha da mesa na aba Regras
           para ler o texto do livro aqui.</p>`}`);
}

/** O texto de uma ação de Radiante (ou Beber o Frasco, em Mistborn). */
export function abrirDescricaoDaAcao(nome) {
  const acao = ACOES_RADIANTE.find((a) => a.nome === nome);
  if (!acao) return;
  janela(acao.nome, `
    <p class="talento__origem" style="margin-top:0">
      <strong>${esc(acao.custo)}</strong> · Guia de Regras${ehMistborn() ? ' de Mistborn' : ''}, página ${acao.pagina}
    </p>
    <p class="talento__texto">${esc(acao.texto)}</p>`);
}

/** O que o livro diz de um talento, para a ficha mostrar em uma linha. */
export function fichaDoTalento(nome) {
  const alvo = normalizar(nome);
  return todosOsTalentos().find((t) => normalizar(t.nome) === alvo) || null;
}

/**
 * Abre o catálogo. `aoEscolher(nome)` recebe o talento escolhido.
 */
export function abrirCatalogoDeTalentos(ficha, aoEscolher) {
  const talentos = todosOsTalentos();
  if (!talentos.length) {
    recado('Digite a senha da mesa na aba Regras para ver os talentos do livro');
    return;
  }

  // tipo (Trilha heroica, Ordem Radiante…) → grupos (Agente, Corredor dos Ventos…)
  const tipos = new Map();
  for (const t of talentos) {
    const tipo = t.tipo || 'Outros';
    if (!tipos.has(tipo)) tipos.set(tipo, new Map());
    if (t.grupo) tipos.get(tipo).set(t.grupo, (tipos.get(tipo).get(t.grupo) || 0) + 1);
  }
  const porTipo = [...tipos].map(([tipo, gs]) => [tipo, [...gs].sort((a, b) => a[0].localeCompare(b[0], 'pt'))]);
  const contaTipo = (tipo) => talentos.filter((t) => (t.tipo || 'Outros') === tipo).length;
  const estado = { busca: '', tipo: '', grupo: '', soDisponiveis: false, quantos: 60 };
  const jogo = ehMistborn() ? 'Mistborn' : 'Stormlight';

  const dlg = document.createElement('dialog');
  dlg.className = 'catalogo';
  dlg.setAttribute('aria-labelledby', 'catalogo-titulo');
  document.body.append(dlg);

  const filtrar = () => {
    const alvo = normalizar(estado.busca).trim();
    return talentos.filter((t) => {
      if (estado.tipo && (t.tipo || 'Outros') !== estado.tipo) return false;
      if (estado.grupo && t.grupo !== estado.grupo) return false;
      if (alvo && !normalizar(`${t.nome} ${t.descricao} ${t.preRequisitos}`).includes(alvo)) return false;
      if (estado.soDisponiveis && conferirPreRequisitos(t, ficha).situacao !== 'atende') return false;
      return true;
    });
  };

  const cartao = (t) => {
    const { situacao, clausulas } = conferirPreRequisitos(t, ficha);
    const jaTem = ficha.talentos.some((x) => normalizar(x) === normalizar(t.nome));
    const marca = SITUACAO[situacao];
    return `
      <article class="talento" data-situacao="${situacao}">
        <div class="talento__topo">
          <h3>${esc(t.nome)}</h3>
          <span class="etiqueta ${marca.classe}">${marca.rotulo}</span>
        </div>
        <p class="talento__origem">
          ${esc(t.grupo || t.tipo)}${t.especializacao ? ' · ' + esc(t.especializacao) : ''}
          ${t.pagina ? ' · página ' + t.pagina : ''}
          ${t.ativacao ? ' · <strong>' + esc(t.ativacao) + '</strong>' : ''}
        </p>
        <p class="talento__pre">${chipsDeClausulas(clausulas)}</p>
        <p class="talento__texto">${t.descricao ? esc(t.descricao) : `O texto deste talento não saiu certo do livro: leia na página ${t.pagina || 'do livro'}.`}</p>
        <div class="talento__acoes">
          ${jaTem
            ? '<span class="talento__ja">✓ Já está na ficha</span>'
            : `<button class="btn btn--pequeno btn--principal" data-por="${esc(t.nome)}">
                 Pôr na ficha</button>`}
        </div>
      </article>`;
  };

  /* Os filtros: no computador, uma coluna com os grupos de cada tipo;
     no celular, os tipos numa linha que rola e os grupos numa lista. */
  const botaoFiltro = (rotulo, tipo, grupo, conta, classe = '') => {
    const ativo = estado.tipo === tipo && estado.grupo === grupo;
    return `<button type="button" class="catalogo__filtro ${classe}" data-tipo="${esc(tipo)}" data-grupo="${esc(grupo)}"
      aria-pressed="${ativo}"><span>${esc(rotulo)}</span><small>${conta}</small></button>`;
  };
  const colunaDeGrupos = () => `
    ${botaoFiltro('Todos os talentos', '', '', talentos.length, 'catalogo__filtro--topo')}
    ${porTipo.map(([tipo, gs]) => `
      <div class="catalogo__bloco">
        ${botaoFiltro(tipo, tipo, '', contaTipo(tipo), 'catalogo__filtro--tipo')}
        ${gs.length > 1 ? gs.map(([g, n]) => botaoFiltro(g, tipo, g, n)).join('') : ''}
      </div>`).join('')}`;
  const linhaDeTipos = () => `
    <button type="button" class="etiqueta alternavel" data-tipo="" data-grupo="" aria-pressed="${!estado.tipo}">Todos</button>
    ${porTipo.map(([tipo]) => `<button type="button" class="etiqueta alternavel" data-tipo="${esc(tipo)}" data-grupo=""
      aria-pressed="${estado.tipo === tipo}">${esc(tipo)}</button>`).join('')}`;
  const listaDeGrupos = () => {
    const gs = porTipo.find(([tipo]) => tipo === estado.tipo)?.[1] || [];
    if (gs.length < 2) return '';
    return `<select data-grupo-lista aria-label="Qual ${esc(estado.tipo.toLowerCase())}">
      <option value="">Todos de ${esc(estado.tipo)}</option>
      ${gs.map(([g, n]) => `<option value="${esc(g)}" ${estado.grupo === g ? 'selected' : ''}>${esc(g)} (${n})</option>`).join('')}
    </select>`;
  };

  dlg.innerHTML = `
    <div class="catalogo__topo">
      <div class="catalogo__cabeca">
        <div>
          <h2 id="catalogo-titulo">Talentos de ${jogo}</h2>
          <p class="catalogo__sub">Toque em “Pôr na ficha” para levar o talento para ${esc(ficha.nome || 'o personagem')}.</p>
        </div>
        <button class="btn btn--fantasma catalogo__x" type="button" data-fechar aria-label="Fechar">✕</button>
      </div>
      <div class="busca">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
          <circle cx="11" cy="11" r="7"/><path d="M20 20l-4.2-4.2" stroke-linecap="round"/></svg>
        <input type="search" data-busca autocomplete="off"
               placeholder="Nome, efeito ou pré-requisito" aria-label="Buscar talento">
      </div>
      <div class="catalogo__tipos" data-tipos></div>
      <div class="catalogo__grupos-celular" data-grupos-celular></div>
    </div>
    <div class="catalogo__corpo">
      <nav class="catalogo__coluna" aria-label="Filtrar por grupo" data-coluna></nav>
      <div class="catalogo__direita">
        <div class="catalogo__barra">
          <span data-conta aria-live="polite"></span>
          <label class="catalogo__so">
            <input type="checkbox" data-so-disponiveis>
            Só os que posso pegar agora
          </label>
        </div>
        <div class="catalogo__lista" data-lista></div>
      </div>
    </div>`;

  const pintar = (manterRolagem = false) => {
    const lista = filtrar();
    dlg.querySelector('[data-coluna]').innerHTML = colunaDeGrupos();
    dlg.querySelector('[data-tipos]').innerHTML = linhaDeTipos();
    dlg.querySelector('[data-grupos-celular]').innerHTML = listaDeGrupos();
    dlg.querySelector('[data-conta]').textContent =
      `${lista.length} ${lista.length === 1 ? 'talento' : 'talentos'}`;
    const el = dlg.querySelector('[data-lista]');
    const rolagem = el.scrollTop;
    const faltam = lista.length - estado.quantos;
    el.innerHTML = lista.length
      ? lista.slice(0, estado.quantos).map(cartao).join('') + (faltam > 0
        ? `<button type="button" class="btn catalogo__mais" data-mais>Mostrar mais ${Math.min(60, faltam)} (faltam ${faltam})</button>` : '')
      : `<div class="vazio"><strong>Nenhum talento com esses filtros</strong>
           <p>Tente outra palavra ou <button type="button" class="link" data-limpar>mostre todos</button>.</p></div>`;
    el.scrollTop = manterRolagem ? rolagem : 0;
  };

  const fechar = () => { dlg.close(); dlg.remove(); };

  dlg.addEventListener('click', (ev) => {
    if (ev.target === dlg || ev.target.closest('[data-fechar]')) { fechar(); return; }
    if (ev.target.closest('[data-limpar]')) {
      Object.assign(estado, { busca: '', tipo: '', grupo: '', soDisponiveis: false, quantos: 60 });
      dlg.querySelector('[data-busca]').value = '';
      dlg.querySelector('[data-so-disponiveis]').checked = false;
      pintar(); return;
    }
    if (ev.target.closest('[data-mais]')) { estado.quantos += 60; pintar(true); return; }
    const filtro = ev.target.closest('[data-tipo]');
    if (filtro) {
      estado.tipo = filtro.dataset.tipo; estado.grupo = filtro.dataset.grupo; estado.quantos = 60;
      pintar(); return;
    }
    const por = ev.target.closest('[data-por]');
    if (por) {
      aoEscolher(por.dataset.por);
      recado(`${por.dataset.por} foi para a ficha`);
      pintar(true);
    }
  });

  let esperando;
  dlg.addEventListener('input', (ev) => {
    if (ev.target.matches('[data-busca]')) {
      estado.busca = ev.target.value;
      clearTimeout(esperando);
      esperando = setTimeout(() => { estado.quantos = 60; pintar(); }, 160);   // a busca não é redesenhada: o que foi digitado fica
    }
    if (ev.target.matches('[data-so-disponiveis]')) { estado.soDisponiveis = ev.target.checked; estado.quantos = 60; pintar(); }
  });
  dlg.addEventListener('change', (ev) => {
    if (ev.target.matches('[data-grupo-lista]')) { estado.grupo = ev.target.value; estado.quantos = 60; pintar(); }
  });
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); fechar(); });

  pintar();
  dlg.showModal();
  if (!matchMedia('(max-width: 640px)').matches) dlg.querySelector('[data-busca]')?.focus();
}

/** Mostra o que o livro diz sobre uma perícia. */
export function abrirDescricaoDaPericia(nome) {
  const p = pacoteAtual();
  const achada = p?.pericias?.find((x) => normalizar(x.nome) === normalizar(nome));

  const dlg = document.createElement('dialog');
  dlg.innerHTML = `
    <div class="dialogo__cabeca">
      <h2>${esc(nome)}</h2>
      <button class="btn btn--fantasma" type="button" data-fechar
        aria-label="Fechar" style="margin-left:auto;width:38px;padding:0">✕</button>
    </div>
    <div class="dialogo__corpo">
      ${achada?.descricao
        ? `<p class="talento__texto" style="max-height:60vh;overflow:auto">${esc(achada.descricao)}</p>`
        : `<p class="campo__dica">${p
            ? 'O pacote não trouxe a descrição desta perícia.'
            : 'Digite a senha da mesa na aba Regras para ler a descrição do livro aqui.'}</p>`}
    </div>`;
  document.body.append(dlg);
  const fechar = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('click', (ev) => { if (ev.target.closest('[data-fechar]')) fechar(); });
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); fechar(); });
  dlg.showModal();
}
