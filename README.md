# API de Cadastro de Pessoas

Back-end em JavaScript, Node.js e Express para o [front-end em React](https://github.com/rafaeldcb/cadastro-pessoas-frontend) de Programação de Computadores III.

Cada pessoa física tem CPF e título de eleitor. Cada pessoa jurídica tem CNPJ e inscrição estadual. As duas categorias podem referenciar o mesmo endereço e os mesmos telefones. Editar um contato compartilhado altera a consulta de todos os seus vínculos. A exclusão de um contato ainda em uso retorna HTTP 409.

## Execução local

Com Node.js 22, execute `npm install`, depois `npm start`. Abra [a API local](http://localhost:3001/api). Sem variáveis de produção, o projeto usa um arquivo local ignorado pelo Git e cria exemplos na primeira execução. Para verificar as regras execute `npm test`.

## Publicação de demonstração

1. No [Render](https://dashboard.render.com/), selecione **New** e **Web Service**. Escolha o repositório do back-end. Use Node, branch `main`, raiz padrão, build `npm install`, início `npm start` e verificação em `/api/health`.
2. Defina `NODE_ENV=production` e `MODO_DEMO=true`. O serviço escuta a porta indicada pelo provedor. A rota `/api/resumo` permite conferir as contagens iniciais.
3. Na Vercel, passe o domínio público dessa API seguido de `/api` para a variável `VITE_API_URL` do front-end.
4. No Render, salve `CORS_ORIGINS` com a URL de produção do front-end, incluindo `https://`, sem caminho. Aplique a mudança com um novo deploy e teste a interface.

**Demonstração pública.** Não há autenticação. Use somente dados fictícios. No modo de demonstração, todos os visitantes usam os mesmos registros em memória e cada reinício restaura os exemplos. A restrição de origem controla o acesso de páginas no navegador e não substitui autenticação.

## Armazenamento persistente opcional

Para um banco de demonstração persistente, remova `MODO_DEMO` e configure `MONGO_URI` somente no ambiente do servidor. Use um banco separado com suporte a transações e acesso de rede limitado ao serviço. Nunca envie a URI para o GitHub ou para o front-end. A carga de dados fictícios pode ser feita com `npm run seed` no banco de demonstração. Sem uma das configurações de armazenamento, o servidor em produção não inicia.

## Rotas

| Método | Caminho | Resultado |
| --- | --- | --- |
| GET | `/api`, `/api/health`, `/api/resumo` | Rotas, estado do serviço e contagens |
| GET | `/api/pf`, `/api/pj` | Listas com os contatos e documentos |
| GET | `/api/pf/:id`, `/api/pj/:id` | Consulta individual |
| GET | `/api/pf/filtrar?nome=Ana` | Pesquisa por nome ou documento, também disponível em PJ |
| GET | `/api/enderecos`, `/api/telefones` | Contatos e respectivos vínculos |
| POST | `/api/:recurso` | Cadastro com corpo JSON |
| PUT ou DELETE | `/api/:recurso/:id` | Alteração ou exclusão |

Os recursos são `pf`, `pj`, `enderecos` e `telefones`. Os exemplos de requisições ficam em `src/seed-data.js`. O módulo `src/service.js` resolve os vínculos e `src/validation.js` verifica os campos antes da gravação.
