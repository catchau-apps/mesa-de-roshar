/* =========================================================================
   prerequisitos.js — lê os pré-requisitos de um talento (p.18)

   Confere graduação de perícia, talento anterior da árvore, nível e Ideais.
   O que não der para interpretar fica marcado como "não sei dizer" em vez de
   passar batido: melhor avisar do que liberar algo inválido.
   ========================================================================= */

import { PERICIAS, FLUXOS, nivelDoIdeal } from './sistema.js';
import { normalizar } from './pacote.js';

const grad = (ficha, nome) => {
  const p = [...PERICIAS, ...FLUXOS].find((x) => normalizar(x.nome) === normalizar(nome));
  if (!p) return null;
  return p.reino === 'fluxo' ? (ficha.fluxos[p.nome] || 0) : (ficha.pericias[p.nome] || 0);
};

const temTalento = (ficha, nome) =>
  ficha.talentos.some((t) => normalizar(t) === normalizar(nome));

/** Avalia uma cláusula. Devolve true, false, ou null quando não souber ler. */
function avaliarClausula(texto, ficha) {
  const p = texto.trim();
  if (!p) return true;

  let m = /^n[íi]vel\s*(\d+)/i.exec(p);
  if (m) return (ficha.nivel || 1) >= Number(m[1]);

  if (/falar o .*ideal/i.test(p)) {
    // A ficha registra até qual Ideal o personagem jurou; como eles são
    // sequenciais, quem jurou o Terceiro também jurou o Primeiro.
    const exigido = nivelDoIdeal(p);
    if (!exigido) return null;
    return (ficha.ideaisJurados || 0) >= exigido;
  }

  if (/ancestralidade cantor/i.test(p)) return /cantor/i.test(ficha.ancestralidade || '');
  if (/ancestralidade humano/i.test(p)) return /humano/i.test(ficha.ancestralidade || '');

  // Mistborn: "Ancestralidade humana ou sangue de koloss"
  if (/^ancestralidade\s/i.test(p)) {
    const tem = normalizar(ficha.ancestralidade);
    return p.replace(/^ancestralidade\s+/i, '').split(/,|\s+ou\s+/).some((a) => {
      const alvo = normalizar(a).trim().replace(/^humana$/, 'humano');
      return alvo && tem.includes(alvo);
    });
  }

  // Mistborn: as trilhas de Nascido do Metal se excluem
  if (/nenhum outro talento estalo ou heran/i.test(normalizar(p))) {
    return !ficha.talentos.some((t) => /^(estalo|heranca) /.test(normalizar(t)));
  }

  // Mistborn: "poder Alomancia de Ferro" — a árvore abre com o poder completo
  m = /^poder\s+(alomancia|feruquemia)\s+de\s+(.+)$/i.exec(p);
  if (m) {
    return (ficha.poderes || []).some((x) => normalizar(x.arte) === normalizar(m[1])
      && normalizar(x.metal) === normalizar(m[2]) && x.completo);
  }

  // "Armamento Pesado 2+ ou Armamento Leve 2+": basta um
  if (/\s+ou\s+/i.test(p) && !/^talento/i.test(p)) {
    const partes = p.split(/\s+ou\s+/i).map((x) => avaliarClausula(x, ficha));
    if (partes.some((r) => r === true)) return true;
    return partes.every((r) => r === false) ? false : null;
  }

  // "talento Formas de Acuidade, Formas de Determinação ou Formas de Sabedoria":
  // basta ter um deles
  m = /talento(?:-?\s?chave)?\s+(.+)$/i.exec(p);
  if (m) {
    return m[1].split(/,|\s+ou\s+/)
      .map((nome) => nome.trim().replace(/^talento(?:-?\s?chave)?\s+/i, ''))
      .some((nome) => nome && temTalento(ficha, nome));
  }

  m = /^(.+?)\s*(\d+)\s*\+?$/.exec(p);
  if (m) {
    const g = grad(ficha, m[1].trim());
    if (g !== null) return g >= Number(m[2]);
  }
  return null;
}

/**
 * Quebra o pré-requisito em cláusulas e diz se o personagem atende.
 * `situacao` é 'atende', 'falta' ou 'indefinido'.
 */
export function conferirPreRequisitos(talento, ficha) {
  const texto = (talento.preRequisitos || '').trim();
  if (!texto || /^nenhum/i.test(texto)) {
    return { situacao: 'atende', clausulas: [] };
  }

  const clausulas = texto.split(';').map((c) => {
    const resultado = avaliarClausula(c, ficha);
    return { texto: c.trim(), resultado };
  });

  if (clausulas.some((c) => c.resultado === false)) return { situacao: 'falta', clausulas };
  if (clausulas.some((c) => c.resultado === null)) return { situacao: 'indefinido', clausulas };
  return { situacao: 'atende', clausulas };
}

export const podeEscolher = (talento, ficha) =>
  conferirPreRequisitos(talento, ficha).situacao === 'atende';
