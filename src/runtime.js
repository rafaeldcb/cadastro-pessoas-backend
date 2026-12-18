import { fileURLToPath } from 'node:url';
import { createJsonStore } from './store.js';
import { createService } from './service.js';
import { seedExamples } from './seed-data.js';

export function allowedOrigins(env) {
  const local = 'http://localhost:5173,http://127.0.0.1:5173';
  return (env.CORS_ORIGINS || local).split(',').map(value => {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' ||
        url.search || url.hash || url.username || url.password) {
      throw new Error('CORS_ORIGINS deve conter a origem do site, sem caminhos ou parâmetros.');
    }
    return url.origin;
  });
}

export async function openStore(env = process.env) {
  if (env.MODO_DEMO === 'true') {
    if (env.MONGO_URI) throw new Error('Escolha MODO_DEMO=true ou MONGO_URI. Use apenas um deles.');
    const store = await createJsonStore();
    store.mode = 'demonstração em memória';
    await seedExamples(createService(store));
    return store;
  }
  if (env.MONGO_URI) {
    const { createMongoStore } = await import('./mongo-store.js');
    return createMongoStore(env.MONGO_URI);
  }
  if (env.NODE_ENV === 'production' || env.RENDER === 'true') {
    throw new Error('Configure MONGO_URI ou ative explicitamente MODO_DEMO=true para dados fictícios.');
  }
  return createJsonStore(fileURLToPath(new URL('../data/database.json', import.meta.url)));
}
