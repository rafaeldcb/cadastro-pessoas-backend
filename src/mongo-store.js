import mongoose from 'mongoose';
import { COLLECTIONS } from './store.js';

// Referencias sao IDs hexadecimais estaveis. Cada entidade tem sua colecao.
// Atlas fornece replica set e permite salvar pessoa + relacionamentos atomicamente.
export async function createMongoStore(uri) {
  const connection = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10000 }).asPromise();
  const db = connection.db;
  for (const [collection, key] of [['pf','cpf'], ['pj','cnpj'], ['titulos','numero']]) {
    await db.collection(collection).createIndex({ [key]: 1 }, { unique: true });
  }
  await db.collection('inscricoes').createIndex({ estado: 1, numero: 1 }, { unique: true });
  await db.collection('telefones').createIndex({ ddd: 1, numero: 1 }, { unique: true });

  async function read(session) {
    const state = {};
    // Operacoes na mesma sessao transacional sao sequenciais.
    for (const name of COLLECTIONS) state[name] = await db.collection(name).find({}, { session }).toArray();
    return state;
  }
  return {
    mode: 'MongoDB',
    read: () => read(),
    async transaction(action) {
      const session = await connection.startSession();
      try {
        return await session.withTransaction(async () => {
          const before = await read(session);
          const after = structuredClone(before);
          const result = await action(after);
          for (const name of COLLECTIONS) {
            const old = new Map(before[name].map((item) => [item._id, item]));
            const current = new Set(after[name].map((item) => item._id));
            for (const item of after[name]) {
              if (JSON.stringify(old.get(item._id)) !== JSON.stringify(item)) {
                await db.collection(name).replaceOne({ _id: item._id }, item, { upsert: true, session });
              }
            }
            for (const id of old.keys()) if (!current.has(id)) await db.collection(name).deleteOne({ _id: id }, { session });
          }
          return result;
        });
      } finally { await session.endSession(); }
    },
    close: () => connection.close(),
  };
}
