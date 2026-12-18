import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname } from 'node:path';

export const COLLECTIONS = ['pf','pj','enderecos','telefones','titulos','inscricoes'];
export const emptyDatabase = () => Object.fromEntries(COLLECTIONS.map((key) => [key, []]));

// Cada alteracao trabalha em uma copia. Erros descartam TODA a alteracao.
// A fila impede que duas requisicoes sobrescrevam o mesmo arquivo local.
export async function createJsonStore(file) {
  let state = emptyDatabase();
  let fresh = false;
  if (file) {
    try { state = JSON.parse(await readFile(file, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      fresh = true;
    }
  }
  for (const key of COLLECTIONS) if (!Array.isArray(state[key])) throw new Error(`Coleção inválida: ${key}`);
  let queue = Promise.resolve();
  return {
    get fresh() { return fresh; },
    mode: file ? 'arquivo local' : 'memoria de testes',
    async read() { await queue; return structuredClone(state); },
    async transaction(action) {
      const task = queue.then(async () => {
        const draft = structuredClone(state);
        const result = await action(draft);
        if (file) {
          await mkdir(dirname(file), { recursive: true });
          const temp = `${file}.tmp`;
          await writeFile(temp, JSON.stringify(draft, null, 2), 'utf8');
          await rename(temp, file);
        }
        state = draft;
        fresh = false;
        return structuredClone(result);
      });
      queue = task.catch(() => {});
      return task;
    },
    async close() { await queue; },
  };
}
