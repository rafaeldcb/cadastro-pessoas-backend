import { randomBytes } from 'node:crypto';
import { AppError } from './errors.js';
import { validateAddress, validatePhone, validatePerson } from './validation.js';

const newId = () => randomBytes(12).toString('hex');
export function checkId(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) throw new AppError(400, 'Identificador inválido.');
  return id;
}
const get = (db, type, id) => {
  checkId(id);
  const value = db[type].find((item) => item._id === id);
  if (!value) throw new AppError(404, 'Registro não encontrado.');
  return value;
};
const fold = (value) => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const resourceValidators = { enderecos: validateAddress, telefones: validatePhone };

function populate(db, kind, person) {
  const key = kind === 'pf' ? 'titulo' : 'ie';
  return {
    ...person,
    endereco: db.enderecos.find((item) => item._id === person.endereco),
    telefones: person.telefones.map((id) => db.telefones.find((item) => item._id === id)),
    [key]: db[kind === 'pf' ? 'titulos' : 'inscricoes'].find((item) => item._id === person[key]),
  };
}
function references(db, type, id) {
  return ['pf', 'pj'].flatMap((kind) => db[kind].filter((p) => type === 'enderecos' ? p.endereco === id : p.telefones.includes(id)).map((p) => ({ _id: p._id, nome: p.nome, tipo: kind })));
}
function resolveResource(db, type, input) {
  if (typeof input === 'string' || input?._id) return get(db, type, typeof input === 'string' ? input : input._id)._id;
  let value;
  try { value = resourceValidators[type](input); }
  catch (error) {
    if (error.fields) error.fields = Object.fromEntries(Object.entries(error.fields).map(([key, msg]) => [`${type === 'enderecos' ? 'endereco' : 'telefone'}.${key}`, msg]));
    throw error;
  }
  const match = db[type].find((item) => Object.keys(value).every((key) => item[key] === value[key]));
  if (match) return match._id;
  const record = { _id: newId(), ...value };
  db[type].push(record);
  return record._id;
}

export function createService(store) {
  return {
    async listPeople(kind, query = '') {
      const db = await store.read();
      const term = fold(query);
      return db[kind].filter((p) => fold(p.nome).includes(term) || p[kind === 'pf' ? 'cpf' : 'cnpj'].includes(String(query).replace(/[.\-/]/g, '').toUpperCase()))
        .sort((a,b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((p) => populate(db, kind, p));
    },
    async getPerson(kind, id) { const db = await store.read(); return populate(db, kind, get(db, kind, id)); },
    async savePerson(kind, input, id) {
      return store.transaction((db) => {
        const previous = id ? get(db, kind, id) : null;
        const person = validatePerson(kind, input);
        const identity = kind === 'pf' ? 'cpf' : 'cnpj';
        if (db[kind].some((p) => p[identity] === person[identity] && p._id !== id)) throw new AppError(409, 'Já existe uma pessoa com esse documento.', { [identity]: 'Documento já cadastrado.' });
        if (!Array.isArray(input.telefones) || input.telefones.length < 1 || input.telefones.length > 5) throw new AppError(400, 'Informe de 1 a 5 telefones.', { telefones: 'Adicione ao menos um telefone.' });
        const key = kind === 'pf' ? 'titulo' : 'ie';
        const collection = kind === 'pf' ? 'titulos' : 'inscricoes';
        const doc = person[key];
        if (db[collection].some((item) => item._id !== previous?.[key] && item.numero === doc.numero && (kind === 'pf' || item.estado === doc.estado))) throw new AppError(409, 'Esse documento exclusivo já está vinculado a outra pessoa.', { [`${key}.numero`]: 'Documento já utilizado.' });
        const exclusive = { _id: previous?.[key] || newId(), ...doc };
        const docIndex = db[collection].findIndex((item) => item._id === exclusive._id);
        if (docIndex < 0) db[collection].push(exclusive); else db[collection][docIndex] = exclusive;
        const now = new Date().toISOString();
        const record = {
          ...person, _id: id || newId(),
          endereco: resolveResource(db, 'enderecos', input.endereco),
          telefones: [...new Set(input.telefones.map((phone) => resolveResource(db, 'telefones', phone)))],
          [key]: exclusive._id, createdAt: previous?.createdAt || now, updatedAt: now,
        };
        const index = db[kind].findIndex((p) => p._id === id);
        if (index < 0) db[kind].push(record); else db[kind][index] = record;
        return populate(db, kind, record);
      });
    },
    async deletePerson(kind, id) {
      return store.transaction((db) => {
        const person = get(db, kind, id);
        db[kind] = db[kind].filter((p) => p._id !== id);
        const collection = kind === 'pf' ? 'titulos' : 'inscricoes';
        const key = kind === 'pf' ? 'titulo' : 'ie';
        db[collection] = db[collection].filter((doc) => doc._id !== person[key]);
        // Endereco e telefones podem pertencer a outras pessoas: permanecem.
        return { mensagem: 'Cadastro excluído.' };
      });
    },
    async listResources(type) {
      const db = await store.read();
      return db[type].map((item) => ({ ...item, pessoas: references(db, type, item._id) }));
    },
    async saveResource(type, input, id) {
      return store.transaction((db) => {
        if (id) get(db, type, id);
        const value = resourceValidators[type](input);
        if (type === 'telefones' && db.telefones.some((p) => p._id !== id && p.ddd === value.ddd && p.numero === value.numero)) throw new AppError(409, 'Esse telefone já está cadastrado. Selecione o existente.');
        const record = { _id: id || newId(), ...value };
        const index = db[type].findIndex((item) => item._id === id);
        if (index < 0) db[type].push(record); else db[type][index] = record;
        return record;
      });
    },
    async deleteResource(type, id) {
      return store.transaction((db) => {
        get(db, type, id);
        if (references(db, type, id).length) throw new AppError(409, 'Este contato está vinculado a pessoas. Remova os vínculos antes de excluí-lo.');
        db[type] = db[type].filter((item) => item._id !== id);
        return { mensagem: 'Contato excluído.' };
      });
    },
    async summary() {
      const db = await store.read();
      return { pf: db.pf.length, pj: db.pj.length, enderecos: db.enderecos.length, telefones: db.telefones.length, armazenamento: store.mode };
    },
  };
}
