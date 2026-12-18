import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedOrigins, openStore } from '../src/runtime.js';
import { createService } from '../src/service.js';
import { createApi } from '../src/api.js';

test('produção não grava no disco efêmero por engano', async () => {
  await assert.rejects(openStore({ NODE_ENV: 'production' }), /MONGO_URI/);
  await assert.rejects(openStore({ RENDER: 'true' }), /MODO_DEMO/);
  await assert.rejects(openStore({ MONGO_URI: 'dummy', MODO_DEMO: 'true' }), /apenas um/);
});

test('a origem do site aceita a barra final e rejeita caminhos', () => {
  assert.deepEqual(allowedOrigins({ CORS_ORIGINS: 'https://exemplo.vercel.app/' }), ['https://exemplo.vercel.app']);
  assert.throws(() => allowedOrigins({ CORS_ORIGINS: 'https://exemplo.vercel.app/api' }));
});

test('modo de demonstração restaura os exemplos somente ao reiniciar', async () => {
  const env = { NODE_ENV: 'production', MODO_DEMO: 'true' };
  const first = await openStore(env);
  const api = createApi(createService(first));
  const initial = (await api('GET', '/pf')).body;
  assert.equal(initial.length, 2);
  assert.equal((await api('GET', '/pj')).body.length, 2);
  assert.equal((await api('DELETE', '/pf/' + initial[0]._id)).status, 200);
  assert.equal((await api('GET', '/pf')).body.length, 1);
  await first.close();
  const next = await openStore(env);
  assert.equal((await createService(next).summary()).pf, 2);
  await next.close();
});
