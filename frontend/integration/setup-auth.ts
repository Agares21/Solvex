// Inicia sesión una vez antes de las pruebas contra la API real. Credenciales: SOLVEX_TEST_EMAIL / SOLVEX_TEST_PASSWORD
// o, por defecto, el administrador inicial de desarrollo definido en launchSettings.json.
import { beforeAll } from 'vitest';
import { saveSession, type Session } from '../src/auth/session';

beforeAll(async () => {
  const base = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '');
  const email = process.env.SOLVEX_TEST_EMAIL ?? 'admin@lacentral.bo';
  const password = process.env.SOLVEX_TEST_PASSWORD ?? 'Admin2026!';
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  if (!response.ok) throw new Error(`No se pudo iniciar sesión para las pruebas (${response.status}). Revisa SOLVEX_TEST_EMAIL y SOLVEX_TEST_PASSWORD.`);
  saveSession(await response.json() as Session);
});
