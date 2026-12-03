// Gera a CHAVE_MESA do servidor do Mestre a partir da senha da mesa, sem
// mostrar a senha. Uso (na pasta do projeto):
//   node ferramentas/chave_do_mestre.mjs "caminho/do/arquivo-da-senha.txt" | npx wrangler secret put CHAVE_MESA -c mestre/wrangler.toml
// A conta é a mesma do site: minúsculas, sem acento, sem espaço nas pontas.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const arquivo = process.argv[2];
if (!arquivo) {
  console.error('Passe o caminho do arquivo com a senha da mesa.');
  process.exit(1);
}
const senha = readFileSync(arquivo, 'utf8').split(/\r?\n/).find((l) => l.trim()) || '';
const normal = senha.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
if (!normal) {
  console.error('O arquivo está vazio.');
  process.exit(1);
}
process.stdout.write(createHash('sha256').update('mesa-roshar-mestre:' + normal).digest('hex'));
