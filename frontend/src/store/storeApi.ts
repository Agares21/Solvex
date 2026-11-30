import { request } from '../services/http';

export type Availability = 'InStock' | 'LowStock' | 'OutOfStock';
export interface CatalogProduct { id: number; code: string; name: string; description: string | null; price: number; category: string; stock: number; availability: Availability }
export interface CatalogCategory { name: string; count: number }
export interface OrderLine { id: number; productId: number; productCode: string; productName: string; quantity: number; unitPrice: number; subtotal: number }
export interface MyOrder { id: number; customerId: number; customerName: string; registeredAt: string; status: string; observations: string | null; total: number; details: OrderLine[]; isOnline: boolean }
export interface HistoryOrder { id: number; registeredAt: string; status: string; total: number }
export interface HistoryMockup { id: number; institution: string; type: string; status: string; requestedAt: string; deliveryAt: string; agreedPrice: number; totalPaid: number; pendingBalance: number }
export interface MyHistory { customer: { id: number; name: string; phone: string | null; email: string | null }; orders: HistoryOrder[]; mockups: HistoryMockup[] }
export interface MyMockup extends HistoryMockup { size: string; observations: string | null; payments: { id: number; amount: number; paidAt: string; note: string | null }[] }

export const catalogApi = {
  products: (filters: { search?: string; category?: string }, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (filters.search?.trim()) query.set('search', filters.search.trim());
    if (filters.category) query.set('category', filters.category);
    const qs = query.toString();
    return request<CatalogProduct[]>(`/catalog/products${qs ? `?${qs}` : ''}`, { signal });
  },
  product: (id: number, signal?: AbortSignal) => request<CatalogProduct>(`/catalog/products/${id}`, { signal }),
  categories: (signal?: AbortSignal) => request<CatalogCategory[]>('/catalog/categories', { signal }),
  allCategories: (signal?: AbortSignal) => request<string[]>('/catalog/categories/all', { signal }),
};

export const myApi = {
  history: (signal?: AbortSignal) => request<MyHistory>('/me/history', { signal }),
  order: (id: number, signal?: AbortSignal) => request<MyOrder>(`/me/orders/${id}`, { signal }),
  placeOrder: (details: { productId: number; quantity: number }[], observations?: string) =>
    request<MyOrder>('/me/orders', { method: 'POST', body: JSON.stringify({ details, observations: observations?.trim() || null }) }),
  /** Solo mientras el pedido siga pendiente. */
  cancelOrder: (id: number) => request<MyOrder>(`/me/orders/${id}/cancel`, { method: 'POST' }),
  mockup: (id: number, signal?: AbortSignal) => request<MyMockup>(`/me/mockups/${id}`, { signal }),
};

export { formatBs as bs } from '../utils/money';
export const shortDate = (value: string) => new Date(value).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' });
export const availabilityLabel: Record<Availability, string> = { InStock: 'Disponible', LowStock: 'Últimas unidades', OutOfStock: 'Agotado' };
