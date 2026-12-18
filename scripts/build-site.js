import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Versão verificada do front-end. Ao publicar uma nova versão, atualize o SHA.
const repo = 'https://github.com/rafaeldcb/cadastro-pessoas-frontend.git';
const revision = 'cbea09d6aa8b7c8c367a7791bac541f6a74fceba';
const dest = fileURLToPath(new URL('../public/', import.meta.url));
const cwd = mkdtempSync(join(tmpdir(), 'pc3-react-'));
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Execute npm run build:site');
const options = { cwd, stdio: 'inherit' };
execFileSync('git', ['clone', '--no-checkout', repo, '.'], options);
execFileSync('git', ['checkout', '--detach', revision], options);

// O React usa a API no mesmo domínio. Nenhuma credencial vai para o cliente.
const env = { ...process.env, VITE_API_URL: '/api' };
delete env.MONGO_URI;
for (const args of [['install', '--include=dev'], ['test'], ['run', 'build']]) {
  execFileSync(process.execPath, [npm, ...args], { ...options, env });
}
cpSync(join(cwd, 'dist'), dest, { recursive: true });
