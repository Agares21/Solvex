// Inicia sesión para los recorridos HTTP. Credenciales: SOLVEX_TEST_EMAIL / SOLVEX_TEST_PASSWORD
// o el administrador inicial de desarrollo (launchSettings.json).
export async function login(base) {
  const response = await fetch(`${base.replace(/\/$/, '')}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.SOLVEX_TEST_EMAIL ?? 'admin@lacentral.bo', password: process.env.SOLVEX_TEST_PASSWORD ?? 'Admin2026!' }),
  });
  if (!response.ok) throw new Error(`No se pudo iniciar sesión para la prueba (${response.status}).`);
  return `Bearer ${(await response.json()).token}`;
}
