import express from 'express';
import { fileURLToPath } from 'node:url';
import { createApi } from './api.js';

export function createApp(service, { origins = [], demo = false } = {}) {
  const app = express();
  const dispatch = createApi(service);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-store');
    const origin = req.headers.origin;
    if (origin && origins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use(express.json({ limit: '64kb' }));
  // Somente os arquivos compilados pelo Vite ficam disponíveis ao navegador.
  app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));
  app.get(['/', '/api'], (_req, res) => res.json({
    projeto: 'Cadastro de Pessoas',
    status: 'ok',
    demo,
    rotas: ['/api/health', '/api/resumo', '/api/pf', '/api/pj', '/api/enderecos', '/api/telefones'],
  }));
  const handle = async (req, res, pathname = req.path) => {
    if (['POST','PUT'].includes(req.method) && (!req.is('application/json') || !req.body || Array.isArray(req.body) || typeof req.body !== 'object')) return res.status(400).json({ mensagem: 'Envie um objeto JSON válido.' });
    const result = await dispatch(req.method, pathname, new URL(req.originalUrl, 'http://localhost').searchParams, req.body);
    if (pathname === '/resumo' && result.status === 200) result.body.modoDemo = demo;
    res.status(result.status).json(result.body);
  };
  app.use('/api', (req, res) => handle(req, res));
  // Compatibilidade com as rotas /pf e /pj do material do professor.
  app.use(['/pf','/pj'], (req, res) => {
    const url = new URL(req.originalUrl, 'http://localhost');
    return handle(req, res, url.pathname);
  });
  app.use((_req, res) => res.status(404).json({ mensagem: 'Rota não encontrada.' }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.too.large') return res.status(413).json({ mensagem: 'Requisição maior que o limite de 64 KB.' });
    if (error instanceof SyntaxError) return res.status(400).json({ mensagem: 'JSON malformado.' });
    console.error(error.name, error.message);
    res.status(500).json({ mensagem: 'Erro interno do servidor.' });
  });
  return app;
}
