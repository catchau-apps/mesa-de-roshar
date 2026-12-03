# Mestre virtual — servidor

Servidor grátis (Cloudflare Workers) que guarda as mesas e chama a IA.
O site fala com ele pela aba **Mestre**.

## Como funciona

- Cada mesa tem um código (ex.: `K7QMP`). Todos que entram com o código veem a
  mesma história ao vivo.
- O jogador escreve a ação. Quando todos que estão na mesa agiram, ou alguém toca
  em "Mestre, continue sem esperar", o servidor chama a IA.
- A IA responde em JSON: narração, testes pedidos, dano/foco/condição nos
  personagens, inimigos do combate, cena e resumo da campanha.
- Os testes são rolados no aparelho do jogador, com a ficha dele.
- **Regras dos livros:** quem busca é o aparelho do jogador, no pacote que ele já
  abriu com a senha. Junto com a ação vão no máximo 3 trechos curtos. O servidor
  não guarda texto dos livros.
- **IA:** tenta o Gemini Flash primeiro, depois o Flash-Lite, depois o Groq
  (gpt-oss-120b e Llama 3.3 70B). Quando a cota grátis de um acaba (erro 429),
  ele fica 15 minutos de lado. A ordem está em `MODELOS`, no `wrangler.toml`.
- **Freios:** até 300 respostas por mesa por dia (`LIMITE_DIARIO`) e uma
  resposta por vez. Só entra quem tem a senha da mesa, conferida pela
  `CHAVE_MESA`, um hash da senha.

> No plano grátis, o Google pode usar o que é enviado ao Gemini para melhorar os
> produtos dele. Isso inclui as ações e os trechos de regra.
> O Groq não tem essa cláusula no plano grátis (conferir nos termos se isso
> importar).

## Pôr no ar (uma vez)

Na pasta do projeto (`D:\Claude\Apps\guerra-das-tempestades`), no PowerShell:

1. **Chave do Gemini:** em https://aistudio.google.com, toque em "Get API key"
   e depois em "Create API key". Use a conta Google que quiser; não pede cartão.
2. **Chave do Groq:** em https://console.groq.com/keys, toque em
   "Create API Key". Não pede cartão.
3. **Publicar o servidor** (a conta Cloudflare da Catchau já está ligada ao
   wrangler):
   ```
   npx wrangler deploy -c mestre/wrangler.toml
   ```
4. **Guardar as chaves no servidor.** Cada comando pede para colar a chave, e
   ela não aparece na tela:
   ```
   npx wrangler secret put GEMINI_API_KEY -c mestre/wrangler.toml
   npx wrangler secret put GROQ_API_KEY -c mestre/wrangler.toml
   node ferramentas/chave_do_mestre.mjs "D:\Claude\Chaves\mesa-de-roshar-senha-da-mesa.txt" | npx wrangler secret put CHAVE_MESA -c mestre/wrangler.toml
   ```
5. **Conferir:** abra https://mesa-roshar-mestre.catchau-apps.workers.dev/saude
   e confira se aparecem `"gemini":true`, `"groq":true` e `"senha":true`.

**Trocou a senha da mesa?** Rode de novo a linha da `CHAVE_MESA`.

## Testar no PC sem gastar cota

O arquivo `mestre/.dev.vars` não vai para o Git. Ele liga uma IA de mentira
(`IA_FALSA=1`) e uma chave para a senha `teste`:

```
npx wrangler dev -c mestre/wrangler.toml --port 8787 --ip 127.0.0.1
python -m http.server 8765 --bind 127.0.0.1
```

Abra `http://127.0.0.1:8765/app.html#mestre`. Em `localhost` o site procura o
servidor em `ws://127.0.0.1:8787` sozinho. Para ter um segundo jogador, abra
`http://localhost:8765`: é outra origem, então é outro aparelho para o site.
