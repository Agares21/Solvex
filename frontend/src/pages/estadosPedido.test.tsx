// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PedidoDetallePage from './PedidoDetallePage';
import { ordersApi } from '../services/sprint3';
import { formatBs } from '../utils/money';

vi.mock('../services/sprint3', () => ({ ordersApi: { get: vi.fn(), updateStatus: vi.fn() } }));

const pedido = { id: 5, customerId: 1, customerName: 'María López', registeredAt: '2026-11-20T10:00:00Z', status: 'Pending', observations: null, total: 25, isOnline: true,
  details: [{ id: 1, productId: 1, productCode: 'CUA', productName: 'Cuaderno', quantity: 2, unitPrice: 12.5, subtotal: 25 }] };
const renderPage = () => render(<MemoryRouter initialEntries={['/orders/5']}><Routes><Route path="/orders/:id" element={<PedidoDetallePage/>}/></Routes></MemoryRouter>);
beforeEach(() => { vi.resetAllMocks(); vi.mocked(ordersApi.get).mockResolvedValue(pedido); });
afterEach(cleanup);

it('entregar pide confirmación, muestra lo que se descuenta y bloquea nuevos cambios', async () => {
  vi.mocked(ordersApi.updateStatus).mockResolvedValue({ ...pedido, status: 'Delivered' });
  renderPage();
  const user = userEvent.setup();
  expect(await screen.findByText('Tienda en línea')).toBeDefined();
  await user.click(screen.getByRole('button', { name: '📦 Entregar' }));
  expect(ordersApi.updateStatus).not.toHaveBeenCalled();
  expect(screen.getByRole('group', { name: 'Confirmar entrega' }).textContent).toContain('2 × Cuaderno');
  await user.click(screen.getByRole('button', { name: 'Sí, entregar' }));
  expect(ordersApi.updateStatus).toHaveBeenCalledWith(5, 'Delivered');
  expect((await screen.findByRole('status')).textContent).toContain('descontaron del inventario');
  expect(screen.getByText(/Pedido entregado: ya no cambia/)).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
});

it('muestra el error del servidor cuando falta stock para entregar', async () => {
  vi.mocked(ordersApi.updateStatus).mockRejectedValue(new Error('No hay unidades suficientes de «Cuaderno» para entregar el pedido.'));
  renderPage();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: '📦 Entregar' }));
  await user.click(screen.getByRole('button', { name: 'Sí, entregar' }));
  expect((await screen.findByRole('alert')).textContent).toContain('No hay unidades suficientes');
  expect(screen.getByRole('button', { name: '▶ Empezar a preparar' })).toBeDefined();
});

it('formatea importes igual en toda la app', () => {
  expect(formatBs(1234.5)).toBe('Bs 1.234,50');
  expect(formatBs(0)).toBe('Bs 0,00');
});
