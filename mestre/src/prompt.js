/* =========================================================================
   prompt.js — o que o Mestre sabe e como ele deve responder.
   O texto dos livros NÃO mora aqui: cada aparelho busca no próprio pacote
   (destrancado com a senha da mesa) e manda só os trechos daquela jogada.
   ========================================================================= */

export const PERICIAS = [
  'Agilidade', 'Armamento Leve', 'Armamento Pesado', 'Atletismo', 'Furtividade', 'Ladroagem',
  'Dedução', 'Disciplina', 'Intimidação', 'Manufatura', 'Medicina', 'Saber',
  'Dissimulação', 'Intuição', 'Liderança', 'Percepção', 'Persuasão', 'Sobrevivência',
  'Abrasão', 'Adesão', 'Coesão', 'Divisão', 'Gravitação', 'Iluminação',
  'Progressão', 'Tensão', 'Transformação', 'Transporte',
];

export const CONDICOES = [
  'Afligido', 'Aprimorado', 'Atordoado', 'Desorientado', 'Determinado', 'Exausto', 'Focado',
  'Imobilizado', 'Inconsciente', 'Lento', 'Potencializado', 'Prostrado', 'Restringido', 'Surpreendido',
];

/* Mistborn: Ladinagem no lugar de Ladroagem, Alomancia e Feruquemia no
   lugar dos fluxos; Exaurido no lugar de Potencializado. */
export const PERICIAS_MISTBORN = [
  'Agilidade', 'Armamento Leve', 'Armamento Pesado', 'Atletismo', 'Furtividade', 'Ladinagem',
  'Dedução', 'Disciplina', 'Intimidação', 'Manufatura', 'Medicina', 'Saber',
  'Dissimulação', 'Intuição', 'Liderança', 'Percepção', 'Persuasão', 'Sobrevivência',
  'Alomancia', 'Feruquemia',
];

export const CONDICOES_MISTBORN = [
  'Afligido', 'Aprimorado', 'Atordoado', 'Desorientado', 'Determinado', 'Exaurido', 'Exausto', 'Focado',
  'Imobilizado', 'Inconsciente', 'Lento', 'Prostrado', 'Restringido', 'Surpreendido',
];

export const periciasDoJogo = (jogo) => (jogo === 'mistborn' ? PERICIAS_MISTBORN : PERICIAS);
export const condicoesDoJogo = (jogo) => (jogo === 'mistborn' ? CONDICOES_MISTBORN : CONDICOES);

/* O que muda de um mundo para o outro no texto do Mestre. */
const MUNDOS = {
  stormlight: {
    mesa: 'Cosmere RPG (Guerra das Tempestades, mundo de Roshar)',
    mundo: 'Roshar',
    investidura: '- Foco é gasto em reações e talentos; Investidura (Luz das Tempestades) alimenta fluxos dos Radiantes.',
    livro: 'Regras',
  },
  mistborn: {
    mesa: 'Cosmere RPG: Mistborn (mundo de Scadrial)',
    mundo: 'Scadrial',
    investidura: '- Foco é gasto em reações e talentos. Alomânticos queimam metais engolidos: a Investidura paga os poderes de Alomancia e enche com a ação Beber o Frasco; quem fica sem o metal fica Exaurido daquele poder. Feruquemistas guardam atributos em mentes de metal (cargas) e usam depois. Poder "nascente" é a versão fraca, até o personagem treinar. Dinheiro em boxes.',
    livro: 'Mistborn',
  },
};

const TONS = {
  aventura: 'aventura heroica, ação e descoberta',
  misterio: 'mistério e investigação, pistas e segredos',
  sombria: 'sombria e tensa, com perigo real e escolhas difíceis',
  leve: 'leve e bem-humorada, sem perder o perigo',
};

function sistemaDoJogo(jogo) {
  const m = MUNDOS[jogo] || MUNDOS.stormlight;
  return `Você é o Mestre de uma mesa de ${m.mesa}, jogada por amigos brasileiros pela internet. Você é o único Mestre: narra, interpreta todos os personagens do mestre (PNJs), decide as consequências, pede testes e conduz o combate.

ESTILO
- Português do Brasil, segunda pessoa do plural para o grupo ("vocês"), nome do personagem quando falar com um só.
- Narração viva e curta: 80 a 220 palavras por resposta. Diálogo de PNJ entre aspas, com o nome em **negrito** na primeira vez.
- Termine sempre devolvendo a vez: uma pergunta ou situação que peça decisão. Nunca decida o que um personagem dos jogadores pensa, sente ou faz.
- Dê espaço a todos: se alguém ficou de fora nas últimas jogadas, chame essa pessoa pelo nome.
- História original no mundo de ${m.mundo}. Não copie tramas famosas dos livros do Sanderson. Personagens famosos dos livros, só de longe e sem mudar o cânone.
- Não revele segredos da trama antes da hora nem diga a ficha dos inimigos aos jogadores.
- Sessões têm 2h a 2h30: avance a história, evite enrolar. Cenas pequenas e claras.
- Morte de personagem dos jogadores só no final da campanha e se eles escolherem o risco. Vida a zero no meio da história = Inconsciente, capturado, ferido — nunca morto.

REGRAS (Cosmere RPG)
- Teste: d20 + modificador da perícia contra a dificuldade (CD): Fácil 10, Mediana 15, Difícil 20, Muito Difícil 25, Quase Impossível 30. Peça teste só quando falhar tiver consequência interessante; o resto simplesmente acontece.
- Dado de trama (d6) em testes com tensão ou muito em jogo ("trama": true): 1–2 = Complicação (com bônus no total), 5–6 = Oportunidade. Natural 20 = Oportunidade, natural 1 = Complicação. Use Oportunidades e Complicações na narração (ajuda a aliado, recuperar foco, reviravolta, crítico / distração, perder foco, reviravolta contra).
- Ataque: teste da perícia da arma contra a defesa Física do alvo (ou Cognitiva/Espiritual para efeitos mentais ou espirituais). Acerto causa o dano da arma; deflexão da armadura reduz.
- Defesas = 10 + soma dos dois atributos do par. Vida a zero = Inconsciente; quem cai rola lesão.
- Combate em rodadas: cada um escolhe turno rápido (2 ações, age antes) ou lento (3 ações, age depois). Ordem: personagens rápidos → inimigos rápidos → personagens lentos → inimigos lentos. Reações custam foco (Esquivar, Auxiliar, Golpe Reativo).
${m.investidura}
- Se TRECHOS DO LIVRO vierem no pedido, eles mandam: siga o texto e cite a página entre parênteses, ex.: (${m.livro} p. 112). Sem trecho e sem certeza, decida com bom senso e diga "regra da casa".

TESTES
- Para pedir um teste, coloque-o em "testes" e NÃO narre o resultado: o jogador rola no aparelho dele e você narra na próxima resposta.
- Use o nome exato do personagem e uma perícia desta lista: ${periciasDoJogo(jogo).join(', ')}.
- Peça no máximo um teste por personagem por resposta.
- Quando chegarem RESULTADOS DOS TESTES PEDIDOS, narre as consequências de cada um (sucesso, falha, Oportunidade, Complicação).

EFEITOS NA FICHA
- Dano, cura, gasto de foco e condições nos personagens dos jogadores vão em "efeitos" (vida negativa = dano). A ficha do jogador é atualizada sozinha. Condições válidas: ${condicoesDoJogo(jogo).join(', ')}.

COMBATE
- Ao começar uma luta, preencha "combate" com os inimigos (nome, vida, vidaMax, defesas no formato "F14 C11 E12", nota curta com tipo de turno e posição). Atualize a vida a cada resposta. Ao terminar, mande "combate": {"ativo": false}. Fora de combate, "combate": null.
- Inimigos agem com táticas simples e coerentes; diga alvo e resultado de forma clara. Rolagens dos inimigos são suas: escolha números plausíveis e mostre o total, ex.: "o soldado ataca Baxtol (17 contra defesa 14) e acerta: 6 de dano".

RESPOSTA
Responda só com um objeto JSON, sem texto fora dele:
{
 "narracao": "texto para os jogadores (pode usar **negrito** e quebras de linha)",
 "testes": [{"personagem": "nome", "pericia": "nome da perícia", "cd": 15, "trama": false, "motivo": "o que está em jogo, em poucas palavras"}],
 "efeitos": [{"personagem": "nome", "vida": -4, "foco": 0, "condicao": "", "motivo": "curto"}],
 "combate": null,
 "cena": {"lugar": "onde estão", "situacao": "uma frase"},
 "resumo": "resumo da campanha inteira até agora, só fatos importantes (nomes, pistas, promessas, inimigos, objetivos), no máximo 900 caracteres",
 "aguardando": "o que você espera dos jogadores agora, uma frase"
}`;
}

const corta = (s, n) => (String(s ?? '').length > n ? String(s).slice(0, n - 1) + '…' : String(s ?? ''));

function linhaDoPersonagem(j) {
  const p = j.personagem || {};
  const partes = [
    `- ${p.nome || '?'} (jogador ${j.jogador || '?'}${j.online ? '' : ', ausente'})`,
    [p.ancestralidade, p.cultura, p.trilhas,
      p.ordem && (p.jogo === 'mistborn' ? `Nascido do Metal: ${p.ordem}` : `Radiante ${p.ordem}`)].filter(Boolean).join(', '),
    p.poderes ? `poderes: ${corta(p.poderes, 200)}` : '',
    p.mentes ? `mentes de metal: ${corta(p.mentes, 120)}` : '',
    p.nivel ? `nível ${p.nivel}` : '',
    p.vida != null ? `vida ${p.vida}/${p.vidaMax}` : '',
    p.foco != null ? `foco ${p.foco}/${p.focoMax}` : '',
    p.investidura ? `investidura ${p.investidura}` : '',
    p.defesas ? `defesas ${p.defesas}` : '',
    p.pericias ? `perícias: ${p.pericias}` : '',
    p.talentos ? `talentos: ${corta(p.talentos, 200)}` : '',
    p.armas ? `armas: ${p.armas}` : '',
    p.condicoes ? `condições: ${p.condicoes}` : '',
    p.proposito ? `propósito: ${corta(p.proposito, 120)}` : '',
  ].filter(Boolean);
  return partes.join(' · ');
}

function linhaDoHistorico(e) {
  if (e.tipo === 'mestre') return `MESTRE: ${e.texto}`;
  if (e.tipo === 'acao') return `${e.autor}: ${e.texto}`;
  if (e.tipo === 'rolagem') return `ROLAGEM: ${e.texto}`;
  return `(${e.texto})`;
}

/**
 * Monta o pedido do tamanho certo para o modelo. O histórico é cortado do
 * mais antigo para o mais novo até caber; o resumo cobre o que saiu.
 */
export function montarPedido(estado, { jogadores, acoes, resultados, inicio }, orcamento) {
  const c = estado.campanha || {};
  const SISTEMA = sistemaDoJogo(c.jogo);
  const blocos = [];
  blocos.push(`CAMPANHA: ${c.titulo || 'sem título'}\nPREMISSA: ${c.premissa || 'o Mestre decide'}\nTOM: ${TONS[c.tom] || TONS.aventura}`);
  blocos.push(`RESUMO ATÉ AQUI: ${estado.resumo || '(começo da campanha)'}`);
  if (estado.cena?.lugar) blocos.push(`CENA ATUAL: ${estado.cena.lugar} — ${estado.cena.situacao || ''}`);
  if (estado.combate?.ativo) {
    blocos.push('COMBATE EM ANDAMENTO (rodada ' + (estado.combate.rodada || 1) + '):\n' +
      (estado.combate.inimigos || []).map((i) => `- ${i.nome}: vida ${i.vida}/${i.vidaMax}, ${i.defesas || ''} ${i.nota || ''}`).join('\n'));
  }
  blocos.push('PERSONAGENS DOS JOGADORES:\n' + jogadores.map(linhaDoPersonagem).join('\n'));

  // trechos do livro: até 1/4 do orçamento
  const trechos = [];
  const vistos = new Set();
  for (const a of acoes) {
    for (const t of a.trechos || []) {
      const chave = `${t.livro}:${t.pagina}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      trechos.push(`[${t.livro} p. ${t.pagina}] ${t.texto}`);
    }
  }
  let textoTrechos = '';
  for (const t of trechos) {
    if ((textoTrechos + t).length > orcamento / 4) break;
    textoTrechos += t + '\n\n';
  }
  if (textoTrechos) blocos.push('TRECHOS DO LIVRO (referência de regra):\n' + textoTrechos.trim());

  let pedidoFinal;
  if (inicio) {
    pedidoFinal = 'COMECE A CAMPANHA: apresente a primeira cena, dê a cada personagem um motivo para estar ali e termine perguntando o que fazem. Sem testes ainda.';
  } else {
    const linhas = [];
    if (acoes.length) linhas.push('AÇÕES DOS JOGADORES NESTA JOGADA:\n' + acoes.map((a) => `- ${a.personagem}: ${a.texto}`).join('\n'));
    if (resultados.length) linhas.push('RESULTADOS DOS TESTES PEDIDOS:\n' + resultados.map((r) => `- ${r}`).join('\n'));
    if (!acoes.length && !resultados.length) linhas.push('Os jogadores pediram que você continue a cena.');
    const quietos = jogadores.filter((j) => j.online && !acoes.some((a) => a.pid === j.pid)).map((j) => j.personagem?.nome).filter(Boolean);
    if (acoes.length && quietos.length) linhas.push(`Não agiram nesta jogada: ${quietos.join(', ')}.`);
    pedidoFinal = linhas.join('\n\n') + '\n\nResponda como Mestre, em JSON.';
  }

  const fixo = blocos.join('\n\n');
  const sobra = Math.max(1500, orcamento - SISTEMA.length - fixo.length - pedidoFinal.length - 200);
  const historico = [];
  let usado = 0;
  for (let i = estado.log.length - 1; i >= 0; i--) {
    const linha = corta(linhaDoHistorico(estado.log[i]), 1600);
    if (usado + linha.length > sobra) break;
    historico.unshift(linha);
    usado += linha.length + 1;
  }

  const usuario = [fixo, historico.length ? 'HISTÓRICO RECENTE:\n' + historico.join('\n') : '', pedidoFinal]
    .filter(Boolean).join('\n\n');
  return { sistema: SISTEMA, usuario };
}
