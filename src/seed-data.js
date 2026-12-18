import { createService } from './service.js';

// Dados fictícios. Cada par de PF e PJ compartilha um endereço e um telefone.
const address = { cep: '72405000', logradouro: 'Quadra de demonstração, 10', bairro: 'Setor Central', cidade: 'Brasília', uf: 'DF', regiao: 'Centro-Oeste' };
const phone = { ddd: '61', numero: '30000000' };
const secondAddress = { cep: '72800000', logradouro: 'Rua do Exemplo, 42', bairro: 'Centro', cidade: 'Luziânia', uf: 'GO', regiao: 'Centro-Oeste' };
const secondPhone = { ddd: '61', numero: '30000001' };
export const examples = {
  pf: [
    { nome: 'Ana Exemplo', email: 'ana@example.com', cpf: '52998224725', endereco: address, telefones: [phone], titulo: { numero: '100000000001', zona: '001', secao: '010' } },
    { nome: 'Bruno Demonstração', email: 'bruno@example.com', cpf: '11144477735', endereco: secondAddress, telefones: [secondPhone], titulo: { numero: '100000000002', zona: '001', secao: '020' } },
  ],
  pj: [
    { nome: 'Horizonte Exemplo Ltda.', email: 'horizonte@example.com', cnpj: '11222333000181', endereco: address, telefones: [phone], ie: { numero: 'DEMO001', estado: 'DF', dataRegistro: '2025-01-10' } },
    { nome: 'Oficina Demonstração Ltda.', email: 'oficina@example.com', cnpj: '11444777000161', endereco: secondAddress, telefones: [secondPhone], ie: { numero: 'DEMO002', estado: 'GO', dataRegistro: '2025-02-20' } },
  ],
};

// Não recria dados excluídos ao reiniciar o servidor com o mesmo arquivo.
export async function prepareService(store) {
  const service = createService(store);
  if (store.fresh) await seedExamples(service);
  return service;
}

export async function seedExamples(service) {
  let created = 0;
  for (const kind of ['pf','pj']) {
    const existing = await service.listPeople(kind);
    const key = kind === 'pf' ? 'cpf' : 'cnpj';
    for (const example of examples[kind]) {
      if (!existing.some((p) => p[key] === example[key])) { await service.savePerson(kind, example); created++; }
    }
  }
  return created;
}
