/* =========================================================================
   duvida.js — o tirador de dúvidas de regra.
   O aparelho do jogador busca nos livros dele e manda a pergunta com até 8
   trechos numerados ([1], [2]…). A IA responde só com o que está nos
   trechos e cita o número de cada um; o site troca o número por "livro,
   página". O servidor não guarda nem a pergunta nem os trechos.
   ========================================================================= */

const corta = (s, n) => String(s ?? '').slice(0, n);

const NOMES_DO_JOGO = {
  stormlight: 'Cosmere RPG: Guerra das Tempestades (Stormlight, mundo de Roshar)',
  mistborn: 'Cosmere RPG: Mistborn (mundo de Scadrial)',
};

export function limparDuvida(corpo) {
  const c = corpo && typeof corpo === 'object' ? corpo : {};
  const trechos = (Array.isArray(c.trechos) ? c.trechos : []).slice(0, 8).map((t, i) => ({
    n: i + 1, livro: corta(t.livro, 60), pagina: corta(t.pagina, 10), texto: corta(t.texto, 1800),
  })).filter((t) => t.texto.trim());
  const historico = (Array.isArray(c.historico) ? c.historico : []).slice(-3).map((h) => ({
    pergunta: corta(h.pergunta, 400), resposta: corta(h.resposta, 1200),
  }));
  return {
    jogo: c.jogo === 'mistborn' ? 'mistborn' : 'stormlight',
    pergunta: corta(c.pergunta, 600).trim(),
    trechos, historico,
  };
}

export function montarDuvida({ jogo, pergunta, trechos, historico }, orcamento) {
  const sistema = `Você tira dúvidas de regra do ${NOMES_DO_JOGO[jogo]} para jogadores brasileiros.
Regras para responder:
- Use SÓ o que está nos TRECHOS DOS LIVROS abaixo. Não use o que você lembra de outros jogos nem de outras edições.
- Depois de cada afirmação de regra, cite o trecho de onde ela saiu com o número entre colchetes, como [2]. Pode citar mais de um: [1][3].
- Se os trechos não respondem, diga isso com franqueza ("não achei isso nos trechos") e ponha achou=false. Nunca invente número, CD, dano ou nome de regra.
- Quando a regra deixa a decisão para o mestre, diga isso.
- Português do Brasil, direto, frases curtas, "você". Comece pela resposta (sim/não/como funciona) e depois explique. Use **negrito** só para termos de regra. Listas com "- " quando houver passos. No máximo uns 180 palavras.
- Trechos de "Mistborn antigo (outro sistema, em inglês)" são de outro sistema de regras: só use se nada mais responder, e avise que é do sistema antigo.
Responda só com JSON: {"achou": true|false, "resposta": "texto com citações [n]", "sugestoes": ["até 3 perguntas curtas de continuação"]}`;

  let usuario = '';
  if (historico.length) {
    usuario += 'CONVERSA ANTERIOR (para entender a pergunta nova):\n'
      + historico.map((h) => `Jogador: ${h.pergunta}\nVocê: ${h.resposta}`).join('\n') + '\n\n';
  }
  usuario += 'TRECHOS DOS LIVROS:\n';
  let restante = Math.max(4000, orcamento - usuario.length - sistema.length - 800);
  for (const t of trechos) {
    const bloco = `[${t.n}] (${t.livro}, página ${t.pagina})\n${t.texto}\n\n`;
    if (bloco.length > restante) break;
    usuario += bloco;
    restante -= bloco.length;
  }
  if (!trechos.length) usuario += '(nenhum trecho encontrado na busca)\n\n';
  usuario += `PERGUNTA DO JOGADOR: ${pergunta}`;
  return { sistema, usuario };
}

/** Só devolve citações que existem nos trechos enviados. */
export function arrumarResposta(json, trechos) {
  const validos = new Set(trechos.map((t) => t.n));
  const resposta = corta(json.resposta, 4000).replace(/\[(\d+)\]/g, (m, n) => (validos.has(Number(n)) ? m : ''));
  const citados = [...new Set([...resposta.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))];
  return {
    achou: json.achou !== false && citados.length > 0,
    resposta,
    citados,
    sugestoes: (Array.isArray(json.sugestoes) ? json.sugestoes : []).slice(0, 3).map((s) => corta(s, 120)).filter(Boolean),
  };
}

/* Etapa 1: a IA traduz a pergunta solta para os termos que o livro usa
   ("a vida chega a zero" → "Inconsciente", "Lesões"). Nenhum texto dos
   livros vai nesta etapa: só a pergunta. */
export function montarTermos({ jogo, pergunta, historico }) {
  const sistema = `Você ajuda a buscar regras no livro do ${NOMES_DO_JOGO[jogo]} (edição em português do Brasil).
Dada a pergunta do jogador, devolva de 3 a 6 termos curtos de busca como aparecem no livro em português: nomes de regras, ações, condições, poderes, metais, talentos ou capítulos (ex.: "Inconsciente", "Lesões", "Alomancia de Aço", "Agarrar", "Descanso Longo", "Mente de Metal").
Prefira o nome exato da regra. Não explique nada.
Responda só com JSON: {"termos": ["...", "..."]}`;
  const antes = historico.length ? `Conversa anterior: ${historico.map((h) => h.pergunta).join(' / ')}
` : '';
  return { sistema, usuario: `${antes}PERGUNTA PARA BUSCA: ${pergunta}` };
}

export const termosValidos = (j) => Array.isArray(j.termos) && j.termos.length > 0;
export const limparTermos = (j) => j.termos.slice(0, 6).map((t) => corta(t, 40)).filter((t) => String(t).trim());
