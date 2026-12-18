import { openStore } from './server.js';
import { createService } from './service.js';
import { seedExamples } from './seed-data.js';

const store = await openStore();
try {
  const created = await seedExamples(createService(store));
  console.log(`${created} cadastros fictícios adicionados. Registros existentes foram preservados.`);
} finally { await store.close(); }
