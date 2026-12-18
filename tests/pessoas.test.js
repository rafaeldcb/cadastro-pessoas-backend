import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createJsonStore } from '../src/store.js';
import { createService } from '../src/service.js';
import { createApi } from '../src/api.js';
import { examples, prepareService, seedExamples } from '../src/seed-data.js';
import { isCPF, isCNPJ } from '../src/validation.js';

async function fixture() {
  const store = await createJsonStore();
  const service = createService(store);
  return { store, service, api: createApi(service) };
}
const payload = (kind, index = 0) => structuredClone(examples[kind][index]);

test('CRUD completo de PF: criar, ler, filtrar, atualizar e excluir', async () => {
  const { api, store } = await fixture();
  const created = await api('POST', '/pf', undefined, payload('pf'));
  assert.equal(created.status, 201);
  const p = created.body;
  assert.match(p._id, /^[a-f0-9]{24}$/);
  assert.equal(p.endereco.cidade, 'Brasília');
  assert.equal(p.telefones[0].numero, '30000000');
  assert.equal(p.titulo.numero, '100000000001');
  assert.equal((await api('GET', `/pf/${p._id}`)).body.nome, p.nome);
  assert.equal((await api('GET', '/pf/filtrar', new URLSearchParams('nome=ANA'))).body.length, 1);
  const updated = await api('PUT', `/pf/${p._id}`, undefined, { ...p, nome: 'Ana Atualizada' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.nome, 'Ana Atualizada');
  assert.equal(updated.body.createdAt, p.createdAt);
  assert.equal((await api('DELETE', `/pf/${p._id}`)).status, 200);
  const db = await store.read();
  assert.equal(db.pf.length, 0);
  assert.equal(db.titulos.length, 0);
  assert.equal(db.enderecos.length, 1);
  assert.equal(db.telefones.length, 1);
});

test('CRUD completo de PJ com inscricao estadual', async () => {
  const { api, store } = await fixture();
  const created = await api('POST', '/pj', undefined, payload('pj'));
  assert.equal(created.status, 201);
  const p = created.body;
  assert.equal(p.ie.estado, 'DF');
  assert.equal((await api('GET', `/pj/${p._id}`)).body.cnpj, p.cnpj);
  assert.equal((await api('GET', '/pj/filtrar', new URLSearchParams('nome=horizonte'))).body.length, 1);
  assert.equal((await api('PUT', `/pj/${p._id}`, undefined, { ...p, nome: 'Empresa Atualizada' })).body.nome, 'Empresa Atualizada');
  assert.equal((await api('DELETE', `/pj/${p._id}`)).status, 200);
  assert.equal((await store.read()).inscricoes.length, 0);
});

test('duas PFs e duas PJs compartilham de fato os mesmos IDs de endereco e telefone', async () => {
  const { service, store } = await fixture();
  assert.equal(await seedExamples(service), 4);
  const db = await store.read();
  assert.equal(db.pf.length, 2);
  assert.equal(db.pj.length, 2);
  assert.equal(db.enderecos.length, 2);
  assert.equal(db.telefones.length, 2);
  for (const [i, pf] of db.pf.entries()) {
    assert.equal(pf.endereco, db.pj[i].endereco);
    assert.deepEqual(pf.telefones, db.pj[i].telefones);
  }
  for (const type of ['enderecos', 'telefones']) {
    const resources = await service.listResources(type);
    assert.deepEqual(resources.map(item => item.pessoas.length), [2, 2]);
  }
});

test('primeiro acesso cria exemplos uma só vez, inclusive após excluir todas as PFs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pc3-test-'));
  try {
    const file = join(dir, 'cadastros.json');
    const first = await createJsonStore(file);
    const service = await prepareService(first);
    assert.equal((await service.summary()).pf, 2);
    for (const pf of await service.listPeople('pf')) await service.deletePerson('pf', pf._id);
    await first.close();
    const reopened = await createJsonStore(file);
    const restored = await prepareService(reopened);
    assert.equal((await restored.summary()).pf, 0);
    assert.equal((await restored.summary()).pj, 2);
    await reopened.close();
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('seed e idempotente e preserva registros anteriores', async () => {
  const { service } = await fixture();
  assert.equal(await seedExamples(service), 4);
  assert.equal(await seedExamples(service), 0);
  assert.equal((await service.summary()).pf, 2);
});

test('referencias por string e objeto _id sao aceitas', async () => {
  const { service } = await fixture();
  const first = await service.savePerson('pf', payload('pf'));
  const data = { ...payload('pj'), endereco: first.endereco._id, telefones: [{ _id: first.telefones[0]._id }] };
  const second = await service.savePerson('pj', data);
  assert.equal(second.endereco._id, first.endereco._id);
  assert.equal(second.telefones[0]._id, first.telefones[0]._id);
});

test('falha de validacao de telefone reverte tambem titulo e endereco', async () => {
  const { api, store } = await fixture();
  const data = payload('pf'); data.telefones[0].numero = '1';
  const result = await api('POST', '/pf', undefined, data);
  assert.equal(result.status, 400);
  assert.ok(result.body.campos['telefone.numero']);
  for (const records of Object.values(await store.read())) assert.equal(records.length, 0);
});

test('CPF e CNPJ duplicados retornam 409 sem criar entidades orfas', async () => {
  for (const kind of ['pf','pj']) {
    const { api, store } = await fixture();
    const data = payload(kind);
    await api('POST', `/${kind}`, undefined, data);
    const before = await store.read();
    assert.equal((await api('POST', `/${kind}`, undefined, data)).status, 409);
    assert.deepEqual(await store.read(), before);
  }
});

test('titulo exclusivo nao pode ser compartilhado entre PFs', async () => {
  const { api } = await fixture();
  await api('POST', '/pf', undefined, payload('pf'));
  const second = payload('pf', 1); second.titulo = payload('pf').titulo;
  assert.equal((await api('POST', '/pf', undefined, second)).status, 409);
});

test('inscricao estadual exclusiva considera numero e UF', async () => {
  const { api } = await fixture();
  await api('POST', '/pj', undefined, payload('pj'));
  const second = payload('pj', 1); second.ie = payload('pj').ie;
  assert.equal((await api('POST', '/pj', undefined, second)).status, 409);
  second.ie.estado = 'GO';
  assert.equal((await api('POST', '/pj', undefined, second)).status, 201);
});

test('excluir PF nao apaga contatos da PJ e remove apenas seu documento exclusivo', async () => {
  const { service } = await fixture();
  const pf = await service.savePerson('pf', payload('pf'));
  const pj = await service.savePerson('pj', { ...payload('pj'), endereco: pf.endereco._id, telefones: [pf.telefones[0]._id] });
  await service.deletePerson('pf', pf._id);
  const remaining = await service.getPerson('pj', pj._id);
  assert.equal(remaining.endereco.cidade, 'Brasília');
  assert.equal(remaining.telefones.length, 1);
  assert.equal(remaining.ie.numero, 'DEMO001');
});

test('CRUD de enderecos: alteracao reflete nos vinculados e exclusao vinculada e bloqueada', async () => {
  const { api } = await fixture();
  const created = await api('POST', '/enderecos', undefined, payload('pf').endereco);
  assert.equal(created.status, 201);
  const id = created.body._id;
  const person = await api('POST', '/pf', undefined, { ...payload('pf'), endereco: id });
  assert.equal((await api('PUT', `/enderecos/${id}`, undefined, { ...created.body, cidade: 'Gama' })).status, 200);
  assert.equal((await api('GET', `/pf/${person.body._id}`)).body.endereco.cidade, 'Gama');
  assert.equal((await api('DELETE', `/enderecos/${id}`)).status, 409);
  await api('DELETE', `/pf/${person.body._id}`);
  assert.equal((await api('DELETE', `/enderecos/${id}`)).status, 200);
});

test('CRUD de telefones: evita duplicacao, edita e exclui contato sem vinculos', async () => {
  const { api } = await fixture();
  const created = await api('POST', '/telefones', undefined, { ddd: '61', numero: '999999999' });
  assert.equal(created.status, 201);
  assert.equal((await api('POST', '/telefones', undefined, created.body)).status, 409);
  const id = created.body._id;
  assert.equal((await api('PUT', `/telefones/${id}`, undefined, { ...created.body, ddd: '62' })).body.ddd, '62');
  assert.equal((await api('DELETE', `/telefones/${id}`)).status, 200);
});

test('nao permite excluir telefone vinculado', async () => {
  const { service, api } = await fixture();
  const person = await service.savePerson('pf', payload('pf'));
  assert.equal((await api('DELETE', `/telefones/${person.telefones[0]._id}`)).status, 409);
});

test('trocar endereco em uma PF nao altera a PJ que usa o endereco anterior', async () => {
  const { service } = await fixture();
  const pf = await service.savePerson('pf', payload('pf'));
  const pj = await service.savePerson('pj', payload('pj'));
  const updated = await service.savePerson('pf', { ...pf, endereco: { ...payload('pf').endereco, cidade: 'Goiânia', uf: 'GO' } }, pf._id);
  assert.notEqual(updated.endereco._id, pj.endereco._id);
  assert.equal((await service.getPerson('pj', pj._id)).endereco.uf, 'DF');
});

test('IDs e referencias inexistentes retornam erro sem criar contatos', async () => {
  const { api, store } = await fixture();
  assert.equal((await api('GET', '/pf/invalido')).status, 400);
  assert.equal((await api('GET', '/pf/aaaaaaaaaaaaaaaaaaaaaaaa')).status, 404);
  const data = { ...payload('pf'), endereco: 'aaaaaaaaaaaaaaaaaaaaaaaa' };
  assert.equal((await api('POST', '/pf', undefined, data)).status, 404);
  for (const records of Object.values(await store.read())) assert.equal(records.length, 0);
});

test('telefones repetidos em uma pessoa sao deduplicados', async () => {
  const { service } = await fixture();
  const data = payload('pf'); data.telefones.push({ ...data.telefones[0] });
  assert.equal((await service.savePerson('pf', data)).telefones.length, 1);
});

test('filtro e literal, ignora acentos e aceita CPF com mascara', async () => {
  const { service } = await fixture();
  await seedExamples(service);
  assert.equal((await service.listPeople('pf', 'demonstracao')).length, 1);
  assert.equal((await service.listPeople('pf', '.*')).length, 0);
  assert.equal((await service.listPeople('pf', '529.982.247-25')).length, 1);
});

test('campos obrigatorios, UF e datas sao validados', async () => {
  const { api } = await fixture();
  const invalid = payload('pj'); invalid.ie.dataRegistro = '2025-02-30';
  assert.equal((await api('POST', '/pj', undefined, invalid)).status, 400);
  invalid.ie.dataRegistro = '2025-02-28'; invalid.endereco.uf = 'XX';
  assert.equal((await api('POST', '/pj', undefined, invalid)).status, 400);
  assert.equal((await api('POST', '/pf', undefined, {})).status, 400);
  invalid.endereco.uf = 'DF'; invalid.telefones = [];
  assert.equal((await api('POST', '/pj', undefined, invalid)).status, 400);
});

test('validacao de CPF e CNPJ verifica DVs numericos e alfanumericos', () => {
  assert.ok(isCPF('529.982.247-25'));
  assert.ok(isCPF('11144477735'));
  assert.ok(!isCPF('11111111111'));
  assert.ok(!isCPF('52998224726'));
  assert.ok(isCNPJ('11.222.333/0001-81'));
  assert.ok(isCNPJ('12.ABC.345/01DE-35'));
  assert.ok(!isCNPJ('12.ABC.345/01DE-36'));
  assert.ok(!isCNPJ('00000000000000'));
});

test('fila de escrita preserva alteracoes concorrentes e rejeita CPF duplicado', async () => {
  const { service } = await fixture();
  const results = await Promise.allSettled([service.savePerson('pf', payload('pf')), service.savePerson('pf', payload('pf')), service.savePerson('pf', payload('pf', 1))]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2);
  assert.equal((await service.listPeople('pf')).length, 2);
});

test('persistencia local sobrevive a reabertura do armazenamento', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'pessoas-test-'));
  try {
    const path = join(folder, 'database.json');
    const store = await createJsonStore(path);
    await createService(store).savePerson('pf', payload('pf'));
    await store.close();
    const reopened = await createJsonStore(path);
    assert.equal((await createService(reopened).listPeople('pf'))[0].nome, 'Ana Exemplo');
    await reopened.close();
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('rotas inexistentes e metodos incorretos nao alteram dados', async () => {
  const { api } = await fixture();
  assert.equal((await api('GET', '/health')).body.status, 'ok');
  assert.equal((await api('GET', '/desconhecida')).status, 404);
  assert.equal((await api('GET', '/pf/um/dois')).status, 404);
  assert.equal((await api('PATCH', '/pf')).status, 405);
});
