// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, RequireAuth } from './AuthContext';
import { readSession, saveSession, type AuthUser } from './session';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { request, ApiError } from '../services/http';

const admin: AuthUser = { id: 1, fullName: 'Ana Admin', email: 'admin@lacentral.bo', role: 'Admin', isActive: true, createdAt: '2026-11-01T00:00:00Z', lastLoginAt: null, customerId: null };
const customer: AuthUser = { ...admin, id: 2, fullName: 'Carla Cliente', email: 'carla@correo.com', role: 'Customer', customerId: 9 };
const future = () => new Date(Date.now() + 3_600_000).toISOString();
const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test/api');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function renderApp(path: string) {
  return render(<MemoryRouter initialEntries={[path]}>
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage/>}/>
        <Route path="/registro" element={<RegisterPage/>}/>
        <Route path="/tienda" element={<RequireAuth roles={['Customer']}><h1>Tienda</h1></RequireAuth>}/>
        <Route path="/*" element={<RequireAuth roles={['Admin', 'Employee']}><h1>Panel de gestión</h1></RequireAuth>}/>
      </Routes>
    </AuthProvider>
  </MemoryRouter>);
}

it('sin sesión redirige al login y al ingresar vuelve a la página pedida', async () => {
  fetchMock.mockResolvedValueOnce(json(200, { token: 'tok-1', expiresAt: future(), user: admin }));
  renderApp('/inventory');
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Correo electrónico'), ' admin@lacentral.bo ');
  await user.type(screen.getByLabelText('Contraseña'), 'Admin2026!');
  await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
  expect(await screen.findByRole('heading', { name: 'Panel de gestión' })).toBeDefined();
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe('http://api.test/api/auth/login');
  expect(JSON.parse(String(init?.body))).toEqual({ email: 'admin@lacentral.bo', password: 'Admin2026!' });
  expect(readSession()?.token).toBe('tok-1');
});

it('muestra el error del servidor cuando las credenciales son incorrectas', async () => {
  fetchMock.mockResolvedValueOnce(json(401, { title: 'Correo o contraseña incorrectos.' }));
  renderApp('/login');
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Correo electrónico'), 'admin@lacentral.bo');
  await user.type(screen.getByLabelText('Contraseña'), 'mala');
  await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Correo o contraseña incorrectos.');
  expect(readSession()).toBeNull();
});

it('valida campos vacíos sin llamar al servidor y permite ver la contraseña', async () => {
  renderApp('/login');
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
  expect(screen.getByRole('alert').textContent).toBe('Ingresa tu correo y contraseña.');
  expect(fetchMock).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
  expect(screen.getByLabelText('Contraseña').getAttribute('type')).toBe('text');
});

it('un cliente no puede entrar al panel de gestión', async () => {
  saveSession({ token: 'tok-c', expiresAt: future(), user: customer });
  fetchMock.mockResolvedValue(json(200, customer));
  renderApp('/products');
  expect(await screen.findByRole('heading', { name: 'Tienda' })).toBeDefined();
});

it('el registro exige contraseñas iguales y luego abre la tienda', async () => {
  fetchMock.mockResolvedValueOnce(json(201, { token: 'tok-r', expiresAt: future(), user: customer }));
  renderApp('/registro');
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Nombre completo'), 'Carla Cliente');
  await user.type(screen.getByLabelText('Correo electrónico'), 'carla@correo.com');
  await user.type(screen.getByLabelText('Contraseña (mínimo 8 caracteres)'), 'Cliente2026!');
  await user.type(screen.getByLabelText('Repite la contraseña'), 'Otra2026!');
  await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  expect(screen.getByRole('alert').textContent).toBe('Las contraseñas no coinciden.');
  await user.clear(screen.getByLabelText('Repite la contraseña'));
  await user.type(screen.getByLabelText('Repite la contraseña'), 'Cliente2026!');
  await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  expect(await screen.findByRole('heading', { name: 'Tienda' })).toBeDefined();
});

it('envía el token en cada petición y cierra la sesión si el servidor responde 401', async () => {
  saveSession({ token: 'tok-x', expiresAt: future(), user: admin });
  const ended = vi.fn();
  window.addEventListener('lacentral:session-ended', ended);
  fetchMock.mockResolvedValueOnce(json(200, [])).mockResolvedValueOnce(json(401));
  await request('/products');
  expect((fetchMock.mock.calls[0]![1]?.headers as Record<string, string>).Authorization).toBe('Bearer tok-x');
  await expect(request('/products')).rejects.toBeInstanceOf(ApiError);
  expect(readSession()).toBeNull();
  expect(ended).toHaveBeenCalledOnce();
  window.removeEventListener('lacentral:session-ended', ended);
});

it('descarta sesiones vencidas guardadas en el navegador', () => {
  saveSession({ token: 'old', expiresAt: new Date(Date.now() - 1000).toISOString(), user: admin });
  expect(readSession()).toBeNull();
});
