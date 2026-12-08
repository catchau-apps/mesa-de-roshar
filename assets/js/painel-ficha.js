/* =========================================================================
   painel-ficha.js — a ficha, no layout da ficha oficial

   A ordem e o agrupamento seguem a ficha impressa da edição brasileira:
   cabeçalho, faixa dos três reinos com as defesas em escudo, os recursos,
   as dezoito perícias em três colunas com a linha em branco no fim de cada
   uma, os derivados, e as caixas grandes. O verso vem em seguida.
   ========================================================================= */

import {
  ATRIBUTOS, PERICIAS, FLUXOS, CONDICOES,
  vidaMaxima, focoMaximo, defesaFisica, defesaCognitiva, defesaEspiritual,
  modificador, movimento, dadoRecuperacao, sentidos, levantamento, patamar,
  ORDENS_RADIANTES, fluxosDaOrdem, IDEAIS,
  efeitosAtivos, atributoEfetivo, movimentoEfetivo,
  ACOES_RADIANTE, condicaoPorNome,
  TRILHAS_METAL, metaisDaEra, investiduraMaximaDe, cargasMaximas, trilhaNaEra,
} from './sistema.js';
import { fichaAtual, salvar, descansoLongo } from './estado.js';
import { rolarExpressao, sinal } from './dados.js';
import { esc, recado, tremer, ligarAcoes, ligarEntradas, redesenharPreservandoFoco } from './ui.js';
import { cartaoProgressao, subirDeNivel, pendenciasProgressao } from './assistente.js';
import { baixarFolhaPDF } from './folha.js';
import { abrirCatalogoDeTalentos, abrirDescricaoDaPericia,
         abrirDescricaoDoTalento, fichaDoTalento,
         abrirDescricaoDaCondicao, abrirDescricaoDaAcao } from './catalogo.js';

let raiz;
let aoRolarPericia = () => {};
let aoAtacar = () => {};

export function iniciarFicha(elemento, { rolarPericia, atacar }) {
  raiz = elemento;
  aoRolarPericia = rolarPericia;
  aoAtacar = atacar;
  ligar();
}

/* Cada reino ocupa uma coluna da faixa: dois atributos com a defesa no meio. */
const REINOS_FICHA = [
  { id: 'fisico',     nome: 'Físico',     esquerda: 'for', direita: 'vel', defesa: defesaFisica },
  { id: 'cognitivo',  nome: 'Cognitivo',  esquerda: 'int', direita: 'von', defesa: defesaCognitiva },
  { id: 'espiritual', nome: 'Espiritual', esquerda: 'con', direita: 'pre', defesa: defesaEspiritual },
];

const moldura = (conteudo, classe = '') =>
  `<div class="moldura ${classe}"><div>${conteudo}</div></div>`;

const campo = (rotulo, nome, valor, extras = '') => moldura(`
  <span class="rotulo">${rotulo}</span>
  <input data-campo="${nome}" value="${esc(valor)}" aria-label="${rotulo}" ${extras}>`);

/* Campo numérico da ficha. Não usamos <input type="number">: ele não deixa
   posicionar o cursor por código e ainda traz setinhas que atrapalham no
   celular. Texto com teclado numérico resolve, e os passos de − e + cobrem
   o caso comum, que é mexer de um em um. */
function passoNumero(rotulo, nome, valor, minimo = null) {
  return `
    <div class="ajuste">
      <span class="campo__rotulo">${rotulo}</span>
      <div class="ajuste__controles">
        <button type="button" data-acao="ajuste" data-alvo="${nome}" data-delta="-1"
          aria-label="Diminuir ${rotulo}" ${minimo !== null && valor <= minimo ? 'disabled' : ''}>−</button>
        <input data-campo="${nome}" value="${valor}" aria-label="${rotulo}"
          inputmode="numeric" autocomplete="off" spellcheck="false">
        <button type="button" data-acao="ajuste" data-alvo="${nome}" data-delta="1"
          aria-label="Aumentar ${rotulo}">+</button>
      </div>
    </div>`;
}

/* Ficha sem nada escolhido ainda: vale oferecer o construtor. */
const fichaEmBranco = (f) => !f.trilhas && !f.talentos.length
  && Object.values(f.atributos).every((v) => !v);

/* ---------------------------------------------------------------- desenho */
/* As partes da ficha, na ordem da folha. A barra fixa leva até cada uma. */
const SECOES = [
  ['quem', 'Quem é'], ['atributos', 'Atributos'], ['pericias', 'Perícias'],
  ['condicoes', 'Condições'], ['poderes', 'Poderes'], ['talentos', 'Armas e talentos'],
  ['evolucao', 'Evolução'], ['verso', 'Verso'],
];

/** Vida, foco e investidura sempre à vista, com − e +. */
function pilulasDeRecurso(f) {
  const temInvestidura = f.jogo === 'mistborn' ? investiduraMaximaDe(f) > 0 : f.radiante;
  const pilula = (chave, nome, curto, atual, maximo, cor) => `
    <div class="pilula" style="--c:var(${cor})">
      <span class="pilula__valor"><span class="pilula__nome"><span class="so-pc">${nome}</span><span class="so-cel">${curto}</span></span>
        <b class="num">${atual}<small data-saida-max="${chave}">/${maximo}</small></b></span>
      <button type="button" data-acao="vital" data-vital="${chave}" data-delta="-1" aria-label="Diminuir ${nome.toLowerCase()}">−</button>
      <button type="button" data-acao="vital" data-vital="${chave}" data-delta="1" aria-label="Aumentar ${nome.toLowerCase()}">+</button>
    </div>`;
  return `
    <div class="pilulas">
      ${pilula('vida', 'Vida', 'Vida', f.vida, vidaMaxima(f), '--granada')}
      ${pilula('foco', 'Foco', 'Foco', f.foco, focoMaximo(f), '--luz')}
      ${temInvestidura ? pilula('investidura', 'Investidura', 'Invest.', f.investidura || 0, investiduraMaximaDe(f), '--ambar') : ''}
    </div>`;
}

const secao = (id, conteudo) => conteudo.trim()
  ? `<div class="secao-ficha" id="sec-${id}" data-secao="${id}">${conteudo}</div>` : '';

/* ---------------------------------------------------------------- desenho */
export function desenharFicha() {
  const f = fichaAtual();
  if (!f) return;
  const jogo = f.jogo === 'mistborn' ? 'Mistborn' : 'Stormlight';
  const poderes = f.jogo === 'mistborn' ? artesMetalicas(f) : acoesDeRadiante(f);
  const falta = pendenciasProgressao(f);
  const partes = SECOES.filter(([id]) => id !== 'poderes' || poderes.trim());

  redesenharPreservandoFoco(raiz, `
    <div class="painel__cabeca ficha-topo">
      <div>
        <h2><span data-saida="nome">${esc(f.nome || 'Personagem sem nome')}</span> <span class="selo-jogo">${jogo}</span></h2>
        <p data-saida="cabecalho">Nível ${f.nivel} · patamar ${patamar(f)}${f.trilhas ? ' · ' + esc(f.trilhas) : ''}${f.ancestralidade ? ' · ' + esc(f.ancestralidade) : ''}</p>
      </div>
      <div class="painel__acoes">
        <button class="btn btn--pequeno" data-acao="recuperar">Recuperar (${dadoRecuperacao(f.atributos.von || 0)})</button>
        <button class="btn btn--pequeno" data-acao="descanso">Descanso longo</button>
        <button class="btn btn--pequeno btn--fantasma" data-acao="baixar-pdf-ficha">Baixar PDF</button>
      </div>
    </div>

    <div class="ficha-fixa">
      <div class="ficha-fixa__linha">
        <strong class="ficha-fixa__nome" data-saida="nome-curto">${esc(f.nome || 'Personagem')}</strong>
        ${pilulasDeRecurso(f)}
      </div>
      <nav class="ficha-fixa__secoes" aria-label="Partes da ficha">
        ${partes.map(([id, nome]) => `<button type="button" data-acao="ir-secao" data-alvo="${id}">${nome}${
          id === 'evolucao' && falta.length ? '<span class="ponto-aviso" title="tem o que distribuir"></span>' : ''}</button>`).join('')}
      </nav>
    </div>

    ${fichaEmBranco(f) ? `
      <section class="convite-criacao">
        <div>
          <h3>Primeira vez?</h3>
          <p>O construtor leva você pelos 8 passos do livro, explica cada escolha e calcula tudo sozinho. No fim, sai a ficha pronta e o PDF.</p>
        </div>
        <button class="btn btn--principal" data-acao="construtor">Criar personagem passo a passo</button>
      </section>` : ''}

    <div class="folha">
      ${secao('quem', cabecalho(f))}
      ${secao('atributos', faixaAtributos(f) + recursos(f))}
      ${secao('pericias', pericias(f) + derivados(f))}
      ${secao('condicoes', condicoesEEspecialidades(f))}
      ${secao('poderes', poderes)}
      ${secao('talentos', armasETalentos(f))}
      ${secao('evolucao', (falta.length ? `<p class="aviso-evolucao">Falta escolher: ${falta.join(', ')}.</p>` : '') + cartaoProgressao(f))}
      <div class="secao-ficha" id="sec-verso" data-secao="verso">
        <p class="folha__verso">verso</p>
        ${verso(f)}
      </div>
    </div>`);
  vigiarSecoes();
}

/* Acende na barra a parte que está na tela. */
let vigia;
function vigiarSecoes() {
  vigia?.disconnect();
  const botoes = [...raiz.querySelectorAll('[data-acao="ir-secao"]')];
  vigia = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      botoes.forEach((b) => b.setAttribute('aria-current', String(b.dataset.alvo === e.target.dataset.secao)));
      const ativo = raiz.querySelector('[data-acao="ir-secao"][aria-current="true"]');
      if (ativo) ativo.parentElement.scrollTo({ left: ativo.offsetLeft - 24, behavior: 'smooth' });
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  raiz.querySelectorAll('[data-secao]').forEach((el) => vigia.observe(el));
}

function cabecalho(f) {
  return `
    <div class="folha__topo">
      <div class="folha__pilha">
        ${moldura(`
          <div class="folha__marca">
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <path d="M16 2 27 9v14L16 30 5 23V9z" stroke-linejoin="round"/>
              <path d="M16 9v14M16 16l7-4M16 16l-7-4" stroke-linecap="round"/>
            </svg>
            <span><b>COSMERE</b><span>${f.jogo === 'mistborn' ? 'Mistborn' : 'o jogo de rpg'}</span></span>
          </div>`)}
        ${campo('Nome do jogador', 'jogador', f.jogador)}
      </div>

      <div class="folha__identidade">
        ${campo('Nome do personagem', 'nome', f.nome)}
        ${campo('Nível', 'nivel', f.nivel, 'inputmode="numeric" autocomplete="off"')}
        ${campo('Trilhas', 'trilhas', f.trilhas)}
        ${campo('Ancestralidade', 'ancestralidade', f.ancestralidade)}
      </div>
    </div>`;
}

function faixaAtributos(f) {
  const efeitos = efeitosAtivos(f);
  const atributo = (chave) => {
    const a = ATRIBUTOS.find((x) => x.id === chave);
    const v = f.atributos[chave] || 0;
    const bonus = efeitos.bonusAtributo[chave];
    return moldura(`
      <div class="atr-caixa ${bonus ? 'atr-caixa--aprimorado' : ''}">
        <span class="rotulo">${a.nome}</span>
        <strong class="atr-caixa__valor num">${v + bonus}${bonus ? `<small>+${bonus}</small>` : ''}</strong>
        <div class="atr-caixa__passos">
          <button type="button" data-acao="atributo" data-atributo="${chave}" data-delta="-1"
            aria-label="Diminuir ${a.nome}" ${v <= 0 ? 'disabled' : ''}>−</button>
          <button type="button" data-acao="atributo" data-atributo="${chave}" data-delta="1"
            aria-label="Aumentar ${a.nome}" ${v >= 10 ? 'disabled' : ''}>+</button>
        </div>
      </div>`);
  };

  return `
    <div class="faixa-atributos">
      ${REINOS_FICHA.map((r) => `
        <div class="reino" data-reino="${r.id}">
          <h3 class="reino__nome">${r.nome}</h3>
          <div class="reino__linha">
            ${atributo(r.esquerda)}
            <div class="escudo"><div>
              <span class="rotulo">Defesa</span>
              <strong class="escudo__valor num">${r.defesa(f)}</strong>
            </div></div>
            ${atributo(r.direita)}
          </div>
        </div>`).join('')}
    </div>`;
}

function recursos(f) {
  const par = (classe, chave, rotuloMax, maximo) => `
    <div class="recurso-folha recurso-folha--${classe}">
      ${moldura(`
        <div class="recurso-folha__par">
          <div class="recurso-folha__lado">
            <span class="rotulo">${rotuloMax}</span>
            <strong class="recurso-folha__valor num" data-saida="${chave}Maximo">${maximo}</strong>
          </div>
          <div class="recurso-folha__lado">
            <span class="rotulo rotulo--fraco">Atual</span>
            <strong class="recurso-folha__valor num">${f[chave]}</strong>
            <div class="recurso-folha__passos">
              <button type="button" data-acao="vital" data-vital="${chave}" data-delta="-1"
                aria-label="Diminuir ${rotuloMax}">−</button>
              <button type="button" data-acao="vital" data-vital="${chave}" data-delta="1"
                aria-label="Aumentar ${rotuloMax}">+</button>
            </div>
          </div>
        </div>`)}
    </div>`;

  return `
    <div class="recursos-folha">
      <div class="recurso-folha recurso-folha--vida">
        ${moldura(`
          <div class="recurso-folha__par">
            <div class="recurso-folha__lado">
              <span class="rotulo">Vida<br><span class="rotulo--fraco">máxima</span></span>
              <strong class="recurso-folha__valor num" data-saida="vidaMaximo">${vidaMaxima(f)}</strong>
            </div>
            <div class="recurso-folha__lado">
              <span class="rotulo rotulo--fraco">Atual</span>
              <strong class="recurso-folha__valor num">${f.vida}</strong>
              <div class="recurso-folha__passos">
                <button type="button" data-acao="vital" data-vital="vida" data-delta="-1" aria-label="Diminuir vida">−</button>
                <button type="button" data-acao="vital" data-vital="vida" data-delta="1" aria-label="Aumentar vida">+</button>
              </div>
            </div>
          </div>`)}
        <div class="escudo escudo--deflexao"><div>
          <span class="rotulo">Deflexão</span>
          <strong class="escudo__valor num" data-saida="deflexao">${f.deflexao || 0}</strong>
        </div></div>
      </div>

      ${par('foco', 'foco', 'Foco máximo', focoMaximo(f))}

      ${(f.jogo === 'mistborn' ? investiduraMaximaDe(f) > 0 : f.radiante)
        ? par('investidura', 'investidura', 'Investidura máx.', investiduraMaximaDe(f))
        : `<div class="recurso-folha recurso-folha--investidura">
             ${moldura(`<div class="recurso-folha--desligado">Investidura<br>${f.jogo === 'mistborn'
               ? 'só para quem usa Alomancia' : 'só para Radiantes'}</div>`)}
           </div>`}
    </div>`;
}

function pericias(f) {
  const coluna = (reino) => {
    const daCasa = PERICIAS.filter((p) => p.reino === reino);
    // só os dois fluxos da ordem do personagem, nunca os dez
    const fluxos = f.radiante
      ? fluxosDaOrdem(f.ordem).filter((p) => atributoDoReino(p.atributo) === reino)
      : [];
    const proprias = f.periciasProprias
      .map((p, i) => ({ ...p, indice: i }))
      .filter((p) => atributoDoReino(p.atributo) === reino);

    return `<div>
      ${daCasa.map((p) => linhaPericia(f, p)).join('')}
      ${fluxos.map((p) => linhaPericia(f, p)).join('')}
      ${proprias.map((p) => linhaPropria(f, p)).join('')}
      <button type="button" class="botao-propria" data-acao="nova-propria" data-reino="${reino}">
        + perícia própria
      </button>
    </div>`;
  };

  return `
    <div class="pericias-folha">
      ${coluna('fisico')}
      ${coluna('cognitivo')}
      ${coluna('espiritual')}
    </div>`;
}

/* Cada perícia de fluxo herda o reino do atributo que ela usa, para cair na
   mesma coluna da ficha em que o jogador já procura por ele. */
function atributoDoReino(idAtributo) {
  return ATRIBUTOS.find((a) => a.id === idAtributo)?.reino || 'fisico';
}

function circulos(nome, tipo, valor) {
  return Array.from({ length: 5 }, (_, i) => `
    <button type="button" data-acao="graduacao" data-pericia="${esc(nome)}" data-tipo="${tipo}"
      data-nivel="${i + 1}" aria-pressed="${i < valor}"
      aria-label="${esc(nome)} com ${i + 1} graduaç${i ? 'ões' : 'ão'}"></button>`).join('');
}

function linhaPericia(f, p) {
  const tipo = p.reino === 'fluxo' ? 'fluxos' : 'pericias';
  const grad = tipo === 'fluxos' ? (f.fluxos[p.nome] || 0) : (f.pericias[p.nome] || 0);
  const sigla = ATRIBUTOS.find((a) => a.id === p.atributo).sigla;
  return `
    <div class="linha-pericia">
      <button type="button" class="linha-pericia__mod" data-acao="rolar-pericia" data-pericia="${esc(p.nome)}"
        aria-label="Rolar ${esc(p.nome)}"><span class="num">${sinal(modificador(f, p))}</span></button>
      <button type="button" class="linha-pericia__nome linha-pericia__nome--link"
        data-acao="ver-pericia" data-pericia="${esc(p.nome)}"
        title="Ver a descrição do livro">${esc(p.nome)} <small>(${sigla})</small></button>
      <span class="linha-pericia__circulos">${circulos(p.nome, tipo, grad)}</span>
    </div>`;
}

function linhaPropria(f, p) {
  const grad = f.pericias[p.nome] || 0;
  const modificadorPropria = (f.atributos[p.atributo] || 0) + grad;
  return `
    <div class="linha-pericia linha-pericia--propria">
      <button type="button" class="linha-pericia__mod" data-acao="rolar-propria" data-indice="${p.indice}"
        aria-label="Rolar ${esc(p.nome || 'perícia própria')}"><span class="num">${sinal(modificadorPropria)}</span></button>
      <span class="linha-pericia__nome">
        <input data-propria="${p.indice}" data-prop="nome" value="${esc(p.nome)}"
          placeholder="perícia" aria-label="Nome da perícia própria">
        <select data-propria="${p.indice}" data-prop="atributo" aria-label="Atributo da perícia própria">
          ${ATRIBUTOS.map((a) => `<option value="${a.id}" ${a.id === p.atributo ? 'selected' : ''}>${a.sigla}</option>`).join('')}
        </select>
        <button type="button" class="objetivo-folha__tirar" data-acao="tirar-propria" data-indice="${p.indice}"
          aria-label="Remover perícia própria">×</button>
      </span>
      <span class="linha-pericia__circulos">${circulos(p.nome, 'pericias', grad)}</span>
    </div>`;
}

function derivados(f) {
  const caixa = (rotulo, valor) => moldura(`
    <div class="derivado-folha">
      <span class="rotulo">${rotulo}</span>
      <strong class="derivado-folha__valor">${valor}</strong>
    </div>`);

  return `
    <div class="derivados-folha">
      ${caixa('Levantamento', levantamento(f.atributos.for || 0))}
      ${(() => { const m = movimentoEfetivo(f);
          return caixa('Movimento', m.texto + (m.motivo ? `<small class="derivado-folha__nota">${m.motivo}</small>` : '')); })()}
      ${caixa('Dado de recuperação', dadoRecuperacao(f.atributos.von || 0))}
      ${caixa('Distância dos sentidos', sentidos(f.atributos.con || 0))}
    </div>`;
}

function condicoesEEspecialidades(f) {
  const efeitos = efeitosAtivos(f);
  const marcada = (nome) => (f.condicoes || []).find((c) => c.nome === nome);

  const chip = (definicao) => {
    const ativa = marcada(definicao.nome);
    const valor = ativa && definicao.valor
      ? (definicao.valor === 'atributo'
          ? ` +${ativa.valor || 1} ${(ATRIBUTOS.find((a) => a.id === ativa.atributo) || {}).sigla || '?'}`
          : ` ${definicao.valor === 'penalidade' ? '−' : ''}${ativa.valor || 1}`)
      : '';
    return `
      <span class="condicao ${ativa ? 'condicao--ativa' : ''}">
        <button type="button" class="condicao__marcar" data-acao="condicao" data-condicao="${esc(definicao.nome)}"
          aria-pressed="${!!ativa}" title="${ativa ? 'Tirar' : 'Marcar'} ${esc(definicao.nome)}"
          >${esc(definicao.nome)}${esc(valor)}</button>
        ${ativa && definicao.valor && definicao.valor !== 'dano' ? `
          <span class="condicao__passos">
            <button type="button" data-acao="valor-condicao" data-condicao="${esc(definicao.nome)}"
              data-delta="-1" aria-label="Diminuir ${esc(definicao.nome)}">−</button>
            <button type="button" data-acao="valor-condicao" data-condicao="${esc(definicao.nome)}"
              data-delta="1" aria-label="Aumentar ${esc(definicao.nome)}">+</button>
          </span>` : ''}
        <button type="button" class="condicao__ver" data-acao="ver-condicao" data-condicao="${esc(definicao.nome)}"
          aria-label="O que ${esc(definicao.nome)} faz">?</button>
      </span>`;
  };

  const avisos = [];
  if (efeitos.penalidadeTestes) avisos.push(`−${efeitos.penalidadeTestes} em todos os testes`);
  if (efeitos.movimento === 'zero') avisos.push('movimento zerado');
  else if (efeitos.movimento === 'metade') avisos.push('movimento pela metade');
  const bonus = ATRIBUTOS.filter((a) => efeitos.bonusAtributo[a.id])
    .map((a) => `+${efeitos.bonusAtributo[a.id]} ${a.sigla}`);
  if (bonus.length) avisos.push(bonus.join(', '));
  if (efeitos.vantagemGeral) avisos.push('vantagem em todos os testes');
  if (efeitos.desvantagemGeral) avisos.push('desvantagem, exceto para escapar');
  if (efeitos.semReacoes) avisos.push('sem reações');
  if (efeitos.acoesAMenos) avisos.push(`${efeitos.acoesAMenos} ação(ões) a menos`);
  if (efeitos.custoFocoMenor) avisos.push('habilidades custam 1 de foco a menos');

  return `
    <div class="caixas-folha caixas-folha--12">
      ${moldura(`
        <span class="rotulo">Condições e lesões</span>
        <div class="condicoes-folha">
          ${CONDICOES.map(chip).join('')}
        </div>
        ${avisos.length ? `
          <p class="efeitos-ativos">
            <strong>Em vigor agora:</strong> ${esc(avisos.join(' · '))}
          </p>` : ''}
        <textarea data-campo="lesoes" rows="2" placeholder="Lesões e durações"
          aria-label="Lesões">${esc(f.lesoes || '')}</textarea>`)}

      ${moldura(`
        <span class="rotulo">Especialidades</span>
        ${listaEtiquetas('especialidades', f.especialidades, f.jogo === 'mistborn' ? 'Ex.: Espada longa, Skaa' : 'Ex.: Espada longa, Alethiana')}`)}
    </div>`;
}

/* As três ações que a Investidura paga. Cada uma mexe na ficha de verdade:
   encher a Investidura, aplicar as condições de Aprimorado, rolar a cura. */
function acoesDeRadiante(f) {
  if (!f.radiante) return '';
  const investidura = f.investidura || 0;
  return `
    ${moldura(`
      <span class="rotulo">Ações de Radiante</span>
      <div class="acoes-radiante">
        ${ACOES_RADIANTE.map((a) => {
          const semInvestidura = a.aplica !== 'encherInvestidura' && investidura < 1;
          return `
            <div class="acao-radiante">
              <button type="button" class="acao-radiante__ver" data-acao="ver-acao" data-nome="${esc(a.nome)}"
                title="O que essa ação faz">
                <span class="acao-radiante__nome">${esc(a.nome)}</span>
                <span class="selo selo--custo">${esc(a.custo)}</span>
              </button>
              <button type="button" class="btn btn--pequeno ${semInvestidura ? '' : 'btn--principal'}"
                data-acao="usar-acao" data-nome="${esc(a.nome)}" ${semInvestidura ? 'disabled' : ''}
                title="${semInvestidura ? 'Sem Investidura' : 'Usar agora'}">Usar</button>
            </div>`;
        }).join('')}
      </div>
      <p class="campo__dica" style="padding:0 .55rem .5rem">
        Usar uma ação gasta a Investidura e ajusta a ficha sozinha.
      </p>`)}`;
}

/* Mistborn: o que o Nascido do Metal tem de próprio. Beber o Frasco enche a
   Investidura; cada poder começa nascente e fica completo quando o objetivo
   de treino é cumprido, o que libera a árvore daquele metal; as mentes de
   metal guardam cargas até 2 + graduações em Feruquemia. */
function artesMetalicas(f) {
  const trilha = TRILHAS_METAL.find((t) => t.nome === f.ordem);
  if (!f.radiante && !f.poderes.length && !f.mentes.length) return '';
  const investidura = f.investidura || 0;
  const temInvestidura = investiduraMaximaDe(f) > 0;
  const artes = !trilha || trilha.arte === 'ambas' ? ['Alomancia', 'Feruquemia'] : [trilha.arte];
  const metais = metaisDaEra(f.era);
  const usaMentes = artes.includes('Feruquemia') || f.mentes.length;
  const teto = cargasMaximas(f);

  return moldura(`
    <span class="rotulo">Artes Metálicas${trilha ? ' · ' + esc(trilha.nome) : ''}</span>
    <div class="acoes-radiante">
      ${temInvestidura ? ACOES_RADIANTE.map((a) => `
        <div class="acao-radiante">
          <button type="button" class="acao-radiante__ver" data-acao="ver-acao" data-nome="${esc(a.nome)}"
            title="O que essa ação faz">
            <span class="acao-radiante__nome">${esc(a.nome)}</span>
            <span class="selo selo--custo">${esc(a.custo)}</span>
          </button>
          <button type="button" class="btn btn--pequeno btn--principal"
            data-acao="usar-acao" data-nome="${esc(a.nome)}">Usar</button>
        </div>`).join('') : ''}

      ${f.poderes.map((x, i) => `
        <div class="acao-radiante">
          <span class="acao-radiante__ver" style="cursor:default">
            <span class="acao-radiante__nome">${esc(x.arte)} de ${esc(x.metal)}</span>
            <span class="campo__dica" style="margin:0">${x.completo
              ? 'Completo: a árvore de talentos deste metal está aberta.'
              : 'Nascente: só a versão inicial, até cumprir o objetivo de treino.'}</span>
          </span>
          <button type="button" class="btn btn--pequeno" data-acao="poder-completo" data-indice="${i}"
            aria-pressed="${!!x.completo}">${x.completo ? 'Voltar a nascente' : 'Marcar completo'}</button>
          <button type="button" class="btn btn--pequeno btn--fantasma" data-acao="poder-tirar" data-indice="${i}"
            aria-label="Remover ${esc(x.arte)} de ${esc(x.metal)}">×</button>
        </div>`).join('')}
    </div>
    <div class="entrada-folha">
      <select data-novo-poder="arte" aria-label="Arte do novo poder">
        ${artes.map((a) => `<option>${a}</option>`).join('')}
      </select>
      <select data-novo-poder="metal" aria-label="Metal do novo poder">
        ${metais.map((m) => `<option value="${esc(m.metal)}">${esc(m.metal)}${m.brumoso ? ' (' + esc(m.brumoso) + ')' : ''}</option>`).join('')}
      </select>
      <button type="button" data-acao="poder-add">Pôr poder</button>
    </div>
    ${trilha?.poderes === 'todos' ? `
      <div class="entrada-folha" style="padding-top:0">
        <button type="button" data-acao="poderes-todos" style="width:100%">
          Pôr todos os poderes de ${esc(trilha.arte)} da era ${f.era || 1}
        </button>
      </div>` : ''}

    ${usaMentes ? `
      <span class="rotulo">Mentes de metal <span class="rotulo--fraco">· até ${teto} cargas cada</span></span>
      <div class="acoes-radiante">
        ${f.mentes.length ? f.mentes.map((m, i) => `
          <div class="acao-radiante">
            <span class="acao-radiante__ver" style="cursor:default">
              <span class="acao-radiante__nome">Mente de ${esc(m.metal)}</span>
              <span class="campo__dica" style="margin:0">${m.cargas || 0} de ${teto} cargas</span>
            </span>
            <span class="recurso-folha__passos">
              <button type="button" data-acao="mente-carga" data-indice="${i}" data-delta="-1"
                aria-label="Gastar uma carga da mente de ${esc(m.metal)}" ${(m.cargas || 0) <= 0 ? 'disabled' : ''}>−</button>
              <button type="button" data-acao="mente-carga" data-indice="${i}" data-delta="1"
                aria-label="Guardar uma carga na mente de ${esc(m.metal)}" ${(m.cargas || 0) >= teto ? 'disabled' : ''}>+</button>
            </span>
            <button type="button" class="btn btn--pequeno btn--fantasma" data-acao="mente-tirar" data-indice="${i}"
              aria-label="Remover a mente de ${esc(m.metal)}">×</button>
          </div>`).join('')
        : '<p class="campo__dica" style="margin:0">Nenhuma mente de metal ainda. Ela chega ao cumprir o objetivo "Construir Sua Mente de Metal".</p>'}
      </div>
      <div class="entrada-folha">
        <select data-nova-mente aria-label="Metal da nova mente de metal">
          ${metais.map((m) => `<option>${esc(m.metal)}</option>`).join('')}
        </select>
        <button type="button" data-acao="mente-add">+ Mente de metal</button>
      </div>` : ''}
    ${temInvestidura ? `<p class="campo__dica" style="padding:0 .55rem .5rem">
      Investidura atual: ${investidura}. Beber o Frasco enche até o máximo.</p>` : ''}`);
}

function listaEtiquetas(lista, itens, marcador, acaoAoTocar = '') {
  const conteudo = (t) => acaoAoTocar
    ? `<button type="button" class="etiqueta__abrir" data-acao="${acaoAoTocar}" data-item="${esc(t)}"
         title="Ver o que o livro diz">${esc(t)}</button>`
    : esc(t);
  return `
    <div class="etiquetas-folha">
      ${itens.length
        ? itens.map((t, i) => `<span class="etiqueta">${conteudo(t)}
            <button type="button" data-acao="tirar-item" data-lista="${lista}" data-indice="${i}"
              aria-label="Remover ${esc(t)}">×</button></span>`).join('')
        : '<span class="campo__dica" style="margin:0">Nada aqui ainda.</span>'}
    </div>
    <div class="entrada-folha">
      <input data-novo="${lista}" placeholder="${esc(marcador)}" aria-label="${esc(marcador)}">
      <button type="button" data-acao="por-item" data-lista="${lista}">Pôr</button>
    </div>`;
}

/* Cada talento da ficha mostra o essencial da mesa: como ativa, quanto custa
   e o que faz. O texto completo fica a um toque. */
function listaTalentos(f) {
  if (!f.talentos.length) {
    return '<p class="campo__dica" style="padding:.3rem .55rem">Nenhum talento ainda.</p>';
  }
  return `<div class="talentos-ficha">
    ${f.talentos.map((nome, i) => {
      const doLivro = fichaDoTalento(nome);
      return `
        <article class="talento-ficha">
          <button type="button" class="talento-ficha__abrir" data-acao="ver-talento" data-item="${esc(nome)}"
            title="Ver o texto completo">
            <span class="talento-ficha__nome">${esc(nome)}</span>
            <span class="talento-ficha__marcas">
              ${doLivro?.ativacao ? `<span class="selo selo--ativacao">${esc(doLivro.ativacao)}</span>` : ''}
              ${doLivro?.custo ? `<span class="selo selo--custo">${esc(doLivro.custo)}</span>` : ''}
            </span>
            ${doLivro?.resumo
              ? `<span class="talento-ficha__efeito">${esc(doLivro.resumo)}</span>`
              : '<span class="talento-ficha__efeito talento-ficha__efeito--vazio">sem texto no pacote</span>'}
          </button>
          <button type="button" class="talento-ficha__tirar" data-acao="tirar-item"
            data-lista="talentos" data-indice="${i}" aria-label="Remover ${esc(nome)}">×</button>
        </article>`;
    }).join('')}
  </div>`;
}

function armasETalentos(f) {
  return `
    <div class="caixas-folha caixas-folha--12">
      ${moldura(`
        <span class="rotulo">Armas</span>
        ${f.armas.length ? `
          <div class="arma-folha__cabecalho">
            <span>Arma</span><span>Perícia</span><span>Dano</span><span></span>
          </div>` : ''}
        ${f.armas.map((a, i) => `
          <div class="arma-folha">
            <input data-arma="${i}" data-prop="nome" value="${esc(a.nome)}" aria-label="Nome da arma">
            <select data-arma="${i}" data-prop="pericia" aria-label="Perícia da arma">
              ${PERICIAS.map((p) => `<option ${p.nome === a.pericia ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
            </select>
            <input data-arma="${i}" data-prop="dano" value="${esc(a.dano)}" placeholder="1d8" aria-label="Dano">
            <span class="arma-folha__acoes">
              <button type="button" data-acao="atacar" data-arma="${i}">Atacar</button>
              <button type="button" data-acao="tirar-arma" data-arma="${i}" aria-label="Excluir arma">×</button>
            </span>
          </div>`).join('')}
        <div class="entrada-folha">
          <button type="button" data-acao="nova-arma">+ Pôr arma</button>
        </div>`, 'caixa-armas')}

      ${moldura(`
        <span class="rotulo">Talentos</span>
        ${listaTalentos(f)}
        <div class="entrada-folha">
          <input data-novo="talentos" placeholder="Nome do talento" aria-label="Nome do talento">
          <button type="button" data-acao="por-item" data-lista="talentos">Pôr</button>
        </div>
        <div class="entrada-folha" style="padding-top:0">
          <button type="button" data-acao="ver-talentos" style="width:100%">
            Escolher no livro…
          </button>
        </div>`)}
    </div>`;
}

/* Mistborn: a era muda os metais e as armas de fogo; a trilha de Nascido do
   Metal diz as perícias Investidas. Pegar o talento-chave já marca a trilha. */
function ajustesMistborn(f) {
  const trilha = TRILHAS_METAL.find((t) => t.nome === f.ordem);
  return `
    <label class="campo">
      <span class="campo__rotulo">Era</span>
      <select data-campo="era" style="border:1px solid var(--borda);padding:.3rem">
        <option value="1" ${String(f.era) !== '2' ? 'selected' : ''}>Era 1: o Império Final</option>
        <option value="2" ${String(f.era) === '2' ? 'selected' : ''}>Era 2: armas de fogo e ferrovias</option>
      </select>
    </label>
    <label class="campo" style="margin-top:.5rem">
      <span class="campo__rotulo">Trilha de Nascido do Metal</span>
      <select data-campo="ordem" style="border:1px solid var(--borda);padding:.3rem">
        <option value="">Nenhuma (sem poderes)</option>
        ${TRILHAS_METAL.map((t) => `
          <option value="${esc(t.nome)}" ${t.nome === f.ordem ? 'selected' : ''}>${esc(t.nome)}${trilhaNaEra(t, f.era) ? '' : ` (só na era ${t.era})`}</option>`).join('')}
      </select>
    </label>
    <p class="campo__dica">${trilha
      ? `${esc(trilha.tema)} Talento-chave: <strong>${esc(trilha.talentoChave)}</strong>.
         Perícias de Arte Metálica: <strong>${ORDENS_RADIANTES[trilha.nome].join('</strong> e <strong>')}</strong>.`
      : 'Escolha a trilha (ou pegue o talento-chave dela) para a Alomancia ou a Feruquemia aparecer.'}</p>`;
}

function verso(f) {
  /* As colunas seguem o verso da ficha impressa: aparência à esquerda,
     equipamento e marcos no meio, propósito e objetivos à direita. */
  return `
    <div class="caixas-folha caixas-folha--111">
      <div class="folha__pilha">
        ${moldura(`
          <span class="rotulo">Aparência do personagem</span>
          <textarea data-campo="aparencia" rows="9" aria-label="Aparência do personagem">${esc(f.aparencia)}</textarea>`)}
        ${moldura(`
          <div class="caixa-folha__corpo">
            <span class="rotulo" style="padding-left:0;padding-right:0">Ajustes</span>
            ${f.jogo === 'mistborn' ? ajustesMistborn(f) : `
            <label class="linha" style="cursor:pointer;gap:.5rem;font-size:.85rem">
              <input type="checkbox" data-campo="radiante" ${f.radiante ? 'checked' : ''}
                     style="width:17px;height:17px;min-height:auto;accent-color:var(--luz);padding:0">
              Cavaleiro Radiante
            </label>`}
            ${f.radiante && f.jogo !== 'mistborn' ? `
              <label class="campo" style="margin-top:.5rem">
                <span class="campo__rotulo">Ordem</span>
                <select data-campo="ordem" style="border:1px solid var(--borda);padding:.3rem">
                  <option value="">— escolha a ordem —</option>
                  ${Object.keys(ORDENS_RADIANTES).map((o) => `
                    <option value="${esc(o)}" ${o === f.ordem ? 'selected' : ''}>${esc(o)}</option>`).join('')}
                </select>
              </label>
              <p class="campo__dica">${f.ordem
                ? `Fluxos da ordem: <strong>${ORDENS_RADIANTES[f.ordem].join('</strong> e <strong>')}</strong>.
                   Eles entram como perícias, uma graduação em cada ao falar o Primeiro Ideal.`
                : 'Cada ordem manipula dois fluxos. Escolha a ordem para as perícias de fluxo aparecerem.'}</p>` : ''}
            <div class="ajustes">
              ${passoNumero('Ajuste de vida', 'ajusteVida', f.ajusteVida || 0)}
              ${passoNumero('Ajuste de foco', 'ajusteFoco', f.ajusteFoco || 0)}
              ${passoNumero('Deflexão', 'deflexao', f.deflexao || 0, 0)}
              ${f.radiante && f.jogo !== 'mistborn' ? passoNumero('Investidura máx.', 'investiduraMaxima', f.investiduraMaxima || 0, 0) : ''}
              ${f.jogo === 'mistborn' && investiduraMaximaDe(f) > 0 ? passoNumero('Ajuste de Investidura', 'ajusteInvestidura', f.ajusteInvestidura || 0) : ''}
            </div>
            <p class="campo__dica">
              Vida = 10 + FOR + ajuste · Foco = 2 + VON + ajuste.${f.jogo === 'mistborn'
                ? ' Investidura = 2 + o maior entre CON e PRE (+ patamar com o talento Investido) + ajuste.' : ''}
              Os ganhos de nível entram no ajuste: +5 nos níveis 2 a 5, +4+FOR no 6, +4 do 7 ao 10.
            </p>
          </div>`)}
      </div>

      <div class="folha__pilha">
        ${moldura(`
          <span class="rotulo">Armadura e equipamento</span>
          <textarea data-campo="equipamento" rows="9" aria-label="Armadura e equipamento">${esc(f.equipamento)}</textarea>`)}
        ${campo(f.jogo === 'mistborn' ? 'Boxes (dinheiro)' : 'Marcos', 'marcos', f.marcos)}
        ${moldura(`
          <span class="rotulo">Anotações</span>
          <textarea data-campo="anotacoes" rows="6" aria-label="Anotações">${esc(f.anotacoes)}</textarea>`)}
      </div>

      <div class="folha__pilha">
        ${campo('Propósito', 'proposito', f.proposito)}
        ${campo('Obstáculo', 'obstaculo', f.obstaculo)}
        ${moldura(`
          <span class="rotulo">Objetivos</span>
          ${f.objetivos.map((o, i) => `
            <div class="objetivo-folha">
              <input data-objetivo="${i}" value="${esc(o.texto)}" aria-label="Objetivo ${i + 1}">
              <span class="objetivo-folha__marcas">
                ${Array.from({ length: 3 }, (_, n) => `
                  <button type="button" data-acao="progresso" data-indice="${i}" data-nivel="${n + 1}"
                    aria-pressed="${n < o.progresso}"
                    aria-label="Objetivo ${i + 1} com ${n + 1} de 3"></button>`).join('')}
              </span>
              <button type="button" class="objetivo-folha__tirar" data-acao="tirar-objetivo" data-indice="${i}"
                aria-label="Remover objetivo">×</button>
            </div>`).join('')}
          <div class="entrada-folha">
            <button type="button" data-acao="novo-objetivo">+ Objetivo</button>
          </div>`)}
        ${f.radiante && f.jogo !== 'mistborn' ? moldura(`
          <span class="rotulo">Ideais jurados</span>
          <div class="ideais">
            ${IDEAIS.map((nome, i) => `
              <button type="button" class="ideal" data-acao="ideal" data-nivel="${i + 1}"
                aria-pressed="${(f.ideaisJurados || 0) >= i + 1}"
                title="${(f.ideaisJurados || 0) >= i + 1 ? 'Jurado' : 'Ainda não jurado'}">
                ${esc(nome)}
              </button>`).join('')}
          </div>
          <p class="campo__dica" style="padding:0 .55rem .5rem">
            Marcar até qual Ideal você jurou faz o app conferir sozinho os
            talentos que dependem disso.
          </p>
          <textarea data-campo="ideais" rows="3"
            placeholder="As palavras que você jurou, do seu jeito"
            aria-label="Anotações sobre os Ideais">${esc(f.ideais)}</textarea>`) : ''}
        ${campo('Cultura', 'cultura', f.cultura)}
        ${moldura(`
          <span class="rotulo">Conexões</span>
          <textarea data-campo="conexoes" rows="5" aria-label="Conexões">${esc(f.conexoes)}</textarea>`)}
      </div>
    </div>`;
}

/* Enquanto se digita, "-" e "" ainda não são números: valem 0 para a conta,
   mas o campo guarda o que o jogador escreveu — nada é reescrito por baixo. */
function paraNumero(campo, valor) {
  const n = Number(String(valor).trim());
  if (campo === 'nivel') return Number.isFinite(n) ? Math.max(1, Math.min(30, n)) : 1;
  return Number.isFinite(n) ? n : 0;
}

/** Repinta só os números que dependem dos campos digitáveis. */
function atualizarSaidas(f) {
  const escreve = (nome, texto) => {
    const el = raiz.querySelector(`[data-saida="${nome}"]`);
    if (el) el.textContent = texto;
  };
  escreve('vidaMaximo', vidaMaxima(f));
  escreve('focoMaximo', focoMaximo(f));
  escreve('investiduraMaximo', investiduraMaximaDe(f));
  escreve('deflexao', f.deflexao || 0);
  escreve('cabecalho',
    `Nível ${f.nivel} · patamar ${patamar(f)}${f.trilhas ? ' · ' + f.trilhas : ''}${f.ancestralidade ? ' · ' + f.ancestralidade : ''}`);
  escreve('nome', f.nome || 'Personagem sem nome');
  escreve('nome-curto', f.nome || 'Personagem');
  // os máximos também aparecem nas pílulas da barra fixa
  raiz.querySelectorAll('.pilula [data-saida-max]').forEach((el) => {
    el.textContent = '/' + ({ vida: vidaMaxima, foco: focoMaximo, investidura: investiduraMaximaDe }[el.dataset.saidaMax])(f);
  });

  // O painel de progressão muda inteiro com o nível, e não tem campo de texto
  // dentro — dá para trocá-lo sem atrapalhar quem está digitando.
  const progressao = raiz.querySelector('.progressao');
  if (progressao) progressao.outerHTML = cartaoProgressao(f);
}

/* ---------------------------------------------------------------- ações */
function ligar() {
  ligarAcoes(raiz, {
    async 'baixar-pdf-ficha'(alvo) {
      if (alvo.disabled) return;
      alvo.disabled = true;
      alvo.textContent = 'Gerando…';
      try { await baixarFolhaPDF(fichaAtual()); recado('PDF baixado'); }
      catch (e) { console.error(e); recado('Não consegui gerar o PDF. Tente de novo.'); }
      finally { alvo.disabled = false; alvo.textContent = 'Baixar PDF'; }
    },

    'ir-secao'(alvo) {
      raiz.querySelector(`#sec-${alvo.dataset.alvo}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    },

    vital(alvo) {
      const f = fichaAtual();
      const chave = alvo.dataset.vital;
      const tetos = { vida: vidaMaxima(f), foco: focoMaximo(f), investidura: investiduraMaximaDe(f) };
      f[chave] = Math.max(0, Math.min(tetos[chave], f[chave] + Number(alvo.dataset.delta)));
      salvar(); desenharFicha(); tremer();
    },

    atributo(alvo) {
      const f = fichaAtual();
      const chave = alvo.dataset.atributo;
      const vidaAntes = vidaMaxima(f);
      const focoAntes = focoMaximo(f);
      f.atributos[chave] = Math.max(0, Math.min(10, (f.atributos[chave] || 0) + Number(alvo.dataset.delta)));
      // o máximo mudou: o valor atual acompanha, como num ganho de nível
      f.vida = Math.max(0, Math.min(vidaMaxima(f), f.vida + (vidaMaxima(f) - vidaAntes)));
      f.foco = Math.max(0, Math.min(focoMaximo(f), f.foco + (focoMaximo(f) - focoAntes)));
      salvar(); desenharFicha(); tremer();
    },

    /* Clicar no círculo n define a graduação como n; clicar no último aceso
       apaga, que é como se risca um círculo no papel. */
    graduacao(alvo) {
      const f = fichaAtual();
      const { pericia, tipo } = alvo.dataset;
      const nivel = Number(alvo.dataset.nivel);
      const atual = f[tipo][pericia] || 0;
      f[tipo][pericia] = atual === nivel ? nivel - 1 : nivel;
      salvar(); desenharFicha(); tremer();
    },

    condicao(alvo) {
      const f = fichaAtual();
      const nome = alvo.dataset.condicao;
      const i = f.condicoes.findIndex((c) => c.nome === nome);
      if (i >= 0) { f.condicoes.splice(i, 1); }
      else {
        const definicao = condicaoPorNome(nome);
        const nova = { nome };
        if (definicao?.valor) nova.valor = 1;
        // Aprimorado precisa saber qual atributo; começa na Força e o jogador troca
        if (definicao?.valor === 'atributo') nova.atributo = 'for';
        f.condicoes.push(nova);
      }
      salvar(); desenharFicha(); tremer();
    },

    /* O número da condição: Exausto [−2], Aprimorado [+1]. No Aprimorado, o
       passo percorre os atributos antes de subir o valor. */
    'valor-condicao'(alvo) {
      const f = fichaAtual();
      const c = f.condicoes.find((x) => x.nome === alvo.dataset.condicao);
      if (!c) return;
      const delta = Number(alvo.dataset.delta);
      if (condicaoPorNome(c.nome)?.valor === 'atributo') {
        const ordem = ATRIBUTOS.map((a) => a.id);
        const i = ordem.indexOf(c.atributo || 'for') + delta;
        if (i >= 0 && i < ordem.length) c.atributo = ordem[i];
        else { c.valor = Math.max(1, (Number(c.valor) || 1) + delta); }
      } else {
        c.valor = Math.max(1, (Number(c.valor) || 1) + delta);
      }
      salvar(); desenharFicha(); tremer();
    },

    'rolar-pericia'(alvo) {
      const f = fichaAtual();
      const p = [...PERICIAS, ...FLUXOS].find((x) => x.nome === alvo.dataset.pericia);
      aoRolarPericia(p.nome, modificador(f, p));
    },

    'rolar-propria'(alvo) {
      const f = fichaAtual();
      const p = f.periciasProprias[Number(alvo.dataset.indice)];
      if (!p?.nome) { recado('Dê um nome a essa perícia primeiro'); return; }
      aoRolarPericia(p.nome, (f.atributos[p.atributo] || 0) + (f.pericias[p.nome] || 0));
    },

    'nova-propria'(alvo) {
      const f = fichaAtual();
      const reino = alvo.dataset.reino;
      const atributo = ATRIBUTOS.find((a) => a.reino === reino).id;
      f.periciasProprias.push({ nome: '', atributo });
      salvar(); desenharFicha();
    },

    'tirar-propria'(alvo) {
      const f = fichaAtual();
      const [removida] = f.periciasProprias.splice(Number(alvo.dataset.indice), 1);
      if (removida?.nome) delete f.pericias[removida.nome];
      salvar(); desenharFicha();
    },

    'nova-arma'() {
      fichaAtual().armas.push({
        nome: 'Nova arma', pericia: 'Armamento Leve', dano: '1d6',
        tipo: '', alcance: '',
      });
      salvar(); desenharFicha();
    },

    'tirar-arma'(alvo) {
      fichaAtual().armas.splice(Number(alvo.dataset.arma), 1);
      salvar(); desenharFicha();
    },

    atacar(alvo) {
      const f = fichaAtual();
      const arma = f.armas[Number(alvo.dataset.arma)];
      const p = PERICIAS.find((x) => x.nome === arma.pericia) || PERICIAS[0];
      aoAtacar(arma, modificador(f, p), false);
    },

    'por-item'(alvo) {
      const lista = alvo.dataset.lista;
      const entrada = raiz.querySelector(`[data-novo="${lista}"]`);
      const valor = entrada.value.trim();
      if (!valor) return;
      fichaAtual()[lista].push(valor);
      entrada.value = '';
      salvar(); desenharFicha();
    },

    'tirar-item'(alvo) {
      fichaAtual()[alvo.dataset.lista].splice(Number(alvo.dataset.indice), 1);
      salvar(); desenharFicha();
    },

    'ver-talentos'() {
      abrirCatalogoDeTalentos(fichaAtual(), (nome) => {
        const f = fichaAtual();
        if (!f.talentos.includes(nome)) f.talentos.push(nome);
        salvar(); desenharFicha();
      });
    },

    'ver-pericia'(alvo) { abrirDescricaoDaPericia(alvo.dataset.pericia); },

    'ver-talento'(alvo) { abrirDescricaoDoTalento(alvo.dataset.item, fichaAtual()); },

    'ver-condicao'(alvo) { abrirDescricaoDaCondicao(alvo.dataset.condicao); },

    'ver-acao'(alvo) { abrirDescricaoDaAcao(alvo.dataset.nome); },

    /* As ações de Radiante mexem na ficha: enchem a Investidura, aplicam as
       condições de Aprimorado ou rolam a cura de Regenerar. */
    'usar-acao'(alvo) {
      const f = fichaAtual();
      const acao = ACOES_RADIANTE.find((a) => a.nome === alvo.dataset.nome);
      if (!acao) return;

      if (acao.aplica === 'encherInvestidura') {
        f.investidura = investiduraMaximaDe(f);
        recado('Investidura cheia');
      } else if ((f.investidura || 0) < 1) {
        recado('Sem Investidura'); return;
      } else if (acao.aplica === 'aprimorar') {
        f.investidura -= 1;
        ['for', 'vel'].forEach((id) => {
          const ja = f.condicoes.find((c) => c.nome === 'Aprimorado' && c.atributo === id);
          if (ja) ja.valor = (Number(ja.valor) || 1) + 1;
          else f.condicoes.push({ nome: 'Aprimorado', atributo: id, valor: 1 });
        });
        recado('Aprimorado +1 FOR e +1 VEL até o fim do próximo turno');
      } else if (acao.aplica === 'regenerar') {
        f.investidura -= 1;
        const cura = rolarExpressao('1d6').soma + patamar(f);
        f.vida = Math.min(vidaMaxima(f), f.vida + cura);
        recado(`Regenerar: +${cura} de vida`);
      }
      salvar(); desenharFicha(); tremer();
    },

    /* Clicar no Ideal jurado desmarca; clicar num acima marca até ele. */
    ideal(alvo) {
      const f = fichaAtual();
      const nivel = Number(alvo.dataset.nivel);
      f.ideaisJurados = (f.ideaisJurados || 0) === nivel ? nivel - 1 : nivel;
      salvar(); desenharFicha(); tremer();
    },

    /* Mistborn: poderes e mentes de metal */
    'poder-add'() {
      const f = fichaAtual();
      const arte = raiz.querySelector('[data-novo-poder="arte"]')?.value;
      const metal = raiz.querySelector('[data-novo-poder="metal"]')?.value;
      if (!arte || !metal) return;
      if (f.poderes.some((x) => x.arte === arte && x.metal === metal)) { recado('Esse poder já está na ficha'); return; }
      f.poderes.push({ arte, metal, completo: false });
      salvar(); desenharFicha();
    },
    'poderes-todos'() {
      const f = fichaAtual();
      const trilha = TRILHAS_METAL.find((t) => t.nome === f.ordem);
      if (!trilha) return;
      let novos = 0;
      for (const m of metaisDaEra(f.era)) {
        if (f.poderes.some((x) => x.arte === trilha.arte && x.metal === m.metal)) continue;
        // Nascido da Bruma usa o Atium completo desde o começo (cap.5)
        f.poderes.push({ arte: trilha.arte, metal: m.metal, completo: trilha.arte === 'Alomancia' && m.metal === 'Atium' });
        novos += 1;
      }
      recado(novos ? `${novos} poderes adicionados, todos nascentes` : 'Todos os poderes já estão na ficha');
      salvar(); desenharFicha();
    },
    'poder-completo'(alvo) {
      const x = fichaAtual().poderes[Number(alvo.dataset.indice)];
      if (!x) return;
      x.completo = !x.completo;
      salvar(); desenharFicha(); tremer();
    },
    'poder-tirar'(alvo) {
      fichaAtual().poderes.splice(Number(alvo.dataset.indice), 1);
      salvar(); desenharFicha();
    },
    'mente-add'() {
      const f = fichaAtual();
      const metal = raiz.querySelector('[data-nova-mente]')?.value;
      if (!metal) return;
      f.mentes.push({ metal, cargas: 0 });
      salvar(); desenharFicha();
    },
    'mente-carga'(alvo) {
      const f = fichaAtual();
      const m = f.mentes[Number(alvo.dataset.indice)];
      if (!m) return;
      m.cargas = Math.max(0, Math.min(cargasMaximas(f), (m.cargas || 0) + Number(alvo.dataset.delta)));
      salvar(); desenharFicha(); tremer();
    },
    'mente-tirar'(alvo) {
      fichaAtual().mentes.splice(Number(alvo.dataset.indice), 1);
      salvar(); desenharFicha();
    },

    'subir-nivel'() { subirDeNivel(); },

    'novo-objetivo'() {
      fichaAtual().objetivos.push({ texto: '', progresso: 0 });
      salvar(); desenharFicha();
    },

    'tirar-objetivo'(alvo) {
      fichaAtual().objetivos.splice(Number(alvo.dataset.indice), 1);
      salvar(); desenharFicha();
    },

    progresso(alvo) {
      const o = fichaAtual().objetivos[Number(alvo.dataset.indice)];
      const nivel = Number(alvo.dataset.nivel);
      o.progresso = o.progresso === nivel ? nivel - 1 : nivel;
      salvar(); desenharFicha(); tremer();
    },

    ajuste(alvo) {
      const f = fichaAtual();
      const nome = alvo.dataset.alvo;
      const minimo = ['deflexao', 'investiduraMaxima'].includes(nome) ? 0 : -Infinity;
      const antes = investiduraMaximaDe(f);
      f[nome] = Math.max(minimo, (Number(f[nome]) || 0) + Number(alvo.dataset.delta));
      if (nome === 'ajusteInvestidura') {
        f.investidura = Math.max(0, Math.min(investiduraMaximaDe(f), (f.investidura || 0) + investiduraMaximaDe(f) - antes));
      }
      salvar(); desenharFicha(); tremer();
    },

    recuperar() {
      const f = fichaAtual();
      const dado = dadoRecuperacao(f.atributos.von || 0);
      abrirRecuperacao(dado, rolarExpressao(dado).soma);
    },

    descanso() {
      descansoLongo(fichaAtual());
      desenharFicha();
      recado('Descanso longo — recursos cheios');
    },
  });

  raiz.addEventListener('keydown', (ev) => {
    const entrada = ev.target.closest('[data-novo]');
    if (!entrada || ev.key !== 'Enter') return;
    ev.preventDefault();
    raiz.querySelector(`[data-acao="por-item"][data-lista="${entrada.dataset.novo}"]`)?.click();
  });

  const NUMERICOS = ['nivel', 'ajusteVida', 'ajusteFoco', 'deflexao', 'investiduraMaxima', 'ajusteInvestidura', 'era'];
  /* Só estes mudam a estrutura da ficha (quais caixas existem). Os demais
     mexem apenas em números já desenhados, e para esses basta repintar as
     saídas — redesenhar tudo a cada tecla é o que fazia o cursor pular. */
  const ESTRUTURAIS = ['radiante', 'ordem', 'era'];

  ligarEntradas(raiz, {
    '*'(alvo, valor) {
      const f = fichaAtual();
      const campoNome = alvo.dataset.campo;

      f[campoNome] = NUMERICOS.includes(campoNome) ? paraNumero(campoNome, valor) : valor;

      // Ao jurar o Primeiro Ideal o Radiante ganha uma perícia para cada fluxo
      // da ordem, com 1 graduação em cada (cap.5). Só semeia o que está zerado,
      // para nunca sobrescrever o que o jogador já anotou.
      // Mistborn: escolher a trilha de Nascido do Metal liga as Artes Metálicas
      // e põe o talento-chave dela (é ele que dá a Investidura); as trilhas se excluem
      if (campoNome === 'ordem' && f.jogo === 'mistborn') {
        const chaves = TRILHAS_METAL.map((t) => t.talentoChave);
        const nova = TRILHAS_METAL.find((t) => t.nome === valor);
        const saiu = f.talentos.filter((n) => chaves.includes(n) && n !== nova?.talentoChave);
        f.talentos = f.talentos.filter((n) => !saiu.includes(n));
        if (nova && !f.talentos.includes(nova.talentoChave)) f.talentos.push(nova.talentoChave);
        f.radiante = !!nova;
        f.investiduraMaxima = investiduraMaximaDe(f);
        f.investidura = Math.min(f.investidura || 0, f.investiduraMaxima);
        if (saiu.length) recado(`${saiu.join(', ')} saiu dos talentos: só dá para ter uma trilha de Nascido do Metal`);
      }
      if (campoNome === 'ordem') {
        fluxosDaOrdem(valor).forEach((fluxo) => {
          if (!f.fluxos[fluxo.nome]) f.fluxos[fluxo.nome] = 1;
        });
      }
      salvar();

      if (ESTRUTURAIS.includes(campoNome)) desenharFicha();
      else atualizarSaidas(f);

      if (['nome', 'nivel', 'trilhas'].includes(campoNome)) {
        document.dispatchEvent(new CustomEvent('ficha:renomeada'));
      }
    },
  });

  /* Ao sair do campo, o texto volta a mostrar o número que ficou guardado —
     é aqui que "-" ou "" viram 0, e não no meio da digitação. */
  raiz.addEventListener('focusout', (ev) => {
    const alvo = ev.target.closest('[data-campo]');
    if (!alvo || !NUMERICOS.includes(alvo.dataset.campo)) return;
    alvo.value = fichaAtual()[alvo.dataset.campo] ?? 0;
  });

  // campos que não são do objeto raiz da ficha
  raiz.addEventListener('input', (ev) => {
    const f = fichaAtual();

    const arma = ev.target.closest('[data-arma][data-prop]');
    if (arma) {
      f.armas[Number(arma.dataset.arma)][arma.dataset.prop] = arma.value;
      salvar();
      return;
    }

    const propria = ev.target.closest('[data-propria][data-prop]');
    if (propria) {
      const alvo = f.periciasProprias[Number(propria.dataset.propria)];
      const antes = alvo.nome;
      alvo[propria.dataset.prop] = propria.value;
      // renomear leva a graduação junto
      if (propria.dataset.prop === 'nome' && antes && antes !== propria.value) {
        f.pericias[propria.value] = f.pericias[antes] || 0;
        delete f.pericias[antes];
      }
      salvar();
      return;
    }

    const objetivo = ev.target.closest('[data-objetivo]');
    if (objetivo) {
      f.objetivos[Number(objetivo.dataset.objetivo)].texto = objetivo.value;
      salvar();
    }
  });

  raiz.addEventListener('change', (ev) => {
    const propria = ev.target.closest('select[data-propria][data-prop]');
    if (!propria) return;
    fichaAtual().periciasProprias[Number(propria.dataset.propria)][propria.dataset.prop] = propria.value;
    salvar(); desenharFicha();
  });
}

function abrirRecuperacao(dado, valor) {
  const dlg = document.createElement('dialog');
  dlg.innerHTML = `
    <div class="dialogo__cabeca"><h2>Recuperar</h2></div>
    <div class="dialogo__corpo">
      <div class="resultado">
        <span class="resultado__rotulo">Dado de recuperação ${dado}</span>
        <strong class="resultado__total num">${valor}</strong>
        <span class="resultado__conta">distribua entre vida e foco</span>
      </div>
    </div>
    <div class="dialogo__pe">
      <button class="btn" type="button" data-alvo="foco">Tudo em foco</button>
      <button class="btn btn--principal" type="button" data-alvo="vida">Tudo em vida</button>
    </div>`;
  document.body.append(dlg);

  const fechar = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('click', (ev) => {
    const botao = ev.target.closest('[data-alvo]');
    if (!botao) return;
    const f = fichaAtual();
    const alvo = botao.dataset.alvo;
    const teto = alvo === 'vida' ? vidaMaxima(f) : focoMaximo(f);
    f[alvo] = Math.min(teto, f[alvo] + valor);
    salvar(); desenharFicha();
    recado(`+${valor} de ${alvo}`);
    fechar();
  });
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); fechar(); });
  dlg.showModal();
}
