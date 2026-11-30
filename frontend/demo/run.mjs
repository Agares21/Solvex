// Inicia la API de demostración y Vite apuntando a ella: `npm run demo` (desde frontend/ o desde la raíz).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, '..');
const port = process.env.DEMO_API_PORT ?? '5099';
const api = spawn(process.execPath, [path.join(here, 'demo-api.mjs')], { stdio: 'inherit', env: { ...process.env, DEMO_API_PORT: port } });
const vite = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', '--port', '5173', '--strictPort', '--open', '/tienda'], {
  cwd: frontend, stdio: 'inherit', shell: process.platform === 'win32',
  env: { ...process.env, VITE_API_BASE_URL: `http://localhost:${port}/api` },
});
console.log('\nModo demostración: datos de ejemplo en memoria (se reinician al cerrar).');
console.log('Ingresa con admin@lacentral.bo (personal) o carla@correo.com (cliente) y cualquier contraseña.\n');
const stop = () => { api.kill(); vite.kill(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
api.on('exit', code => { if (code) { console.error('La API de demostración se detuvo.'); vite.kill(); process.exit(code); } });
vite.on('exit', () => { api.kill(); process.exit(0); });
