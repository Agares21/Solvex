// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { saveSession, type AuthUser } from '../auth/session';
import { CartProvider } from './cart';
import { StoreLayout } from './StoreLayout';
import { StoreCatalogPage } from './StoreCatalogPage';
import { StoreProductPage } from './StoreProductPage';
import { CartPage } from './CartPage';
import { MyOrderPage, MyOrdersPage } from './MyOrdersPage';
import { catalogApi, myApi, type CatalogProduct } from './storeApi';

vi.mock('./storeApi', async original => ({
  ...(await original<typeof import('./storeApi')>()),
  catalogApi: { products: vi.fn(), product: vi.fn(), categories: vi.fn(), allCategories: vi.fn() },
  myApi: { history: vi.fn(), order: vi.fn(), placeOrder: vi.fn(), mockup: vi.fn(), cancelOrder: vi.fn() },
}));
vi.mock('../services/auth', () => ({ authApi: { me: vi.fn(() => new Promise(() => {})) } }));

const cuaderno: CatalogProduct = { id: 1, code: 'CUA', name: 'Cuaderno espiral', description: '100 hojas', price: 12.5, category: 'Cuadernos', stock: 3, availability: 'LowStock' };
const lapiz: CatalogProduct = { id: 2, code: 'LAP', name: 'Lápiz HB', description: null, price: 2, category: 'Escritura', stock: 40, availability: 'InStock' };
const goma: CatalogProduct = { id: 3, code: 'GOM', name: 'Goma blanca', description: null, price: 1, category: 'Escritura', stock: 0, availability: 'OutOfStock' };
const customer: AuthUser = { id: 5, fullName: 'Carla Rojas', email: 'carla@correo.com', role: 'Customer', isActive: true, createdAt: '', lastLoginAt: null, customerId: 9 };

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  window.scrollTo = vi.fn();
  vi.mocked(catalogApi.categories).mockResolvedValue([{ name: 'Cuadernos', count: 1 }, { name: 'Escritura', count: 2 }]);
  vi.mocked(catalogApi.products).mockImplementation(async ({ category }) => [cuaderno, lapiz, goma].filter(p => !category || p.category === category));
  vi.mocked(catalogApi.product).mockImplementation(async id => [cuaderno, lapiz, goma].find(p => p.id === id)!);
});
afterEach(cleanup);

function renderStore(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><CartProvider><Routes>
    <Route path="/login" element={<h1>Pantalla de login</h1>}/>
    <Route path="/tienda" element={<StoreLayout/>}>
      <Route index element={<StoreCatalogPage/>}/>
      <Route path="producto/:id" element={<StoreProductPage/>}/>
      <Route path="carrito" element={<CartPage/>}/>
      <Route path="mis-pedidos" element={<MyOrdersPage/>}/>
      <Route path="mis-pedidos/:id" element={<MyOrderPage/>}/>
    </Route>
  </Routes></CartProvider></AuthProvider></MemoryRouter>);
}

it('muestra el catálogo público, filtra por categoría y no deja agregar productos agotados', async () => {
  renderStore('/tienda');
  const user = userEvent.setup();
  expect(await screen.findByText('Cuaderno espiral')).toBeDefined();
  expect(screen.getByText('Últimas unidades')).toBeDefined();
  expect((screen.getByRole('button', { name: 'Agregar Goma blanca al carrito' }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole('button', { name: /Escritura · 2/ }));
  expect(await screen.findByRole('heading', { name: /Escritura/ })).toBeDefined();
  expect(catalogApi.products).toHaveBeenLastCalledWith({ search: '', category: 'Escritura' }, expect.anything());
  await user.click(screen.getByLabelText('Solo disponibles'));
  expect(screen.queryByText('Goma blanca')).toBeNull();
});

it('agrega al carrito, respeta las existencias y pide iniciar sesión para confirmar', async () => {
  renderStore('/tienda/producto/1');
  const user = userEvent.setup();
  await screen.findByRole('heading', { name: 'Cuaderno espiral' });
  const add = screen.getByRole('button', { name: 'Agregar uno' });
  await user.click(add); await user.click(add);
  expect((add as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Agregar al carrito' }));
  expect(screen.getByLabelText('Carrito, 3 productos')).toBeDefined();
  await user.click(screen.getByRole('button', { name: 'Ver carrito →' }));
  expect(await screen.findByText('Bs 37,50', { selector: 'dd' })).toBeDefined();
  await user.click(screen.getByRole('button', { name: 'Ingresar para confirmar' }));
  expect(await screen.findByRole('heading', { name: 'Pantalla de login' })).toBeDefined();
  expect(myApi.placeOrder).not.toHaveBeenCalled();
});

it('un cliente confirma el pedido, se vacía el carrito y ve el avance', async () => {
  saveSession({ token: 't', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: customer });
  localStorage.setItem('lacentral.cart', JSON.stringify([{ productId: 2, name: 'Lápiz HB', code: 'LAP', category: 'Escritura', price: 2, stock: 40, quantity: 4 }]));
  vi.mocked(myApi.placeOrder).mockResolvedValue({ id: 12, customerId: 9, customerName: 'Carla Rojas', registeredAt: '2026-11-30T12:00:00Z', status: 'Pending', observations: 'Paso el viernes', total: 8, isOnline: true,
    details: [{ id: 1, productId: 2, productCode: 'LAP', productName: 'Lápiz HB', quantity: 4, unitPrice: 2, subtotal: 8 }] });
  vi.mocked(myApi.order).mockImplementation(() => myApi.placeOrder([]));
  renderStore('/tienda/carrito');
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/Indicaciones para la librería/), 'Paso el viernes');
  await user.click(screen.getByRole('button', { name: 'Confirmar pedido' }));
  expect(await screen.findByText(/¡Pedido enviado!/)).toBeDefined();
  expect(myApi.placeOrder).toHaveBeenCalledWith([{ productId: 2, quantity: 4 }], 'Paso el viernes');
  expect(screen.getByRole('heading', { name: 'Pedido PED-012' })).toBeDefined();
  expect(within(screen.getByRole('list', { name: 'Avance' })).getByText('Pendiente').getAttribute('aria-current')).toBe('step');
  expect(JSON.parse(localStorage.getItem('lacentral.cart')!)).toEqual([]);
});

it('muestra el error del servidor si ya no hay stock suficiente', async () => {
  saveSession({ token: 't', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: customer });
  localStorage.setItem('lacentral.cart', JSON.stringify([{ productId: 1, name: 'Cuaderno espiral', code: 'CUA', category: 'Cuadernos', price: 12.5, stock: 3, quantity: 3 }]));
  vi.mocked(myApi.placeOrder).mockRejectedValue(new Error('Solo quedan 1 unidades de «Cuaderno espiral».'));
  renderStore('/tienda/carrito');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Confirmar pedido' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Solo quedan 1');
});

it('Mis pedidos resume pedidos, maquetas y saldo pendiente', async () => {
  saveSession({ token: 't', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: customer });
  vi.mocked(myApi.history).mockResolvedValue({
    customer: { id: 9, name: 'Carla Rojas', phone: null, email: null },
    orders: [{ id: 4, registeredAt: '2026-11-20T10:00:00Z', status: 'InProgress', total: 30 }],
    mockups: [{ id: 2, institution: 'Colegio Don Bosco', type: 'Volcán', status: 'Requested', requestedAt: '2026-11-18T10:00:00Z', deliveryAt: '2026-12-05T10:00:00Z', agreedPrice: 150, totalPaid: 50, pendingBalance: 100 }],
  });
  renderStore('/tienda/mis-pedidos');
  expect(await screen.findByRole('heading', { name: 'Hola, Carla' })).toBeDefined();
  expect(screen.getByText('PED-004')).toBeDefined();
  expect(screen.getByText('En proceso')).toBeDefined();
  expect(screen.getByText('Volcán · Colegio Don Bosco')).toBeDefined();
  expect(screen.getAllByText('Bs 100,00').length).toBeGreaterThan(0);
});

it('el cliente cancela su pedido pendiente con confirmación', async () => {
  saveSession({ token: 't', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: customer });
  const order = { id: 7, customerId: 9, customerName: 'Carla Rojas', registeredAt: '2026-11-30T12:00:00Z', status: 'Pending', observations: null, total: 2, isOnline: true,
    details: [{ id: 1, productId: 2, productCode: 'LAP', productName: 'Lápiz HB', quantity: 1, unitPrice: 2, subtotal: 2 }] };
  vi.mocked(myApi.order).mockResolvedValue(order);
  vi.mocked(myApi.cancelOrder).mockResolvedValue({ ...order, status: 'Cancelled' });
  renderStore('/tienda/mis-pedidos/7');
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Cancelar pedido' }));
  await user.click(screen.getByRole('button', { name: 'Sí, cancelar' }));
  expect(myApi.cancelOrder).toHaveBeenCalledWith(7);
  expect(await screen.findByText('Cancelado')).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
});
