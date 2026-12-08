/* =========================================================================
   mistborn.js — a mecânica do Cosmere RPG: Mistborn
   Só estrutura de regra, como sistema.js: nomes, números e tabelas. O texto
   dos talentos, culturas e conjuntos vem do pacote do próprio jogador.
   Páginas citadas são as numeradas no Guia de Regras de Mistborn.

   Quem usa isto é usarJogo() em sistema.js: ao abrir uma ficha de Mistborn,
   as tabelas de lá são trocadas por estas, no lugar, para todo import ver.
   ========================================================================= */

/* As dezoito perícias (cap.3). Igual a Stormlight, com Ladinagem no lugar
   de Ladroagem. */
export const PERICIAS = [
  { nome: 'Agilidade',        atributo: 'vel', reino: 'fisico' },
  { nome: 'Armamento Leve',   atributo: 'vel', reino: 'fisico' },
  { nome: 'Armamento Pesado', atributo: 'for', reino: 'fisico' },
  { nome: 'Atletismo',        atributo: 'for', reino: 'fisico' },
  { nome: 'Furtividade',      atributo: 'vel', reino: 'fisico' },
  { nome: 'Ladinagem',        atributo: 'vel', reino: 'fisico' },

  { nome: 'Dedução',          atributo: 'int', reino: 'cognitivo' },
  { nome: 'Disciplina',       atributo: 'von', reino: 'cognitivo' },
  { nome: 'Intimidação',      atributo: 'von', reino: 'cognitivo' },
  { nome: 'Manufatura',       atributo: 'int', reino: 'cognitivo' },
  { nome: 'Medicina',         atributo: 'int', reino: 'cognitivo' },
  { nome: 'Saber',            atributo: 'int', reino: 'cognitivo' },

  { nome: 'Dissimulação',     atributo: 'pre', reino: 'espiritual' },
  { nome: 'Intuição',         atributo: 'con', reino: 'espiritual' },
  { nome: 'Liderança',        atributo: 'pre', reino: 'espiritual' },
  { nome: 'Percepção',        atributo: 'con', reino: 'espiritual' },
  { nome: 'Persuasão',        atributo: 'pre', reino: 'espiritual' },
  { nome: 'Sobrevivência',    atributo: 'con', reino: 'espiritual' },
];

/* As duas perícias Investidas (cap.5): entram na ficha pelo talento-chave
   da trilha de Nascido do Metal, com 1 graduação. */
export const FLUXOS = [
  { nome: 'Alomancia',  atributo: 'von', reino: 'fluxo' },
  { nome: 'Feruquemia', atributo: 'int', reino: 'fluxo' },
];

/* As cinco trilhas de Nascido do Metal (cap.5) fazem o papel das ordens
   Radiantes: dizem quais perícias Investidas o personagem ganha. */
export const ORDENS = {
  'Brumoso':          ['Alomancia'],
  'Nascido da Bruma': ['Alomancia'],
  'Feruquemista':     ['Feruquemia'],
  'Ferumoso':         ['Feruquemia'],
  'Duplonato':        ['Alomancia', 'Feruquemia'],
};

/* Trilhas de Nascido do Metal: talento-chave e perícia de graça. Elas se
   excluem: um personagem só tem uma. O talento-chave vale em qualquer nível. */
export const TRILHAS_METAL = [
  { nome: 'Brumoso', era: 'ambas',          talentoChave: 'Estalo Brumoso',          periciaInicial: 'Alomancia',
    tema: 'Queima um único metal e domina esse poder como ninguém.',
    investidura: true, arte: 'Alomancia', poderes: 'um' },
  { nome: 'Nascido da Bruma', era: 1, talentoChave: 'Estalo Nascido da Bruma', periciaInicial: '',
    tema: 'Queima todos os metais: raro, temido e muito versátil.',
    investidura: true, arte: 'Alomancia', poderes: 'todos' },
  { nome: 'Feruquemista', era: 1,     talentoChave: 'Herança Feruquemista',    periciaInicial: '',
    tema: 'Guarda atributos em mentes de metal e usa depois: todos os metais.',
    investidura: false, arte: 'Feruquemia', poderes: 'todos' },
  { nome: 'Ferumoso', era: 2,         talentoChave: 'Herança Ferumosa',        periciaInicial: 'Feruquemia',
    tema: 'Guarda um único atributo numa mente de metal.',
    investidura: false, arte: 'Feruquemia', poderes: 'um' },
  { nome: 'Duplonato', era: 2,        talentoChave: 'Herança Duplonato',       periciaInicial: 'Disciplina',
    tema: 'Um poder de Alomancia e um de Feruquemia, que se reforçam.',
    investidura: true, arte: 'ambas', poderes: 'um de cada' },
];

/* Os metais de Scadrial (cap.6, p.166). `era` diz em que era o poder existe:
   1, 2, ou '1 tardia' (só no fim da era 1 e na era 2). O Atium é à parte:
   não precisa de treino. */
export const METAIS = [
  { metal: 'Ferro',       era: 'ambas',   brumoso: 'Atraidor' },
  { metal: 'Aço',         era: 'ambas',   brumoso: 'Lançamoedas' },
  { metal: 'Estanho',     era: 'ambas',   brumoso: 'Olho de Estanho' },
  { metal: 'Peltre',      era: 'ambas',   brumoso: 'Braço de Peltre' },
  { metal: 'Zinco',       era: 'ambas',   brumoso: 'Tumultuador' },
  { metal: 'Latão',       era: 'ambas',   brumoso: 'Abrandador' },
  { metal: 'Cobre',       era: 'ambas',   brumoso: 'Esfumaçador' },
  { metal: 'Bronze',      era: 'ambas',   brumoso: 'Buscador' },
  { metal: 'Cromo',       era: '2',       brumoso: 'Sugador' },
  { metal: 'Nicrosil',    era: '2',       brumoso: 'Nicrostouro' },
  { metal: 'Alumínio',    era: '1 tardia', brumoso: 'Mosquito de Alumínio' },
  { metal: 'Duralumínio', era: '1 tardia',   brumoso: 'Mosquito de Duralumínio' },
  { metal: 'Cádmio',      era: '2',       brumoso: 'Pulsador' },
  { metal: 'Curvaliga',   era: '2',       brumoso: 'Deslizador' },
  { metal: 'Ouro',        era: 'ambas',   brumoso: 'Adivinho' },
  { metal: 'Electrum',    era: '1 tardia', brumoso: 'Oráculo' },
  { metal: 'Atium',       era: '1',       brumoso: 'Vidente' },
];

/* Metal puro e liga correspondente (tabela da p.168): o Nascido da Bruma
   treina primeiro um desses pares; o Feruquemista constrói as duas mentes. */
export const PARES_DE_METAL = [
  ['Ferro', 'Aço'], ['Estanho', 'Peltre'], ['Zinco', 'Latão'], ['Cobre', 'Bronze'],
  ['Cromo', 'Nicrosil'], ['Alumínio', 'Duralumínio'], ['Cádmio', 'Curvaliga'], ['Ouro', 'Electrum'],
];

/** Se a trilha de Nascido do Metal existe na era (cap.5, p.127). */
export const trilhaNaEra = (t, era) => !t || t.era === 'ambas' || Number(t.era) === Number(era || 1);

/** Os metais que existem na era da ficha. */
export const metaisDaEra = (era) =>
  METAIS.filter((m) => m.era === 'ambas' || m.era === '1 tardia' || String(era) === m.era
    || (String(era) === '2' && m.era === '1 tardia'));

export const REINO_FLUXO = { nome: 'Artes Metálicas', defesa: null };

/* Quais talentos dão acesso à Investidura (cap.5). Feruquemista e Ferumoso
   não têm: usam as cargas das mentes de metal. */
export const TALENTOS_COM_INVESTIDURA = ['Estalo Brumoso', 'Estalo Nascido da Bruma', 'Herança Duplonato'];

export const CONDICAO_EXAURIDO = {
  nome: 'Exaurido',
  texto: 'Não pode usar o poder do metal indicado até recuperar aquele metal (Beber o Frasco).',
  valor: 'metal', pagina: 311,
};

/* A ação que a Investidura de Mistborn tem para encher: beber o frasco de
   metais (cap.10). Os poderes em si vêm dos talentos. */
export const ACOES_DA_ARTE = [
  {
    nome: 'Beber o Frasco', custo: '1 ação', pagina: 129,
    texto: 'Bebe um frasco com flocos de metal. Recupera a Investidura até o valor máximo; '
         + 'deixa de estar Exaurido dos metais do frasco e fica Exaurido dos que não estão nele.',
    aplica: 'encherInvestidura',
  },
];

/* Trilhas heroicas (cap.4): mesmos talentos-chave e perícias de Stormlight,
   com especializações próprias. Inventor e Pistoleiro são da era 2. */
export const TRILHAS = [
  { nome: 'Agente',    periciaInicial: 'Intuição',   talentoChave: 'Oportunista',
    especializacoes: ['Investigador', 'Rebelde', 'Ladrão'] },
  { nome: 'Caçador',   periciaInicial: 'Percepção',  talentoChave: 'Marcar Presa',
    especializacoes: ['Matabrumas', 'Atirador de Elite', 'Rastreador'] },
  { nome: 'Emissário', periciaInicial: 'Disciplina', talentoChave: 'Presença Estimulante',
    especializacoes: ['Fiel', 'Vigarista', 'Mentor'] },
  { nome: 'Erudito',   periciaInicial: 'Saber',      talentoChave: 'Erudição',
    especializacoes: ['Inventor', 'Estrategista', 'Cirurgião'] },
  { nome: 'Guerreiro', periciaInicial: 'Atletismo',  talentoChave: 'Postura Vigilante',
    especializacoes: ['Combatente', 'Pistoleiro', 'Soldado'] },
  { nome: 'Líder',     periciaInicial: 'Liderança',  talentoChave: 'Comando Decisivo',
    especializacoes: ['Mandante', 'Oficial', 'Político'] },
];

export const PERFIL_DAS_TRILHAS = {
  Agente:    { tema: 'Resolve problemas com astúcia ou mãos hábeis: investigação, rebelião, furtos.',
               pericias: ['Intuição', 'Dedução', 'Dissimulação', 'Ladinagem', 'Furtividade', 'Percepção'] },
  Caçador:   { tema: 'Rastreia e abate o alvo: inclusive outros Nascidos do Metal.',
               pericias: ['Percepção', 'Sobrevivência', 'Armamento Leve', 'Agilidade', 'Furtividade', 'Atletismo'] },
  Emissário: { tema: 'Convence, engana e inspira: da fé ao golpe bem armado.',
               pericias: ['Disciplina', 'Persuasão', 'Intuição', 'Liderança', 'Saber', 'Dissimulação'] },
  Erudito:   { tema: 'Pensador que planeja, inventa e cura.',
               pericias: ['Saber', 'Manufatura', 'Medicina', 'Dedução', 'Disciplina', 'Intuição'] },
  Guerreiro: { tema: 'Lutador de linha de frente, com lâmina ou com arma de fogo.',
               pericias: ['Atletismo', 'Armamento Pesado', 'Armamento Leve', 'Agilidade', 'Intimidação', 'Disciplina'] },
  Líder:     { tema: 'Comandante que guia aliados em combate, no crime e na política.',
               pericias: ['Liderança', 'Persuasão', 'Atletismo', 'Intimidação', 'Disciplina', 'Dissimulação'] },
};

/* --- equipamento (cap.7, p.258–262). Preços em boxes (bx). -------------- */
const L = 'Armamento Leve';
const P = 'Armamento Pesado';
export const ARMAS = [
  { nome: 'Adaga de Vidro',     pericia: L, dano: '1d4',  tipo: 'afiado',     alcance: 'Corpo a corpo',        tracos: 'Discreta, Frágil',        perito: 'Mão Inábil, Arremesso [6/18]', preco: 50 },
  { nome: 'Faca',               pericia: L, dano: '1d4',  tipo: 'afiado',     alcance: 'Corpo a corpo',        tracos: 'Discreta',                perito: 'Mão Inábil, Arremesso [6/18]', preco: 2 },
  { nome: 'Maça',               pericia: L, dano: '1d6',  tipo: 'impactante', alcance: 'Corpo a corpo',        tracos: '—',                       perito: 'Ímpeto', preco: 10 },
  { nome: 'Lança Curta',        pericia: L, dano: '1d8',  tipo: 'afiado',     alcance: 'Corpo a corpo',        tracos: 'Duas Mãos',               perito: 'perde Duas Mãos', preco: 5 },
  { nome: 'Espada Lateral',     pericia: L, dano: '1d6',  tipo: 'afiado',     alcance: 'Corpo a corpo',        tracos: 'Saque Rápido',            perito: 'Mão Inábil', preco: 15 },
  { nome: 'Cajado de Madeira',  pericia: L, dano: '1d6',  tipo: 'impactante', alcance: 'Corpo a corpo',        tracos: 'Discreta, Duas Mãos',     perito: 'Defensiva', preco: 5 },
  { nome: 'Arco Curto',         pericia: L, dano: '1d6',  tipo: 'afiado',     alcance: 'Distância [24/96]',    tracos: 'Duas Mãos',               perito: 'Saque Rápido', preco: 40 },
  { nome: 'Funda',              pericia: L, dano: '1d4',  tipo: 'impactante', alcance: 'Distância [9/36]',     tracos: 'Discreta',                perito: 'Indireta', preco: 1 },

  { nome: 'Machado',            pericia: P, dano: '1d6',  tipo: 'afiado',     alcance: 'Corpo a corpo',        tracos: 'Arremesso [6/18]',        perito: 'Mão Inábil', preco: 10 },
  { nome: 'Martelo',            pericia: P, dano: '1d10', tipo: 'impactante', alcance: 'Corpo a corpo',        tracos: 'Duas Mãos',               perito: 'Ímpeto', preco: 30 },
  { nome: 'Lança Longa',        pericia: P, dano: '1d8',  tipo: 'afiado',     alcance: 'Corpo a corpo [+1,5]', tracos: 'Duas Mãos',               perito: 'Defensiva', preco: 20 },
  { nome: 'Espada Longa',       pericia: P, dano: '1d8',  tipo: 'afiado',     alcance: 'Corpo a corpo',        tracos: 'Duas Mãos, Saque Rápido', perito: 'perde Duas Mãos', preco: 30 },
  { nome: 'Machado de Obsidiana', pericia: P, dano: '1d6', tipo: 'afiado',    alcance: 'Corpo a corpo',        tracos: 'Frágil',                  perito: 'Mão Inábil', preco: 100 },
  { nome: 'Alabarda',           pericia: P, dano: '1d10', tipo: 'afiado',     alcance: 'Corpo a corpo',        tracos: 'Duas Mãos',               perito: 'Corpo a corpo [+1,5]', preco: 20 },
  { nome: 'Escudo',             pericia: P, dano: '1d4',  tipo: 'impactante', alcance: 'Corpo a corpo',        tracos: 'Defensiva',               perito: 'Mão Inábil', preco: 5 },
  { nome: 'Escudo de Madeira',  pericia: P, dano: '1d6',  tipo: 'impactante', alcance: 'Corpo a corpo',        tracos: 'Defensiva, Duas Mãos',    perito: 'perde Duas Mãos', preco: 50 },
  { nome: 'Besta',              pericia: P, dano: '1d8',  tipo: 'afiado',     alcance: 'Distância [30/120]',   tracos: 'Carregada [1], Duas Mãos', perito: 'Mortal', preco: 100 },
  { nome: 'Arco Longo',         pericia: P, dano: '1d6',  tipo: 'afiado',     alcance: 'Distância [45/180]',   tracos: 'Duas Mãos',               perito: 'Indireta', preco: 75 },

  // armas especiais: a especialidade só vem por talento, recompensa ou treino
  { nome: 'Bengala de Duelo',   pericia: P, dano: '1d8',  tipo: 'impactante', alcance: 'Corpo a corpo',        tracos: 'Discreta, Única',         perito: 'Mão Inábil', preco: 40, especial: true,
    nota: 'Usa Armamento Pesado ou Armamento Leve.' },
  { nome: 'Lâmina de Koloss',   pericia: P, dano: '1d12', tipo: 'impactante', alcance: 'Corpo a corpo [+1,5]', tracos: 'Desajeitada [6], Perigosa, Mortal, Duas Mãos, Única', perito: 'perde Perigosa; dano 1d20', preco: 0, especial: true,
    nota: 'Só como recompensa.' },
  { nome: 'Bastão Sonoro',      pericia: L, dano: '1d4',  tipo: 'impactante', alcance: 'Corpo a corpo',        tracos: 'Frágil, Única',           perito: 'Mão Inábil', preco: 100, especial: true },

  // armas de fogo: só na era 2 (p.262)
  { nome: 'Granada de Fragmentação', pericia: L, dano: '2d4', tipo: 'afiado', alcance: 'Distância [6/18]', tracos: 'Explosão [1,5], Perigosa, Perfurante, Uso Único, Arremesso [6/18]', perito: 'perde Perigosa', preco: 75, era: 2 },
  { nome: 'Pistola de Bota',    pericia: L, dano: '1d4',  tipo: 'afiado', alcance: 'Distância [6/12]',   tracos: 'Discreta, Carregada [1], Perfurante', perito: 'Saque Rápido', preco: 125, era: 2 },
  { nome: 'Rifle de Caça',      pericia: L, dano: '1d8',  tipo: 'afiado', alcance: 'Distância [45/180]', tracos: 'Carregada [1], Perfurante, Duas Mãos', perito: 'Carregada [3]', preco: 400, era: 2 },
  { nome: 'Revólver',           pericia: L, dano: '1d6',  tipo: 'afiado', alcance: 'Distância [6/24]',   tracos: 'Carregada [6], Perfurante, Duas Mãos', perito: 'perde Duas Mãos', preco: 250, era: 2 },
  { nome: 'Pistola de Cano Curto', pericia: L, dano: '1d4', tipo: 'afiado', alcance: 'Distância [6/18]', tracos: 'Carregada [6], Perfurante', perito: 'Discreta, Mão Inábil', preco: 175, era: 2 },
  { nome: 'Granada de Concussão', pericia: P, dano: '2d6', tipo: 'impactante', alcance: 'Distância [6/18]', tracos: 'Explosão [3], Perigosa, Uso Único, Arremesso [6/18]', perito: 'perde Perigosa', preco: 50, era: 2 },
  { nome: 'Rifle de Ferrolho',  pericia: P, dano: '1d10', tipo: 'afiado', alcance: 'Distância [45/180]', tracos: 'Carregada [1], Perfurante, Duas Mãos', perito: 'distância [75/300]', preco: 600, era: 2 },
  { nome: 'Carabina',           pericia: P, dano: '1d8',  tipo: 'afiado', alcance: 'Distância [24/96]',  tracos: 'Carregada [4], Perfurante, Duas Mãos', perito: 'Carregada [8]', preco: 750, era: 2 },
  { nome: 'Canhão de Mão',      pericia: P, dano: '1d8',  tipo: 'afiado', alcance: 'Distância [6/24]',   tracos: 'Carregada [6], Perfurante, Duas Mãos', perito: 'perde Duas Mãos', preco: 300, era: 2 },
  { nome: 'Espingarda',         pericia: P, dano: '1d10', tipo: 'afiado', alcance: 'Distância [6/18]',   tracos: 'Perigosa, Carregada [2], Perfurante, Duas Mãos', perito: 'Explosão [1,5]', preco: 600, era: 2 },
];

export const ARMADURAS = [
  { nome: 'Uniforme',                   deflexao: 0, forca: 0, tracos: 'Apresentável',            preco: 20 },
  { nome: 'Capa de Bruma',              deflexao: 0, forca: 0, tracos: 'Única (só como recompensa)', preco: 0 },
  { nome: 'Armadura de Couro',          deflexao: 1, forca: 0, tracos: '—',                       preco: 30 },
  { nome: 'Casaco de Bruma',            deflexao: 1, forca: 0, tracos: 'Apresentável (era 2, só como recompensa)', preco: 0 },
  { nome: 'Placa Peitoral',             deflexao: 2, forca: 3, tracos: 'Desajeitada [3]',         preco: 50 },
  { nome: 'Placa Peitoral de Cerâmica', deflexao: 2, forca: 3, tracos: 'Desajeitada [3], Frágil', preco: 250 },
  { nome: 'Meia Armadura',              deflexao: 3, forca: 4, tracos: 'Desajeitada [4]',         preco: 200 },
  { nome: 'Meia Armadura de Madeira',   deflexao: 3, forca: 5, tracos: 'Desajeitada [5], Frágil', preco: 1000 },
];

const comuns = ARMAS.filter((a) => !a.especial && !a.era);
const leves = comuns.filter((a) => a.pericia === L).map((a) => a.nome);

/* Conjuntos iniciais (cap.7, p.254–256). Na era 2 a moeda vale 10 vezes. */
export const CONJUNTOS = {
  'Artesão':     { armas: { quantas: 1, opcoes: ['Martelo', ...leves] }, armadura: 'Armadura de Couro', marcos: '4d8' },
  'Fugitivo':    { armas: { quantas: 0, opcoes: [] }, armadura: '', marcos: '',
                   nota: 'Estalou cedo: ao pegar o talento-chave de Alomancia, já conclui "Treinar Seu Poder".' },
  'Submundo':    { armas: { quantas: 2, opcoes: leves }, armadura: 'Armadura de Couro', marcos: '1d20' },
  'Guardador':   { armas: { quantas: 0, opcoes: [] }, armadura: '', marcos: '',
                   nota: 'Começa com uma mente de metal.' },
  'Mercenário':  { armas: { quantas: 1, opcoes: comuns.map((a) => a.nome) }, armadura: 'Placa Peitoral', marcos: '2d6',
                   nota: 'Também vem com uniforme.' },
  'Nobre':       { armas: { quantas: 1, opcoes: leves }, armadura: '', marcos: '4d20', fixas: ['Bengala de Duelo'],
                   conexao: 'Patrono da sua casa nobre' },
  'Pesquisador': { armas: { quantas: 1, opcoes: ['Faca', 'Pistola de Bota'] }, armadura: 'Uniforme', marcos: '3d12',
                   especialidade: 'Literatura', nota: 'Faca na era 1, pistola de bota na era 2.' },
};

export const ESPECIALIDADES_UTILIDADE = [
  'Andar a Cavalo', 'Cuidado de Animais', 'Engenharia', 'Estratégia Militar', 'História',
  'Manufatura de Arma', 'Manufatura de Armadura', 'Manufatura de Equipamento', 'Religião',
  'Literatura', 'Submundo', 'Alta Sociedade', 'Vida Militar',
];

export const ANCESTRALIDADES = ['Humano', 'Kandra', 'Sangue de Koloss'];
