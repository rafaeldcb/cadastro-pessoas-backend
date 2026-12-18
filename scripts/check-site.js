import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createService } from '../src/service.js';
import { openStore } from '../src/runtime.js';

// O teste usa sua própria base temporária e não altera os dados da hospedagem.
const store = await openStore({ MODO_DEMO: 'true' });
const server = createApp(createService(store), { demo: true }).listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const root = 'http://127.0.0.1:' + server.address().port;
  const page = await fetch(root);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /id="root"/);
  const js = html.match(/src="(\/assets\/[^"]+\.js)"/);
  assert.ok(js);
  assert.equal((await fetch(root + js[1])).status, 200);
  const api = async path => {
    const res = await fetch(root + '/api' + path);
    assert.equal(res.status, 200);
    return res.json();
  };
  assert.equal((await api('/health')).status, 'ok');
  assert.equal((await api('/resumo')).modoDemo, true);
  for (const name of ['pf', 'pj', 'enderecos', 'telefones']) {
    assert.equal((await api('/' + name)).length, 2);
  }
  console.log('Interface, arquivo JavaScript e API disponíveis no mesmo servidor.');
} finally {
  server.close();
  await store.close();
}
