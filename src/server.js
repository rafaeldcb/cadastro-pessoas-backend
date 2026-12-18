import { fileURLToPath, pathToFileURL } from 'node:url';
import { openStore, allowedOrigins } from './runtime.js';
import { prepareService } from './seed-data.js';
import { createApp } from './app.js';

try { process.loadEnvFile?.(fileURLToPath(new URL('../.env', import.meta.url))); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

export { openStore };

export async function startServer() {
  const origins = allowedOrigins(process.env);
  const store = await openStore();
  const service = await prepareService(store);
  const app = createApp(service, { origins, demo: process.env.MODO_DEMO === 'true' });
  const port = Number(process.env.PORT || 3001);
  const host = process.env.PORT || process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(port, host, () => resolve(listener));
    listener.once('error', reject);
  });
  console.log(`API: http://${host}:${port}/api | armazenamento: ${store.mode}`);
  server.once('close', () => store.close());
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = await startServer();
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close());
}
