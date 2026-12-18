import { AppError } from './errors.js';

// Roteamento separado do Express para testar as regras HTTP sem banco externo.
export function createApi(service) {
  return async function dispatch(method, pathname, params = new URLSearchParams(), body = {}) {
    const parts = pathname.split('/').filter(Boolean);
    const [type, id] = parts;
    try {
      if (method === 'GET' && pathname === '/health') return { status: 200, body: { status: 'ok' } };
      if (method === 'GET' && pathname === '/resumo') return { status: 200, body: await service.summary() };
      if (parts.length > 2) throw new AppError(404, 'Rota não encontrada.');
      if (['pf','pj'].includes(type)) {
        if (method === 'GET' && (!id || id === 'filtrar')) return { status: 200, body: await service.listPeople(type, params.get('nome') || '') };
        if (method === 'GET') return { status: 200, body: await service.getPerson(type, id) };
        if (method === 'POST' && !id) return { status: 201, body: await service.savePerson(type, body) };
        if (method === 'PUT' && id) return { status: 200, body: await service.savePerson(type, body, id) };
        if (method === 'DELETE' && id) return { status: 200, body: await service.deletePerson(type, id) };
        throw new AppError(405, 'Método não permitido para esta rota.');
      }
      if (['enderecos','telefones'].includes(type)) {
        if (method === 'GET' && !id) return { status: 200, body: await service.listResources(type) };
        if (method === 'POST' && !id) return { status: 201, body: await service.saveResource(type, body) };
        if (method === 'PUT' && id) return { status: 200, body: await service.saveResource(type, body, id) };
        if (method === 'DELETE' && id) return { status: 200, body: await service.deleteResource(type, id) };
        throw new AppError(405, 'Método não permitido para esta rota.');
      }
      throw new AppError(404, 'Rota não encontrada.');
    } catch (error) {
      if (error.code === 11000) return { status: 409, body: { mensagem: 'Documento ou telefone já cadastrado.' } };
      if (error instanceof AppError) return { status: error.status, body: { mensagem: error.message, campos: error.fields } };
      console.error('Falha na API:', error.name, error.message);
      return { status: 500, body: { mensagem: 'Não foi possível concluir a operação. Tente novamente.' } };
    }
  };
}
