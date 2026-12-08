/* =========================================================================
   ia.js — fala com os modelos grátis, na ordem de MODELOS.
   Gemini é o principal; quando a cota grátis dele acaba (429), passa para o
   Groq. Quem respondeu volta junto, para a tela avisar que é a reserva.
   ========================================================================= */

const TEMPO_MAXIMO = 45_000;

/* Quanto texto cada provedor aguenta por pedido. O Groq grátis tem teto de
   ~8 mil tokens por minuto, então o pedido para ele vai mais enxuto. */
export const ORCAMENTO = { gemini: 30_000, groq: 15_000, falsa: 30_000 };

export function listaDeModelos(env) {
  if (env.IA_FALSA === '1') return [{ provedor: 'falsa', modelo: 'teste' }];
  return String(env.MODELOS || '')
    .split(',').map((s) => s.trim()).filter(Boolean)
    .map((s) => {
      const i = s.indexOf(':');
      return { provedor: s.slice(0, i), modelo: s.slice(i + 1) };
    })
    .filter((m) => (m.provedor === 'gemini' && env.GEMINI_API_KEY)
                || (m.provedor === 'groq' && env.GROQ_API_KEY));
}

class ErroDoModelo extends Error {
  constructor(mensagem, { cota = false } = {}) { super(mensagem); this.cota = cota; }
}

async function chamarGemini(env, modelo, sistema, usuario, temperatura = 0.9) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sistema }] },
      contents: [{ role: 'user', parts: [{ text: usuario }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: temperatura, maxOutputTokens: 6144 },
    }),
    signal: AbortSignal.timeout(TEMPO_MAXIMO),
  });
  if (!r.ok) {
    const corpo = (await r.text()).slice(0, 300);
    throw new ErroDoModelo(`gemini ${modelo}: HTTP ${r.status} ${corpo}`, { cota: r.status === 429 });
  }
  const dados = await r.json();
  const partes = dados.candidates?.[0]?.content?.parts || [];
  const texto = partes.filter((p) => !p.thought).map((p) => p.text || '').join('');
  if (!texto) throw new ErroDoModelo(`gemini ${modelo}: resposta vazia (${dados.candidates?.[0]?.finishReason || 'sem motivo'})`);
  return texto;
}

async function chamarGroq(env, modelo, sistema, usuario, temperatura = 0.9) {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model: modelo,
      messages: [{ role: 'system', content: sistema }, { role: 'user', content: usuario }],
      response_format: { type: 'json_object' },
      temperature: temperatura,
      max_tokens: 2500,
    }),
    signal: AbortSignal.timeout(TEMPO_MAXIMO),
  });
  if (!r.ok) {
    const corpo = (await r.text()).slice(0, 300);
    throw new ErroDoModelo(`groq ${modelo}: HTTP ${r.status} ${corpo}`, { cota: r.status === 429 });
  }
  const dados = await r.json();
  const texto = dados.choices?.[0]?.message?.content || '';
  if (!texto) throw new ErroDoModelo(`groq ${modelo}: resposta vazia`);
  return texto;
}

/* Modo de teste local (IA_FALSA=1): devolve um Mestre de mentira que pede um
   teste na primeira jogada e narra o resultado depois, sem gastar cota. */
function chamarFalsa(usuario) {
  if (/PERGUNTA DO JOGADOR:/.test(usuario)) return duvidaFalsa(usuario);
  if (/PERGUNTA PARA BUSCA:/.test(usuario)) return JSON.stringify({ termos: ['Inconsciente', 'Lesões', 'Alomancia de Aço'] });
  const nomes = [...usuario.matchAll(/^- (.+?) \(jogador/gm)].map((m) => m[1]);
  const temResultado = /RESULTADOS DOS TESTES PEDIDOS:\n- /.test(usuario);
  const inicio = /COMECE A CAMPANHA/.test(usuario);
  const alvo = nomes[0] || 'Alguém';
  return JSON.stringify({
    narracao: inicio
      ? `A grantormenta acabou de passar. A ponte de madeira range sob os pés de **${nomes.join('**, **') || 'vocês'}**. Ao longe, um cântico baixo vem do abismo.`
      : temResultado
        ? `O resultado decide a cena: ${alvo} percebe pegadas frescas na lama que levam ao abismo.`
        : `Um vulto se mexe entre as rochas. ${alvo}, você consegue ver o que é?`,
    testes: inicio || temResultado ? [] : [{ personagem: alvo, pericia: 'Percepção', cd: 13, trama: false, motivo: 'ver o vulto entre as rochas' }],
    efeitos: [],
    combate: null,
    cena: { lugar: 'Planícies Quebradas', situacao: 'Logo depois da grantormenta' },
    resumo: 'Teste local: o grupo está nas Planícies Quebradas depois de uma grantormenta.',
    aguardando: 'O que vocês fazem?',
  });
}

/* Tirador de dúvidas de mentira: responde citando o primeiro trecho. */
function duvidaFalsa(usuario) {
  const ids = [...usuario.matchAll(/^\[(\d+)\] /gm)].map((m) => Number(m[1]));
  if (!ids.length) return JSON.stringify({ achou: false, resposta: 'Não achei isso nos trechos dos livros.', sugestoes: ['Tente com o nome da regra'] });
  return JSON.stringify({
    achou: true,
    resposta: `Teste local: a regra está no trecho [${ids[0]}]${ids[1] ? ` e completa no [${ids[1]}]` : ''}.

Segundo parágrafo de teste, com **negrito**.`,
    sugestoes: ['E se eu estiver Exausto?'],
  });
}

/** Lê o JSON mesmo quando o modelo embrulha em ```json ... ```. */
export function lerJson(texto) {
  try { return JSON.parse(texto); } catch (e) { /* tenta recortar */ }
  const i = texto.indexOf('{');
  const f = texto.lastIndexOf('}');
  if (i >= 0 && f > i) return JSON.parse(texto.slice(i, f + 1));
  throw new Error('resposta sem JSON');
}

/**
 * Tenta cada modelo em ordem. `montar(orcamento)` devolve {sistema, usuario}
 * do tamanho certo para o provedor. `pausados` = { "gemini:modelo": ateMs }
 * evita bater de novo num modelo cuja cota acabou há pouco.
 */
export async function perguntarAoMestre(env, montar, pausados = {}, { temperatura = 0.9, valido = (j) => typeof j.narracao === 'string' && j.narracao.trim() } = {}) {
  const modelos = listaDeModelos(env);
  if (!modelos.length) throw new Error('sem-chaves');
  const erros = [];
  const agora = Date.now();
  let algumTentado = false;

  for (const m of modelos) {
    const nome = `${m.provedor}:${m.modelo}`;
    if ((pausados[nome] || 0) > agora) { erros.push(`${nome}: pausado (cota)`); continue; }
    algumTentado = true;
    const { sistema, usuario } = montar(ORCAMENTO[m.provedor] || 15_000);
    try {
      const texto = m.provedor === 'gemini' ? await chamarGemini(env, m.modelo, sistema, usuario, temperatura)
                  : m.provedor === 'groq'   ? await chamarGroq(env, m.modelo, sistema, usuario, temperatura)
                  : chamarFalsa(usuario);
      const json = lerJson(texto);
      if (!valido(json)) throw new Error('resposta fora do formato');
      return { json, provedor: m.provedor, modelo: m.modelo, erros };
    } catch (e) {
      erros.push(`${nome}: ${e.message}`);
      // cota acabou: deixa esse modelo de lado por 15 minutos
      if (e.cota) pausados[nome] = agora + 15 * 60_000;
    }
  }
  const err = new Error(algumTentado ? 'todos-falharam' : 'todos-pausados');
  err.erros = erros;
  throw err;
}
