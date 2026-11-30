// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { InventoryPage } from './InventoryPage';
import { AvailabilityPage } from './AvailabilityPage';
import { inventory } from '../services/inventory';
vi.mock('../services/inventory', () => ({ inventory: { list: vi.fn(), movements: vi.fn(), adjust: vi.fn(), availability: vi.fn() } }));
vi.mock('../services/products', () => ({ products: { list: vi.fn(() => Promise.resolve([])) } }));
const stock = [ { productId: 1, code: 'CUA', name: 'Cuaderno', isActive: true, stock: 10 }, { productId: 2, code: 'LAP', name: 'Lápiz', isActive: true, stock: 2 } ];
beforeEach(() => { vi.resetAllMocks(); vi.mocked(inventory.list).mockResolvedValue(stock); vi.mocked(inventory.movements).mockResolvedValue([]); });
afterEach(cleanup);
describe('Inventario', () => {
  it('guarda una entrada con motivo y vuelve a consultar stock e historial', async () => {
    const user = userEvent.setup();
    vi.mocked(inventory.adjust).mockResolvedValue({ currentStock: 15, movement: { id: 1, productId: 1, type: 'Entry', quantity: 5, reason: 'Compra', registeredAt: '2026-10-23T12:00:00Z' } });
    render(<MemoryRouter><InventoryPage/></MemoryRouter>);
    await user.click((await screen.findAllByRole('button', { name: 'Gestionar' }))[0]);
    await user.type(screen.getByLabelText('Cantidad *'), '5');
    await user.type(screen.getByLabelText('Motivo *'), 'Compra');
    await user.click(screen.getByRole('button', { name: 'Guardar movimiento' }));
    await screen.findByText(/Nuevo saldo guardado: 15/);
    expect(inventory.adjust).toHaveBeenCalledWith(1, { type: 'Entry', quantity: 5, reason: 'Compra' });
    await waitFor(() => expect(inventory.list).toHaveBeenCalledTimes(2));
    expect(inventory.movements).toHaveBeenCalledTimes(2);
  });
  it('muestra el conflicto enviado por el servidor', async () => {
    const user = userEvent.setup(); vi.mocked(inventory.adjust).mockRejectedValue(new Error('Stock insuficiente para registrar la salida.'));
    render(<MemoryRouter><InventoryPage/></MemoryRouter>);
    await user.click((await screen.findAllByRole('button', { name: 'Gestionar' }))[0]);
    await user.selectOptions(screen.getByLabelText('Tipo de movimiento'), 'Exit');
    await user.type(screen.getByLabelText('Cantidad *'), '2'); await user.type(screen.getByLabelText('Motivo *'), 'Conteo');
    await user.click(screen.getByRole('button', { name: 'Guardar movimiento' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Stock insuficiente');
  });
});
describe('Disponibilidad', () => {
  const renderPage = () => render(<MemoryRouter initialEntries={['/availability']}><Routes>
    <Route path="/availability" element={<AvailabilityPage/>}/><Route path="/orders" element={<h1>Pedidos</h1>}/></Routes></MemoryRouter>);
  const agregar = async (user: ReturnType<typeof userEvent.setup>, texto: string, nombre: RegExp) => {
    await user.type(await screen.findByLabelText('Agregar producto a la lista'), texto);
    await user.click(screen.getByRole('option', { name: nombre }));
  };
  it('arma la lista con el buscador, muestra faltantes sin ajustar stock y la convierte en pedido', async () => {
    const user = userEvent.setup();
    vi.mocked(inventory.availability).mockResolvedValue({ allAvailable: false, items: [ { ...stock[0], requestedQuantity: 1, availableQuantity: 10, isSufficient: true, missingQuantity: 0 }, { ...stock[1], requestedQuantity: 5, availableQuantity: 2, isSufficient: false, missingQuantity: 3 } ] });
    renderPage();
    await agregar(user, 'cuad', /Cuaderno/);
    await agregar(user, 'LAP', /Lápiz/);
    const quantities = screen.getAllByRole('spinbutton'); await user.clear(quantities[1]!); await user.type(quantities[1]!, '5');
    expect(screen.getByText('Faltarían 3')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Comprobar disponibilidad' }));
    expect(await screen.findByRole('heading', { name: 'Faltan productos' })).toBeDefined();
    expect(inventory.availability).toHaveBeenCalledWith({ items: [{ productId: 1, quantity: 1 }, { productId: 2, quantity: 5 }] });
    expect(screen.getByText('Faltan 3')).toBeDefined(); expect(inventory.adjust).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Crear pedido con esta lista/ }));
    expect(await screen.findByRole('heading', { name: 'Pedidos' })).toBeDefined();
  });
  it('muestra errores de carga y permite reintentar', async () => {
    const user = userEvent.setup(); vi.mocked(inventory.list).mockRejectedValueOnce(new Error('No se pudo conectar'));
    renderPage(); await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByLabelText('Agregar producto a la lista'); expect(inventory.list).toHaveBeenCalledTimes(2);
  });
});
