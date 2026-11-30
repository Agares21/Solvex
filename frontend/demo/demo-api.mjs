// API de DEMOSTRACIÓN en memoria: imita la API real de Solvex para usar el frontend sin SQL Server.
// Se reinicia vacía (con datos de ejemplo) cada vez que se inicia. No valida contraseñas: cualquier correo entra;
// los que empiezan por "admin" entran como administrador y los demás como cliente.
// Uso: npm run demo (desde frontend/). Nunca usar con datos reales.
import http from 'node:http';

const PORT = Number(process.env.DEMO_API_PORT ?? 5099);
const now = () => new Date().toISOString();
const daysAgo = d => new Date(Date.now() - d * 864e5).toISOString();
const CATEGORIES = ['Cuadernos', 'Escritura', 'Arte y manualidades', 'Útiles escolares', 'Libros', 'Oficina', 'Maquetas y material', 'Otros'];

class ApiError extends Error { constructor(status, title) { super(title); this.status = status; } }
const fail = (status, title) => { throw new ApiError(status, title); };
const ids = { product: 0, movement: 0, supplier: 0, purchase: 0, customer: 0, order: 0, detail: 0, mockup: 0, payment: 0, user: 0 };
const next = k => ++ids[k];
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const clean = s => (s == null || String(s).trim() === '' ? null : String(s).trim());

// ---------- Datos de ejemplo ----------
const products = [], movements = [], suppliers = [], purchases = [], customers = [], orders = [], mockups = [], users = [];
const seedProducts = [
  ['CUA-100', 'Cuaderno espiral 100 hojas', 'Cuadernos', 12.5, 18], ['CUA-CUAD', 'Cuaderno cuadriculado', 'Cuadernos', 9, 3],
  ['LAP-COL12', 'Lápices de colores x12', 'Escritura', 15, 40], ['BOL-AZ', 'Bolígrafo azul', 'Escritura', 2.5, 0],
  ['TEM-12', 'Témperas 12 colores', 'Arte y manualidades', 22, 9], ['PIN-ESC', 'Pinceles escolares', 'Arte y manualidades', 18, 4],
  ['MOC-ESC', 'Mochila escolar', 'Útiles escolares', 95, 7], ['REG-30', 'Regla 30 cm', 'Útiles escolares', 4, 25],
  ['LIB-PRIN', 'El Principito', 'Libros', 45, 6], ['LIB-DIC', 'Diccionario escolar', 'Libros', 60, 2],
  ['ARC-OF', 'Archivador oficio', 'Oficina', 14, 30], ['PLA-1CM', 'Plastoformo 1 cm', 'Maquetas y material', 6, 15],
];
for (const [code, name, category, price, stock] of seedProducts) {
  const p = { id: next('product'), code, name, description: 'Producto de ejemplo para la demostración.', price, isActive: true, category, stock };
  products.push(p);
  if (stock > 0) movements.push({ id: next('movement'), productId: p.id, type: 'Entry', quantity: stock, reason: 'Conteo inicial', registeredAt: daysAgo(20) });
}
suppliers.push({ id: next('supplier'), identifier: 'NIT-1020304', name: 'Distribuidora Escolar Andina', contactName: 'Jorge Mamani', phone: '72000001', email: 'ventas@andina.bo', address: 'Av. América 123' });
suppliers.push({ id: next('supplier'), identifier: 'NIT-5566778', name: 'Papelera del Sur', contactName: 'Lucía Flores', phone: '71000002', email: null, address: null });
customers.push({ id: next('customer'), name: 'Carla Rojas', phone: '70000000', email: 'carla@correo.com' });
customers.push({ id: next('customer'), name: 'Juan Pérez', phone: '76543210', email: null });
users.push({ id: next('user'), fullName: 'Administrador La Central', email: 'admin@lacentral.bo', role: 'Admin', isActive: true, createdAt: daysAgo(30), lastLoginAt: null, customerId: null });
users.push({ id: next('user'), fullName: 'Carla Rojas', email: 'carla@correo.com', role: 'Customer', isActive: true, createdAt: daysAgo(10), lastLoginAt: null, customerId: 1 });
users.push({ id: next('user'), fullName: 'Rosa Quispe', email: 'rosa@lacentral.bo', role: 'Employee', isActive: true, createdAt: daysAgo(25), lastLoginAt: daysAgo(1), customerId: null });

// ---------- Ayudantes de dominio ----------
const product = id => products.find(p => p.id === Number(id)) ?? fail(404, 'El producto no existe.');
const customer = id => customers.find(c => c.id === Number(id)) ?? fail(404, 'El cliente no existe.');
const availability = s => (s <= 0 ? 'OutOfStock' : s <= 5 ? 'LowStock' : 'InStock');
const productDto = ({ stock, ...p }) => p;
const catalogDto = p => ({ id: p.id, code: p.code, name: p.name, description: p.description, price: p.price, category: p.category, stock: Math.max(0, p.stock), availability: availability(p.stock) });

function adjust(productId, type, quantity, reason) {
  const p = product(productId);
  if (!p.isActive) fail(409, 'No se permiten movimientos sobre productos inactivos.');
  if (type === 'Exit' && p.stock < quantity) fail(409, 'Stock insuficiente para registrar la salida.');
  p.stock += type === 'Entry' ? quantity : -quantity;
  const m = { id: next('movement'), productId: p.id, type, quantity, reason, registeredAt: now() };
  movements.push(m);
  return { movement: m, currentStock: p.stock };
}

function prepareDetails(details) {
  if (!Array.isArray(details) || details.length === 0) fail(400, 'El pedido debe contener al menos un producto.');
  const seen = new Set();
  return details.map(d => {
    const q = Number(d.quantity);
    if (!Number.isInteger(q) || q < 1) fail(400, 'Las cantidades deben ser enteros positivos.');
    if (seen.has(d.productId)) fail(400, 'Selecciona cada producto una sola vez por pedido.');
    seen.add(d.productId);
    const p = product(d.productId);
    return { id: next('detail'), productId: p.id, productCode: p.code, productName: p.name, quantity: q, unitPrice: p.price, subtotal: +(p.price * q).toFixed(2) };
  });
}
const orderSummary = ({ details, observations, ...o }) => o;
function createOrder(customerId, details, observations, isOnline) {
  const c = customer(customerId);
  const lines = prepareDetails(details);
  if (isOnline) for (const l of lines) {
    const p = product(l.productId);
    if (!p.isActive) fail(409, `«${p.name}» ya no está disponible en la tienda.`);
    if (p.stock < l.quantity) fail(409, p.stock === 0 ? `«${p.name}» está agotado.` : `Solo quedan ${p.stock} unidades de «${p.name}».`);
  }
  const o = { id: next('order'), customerId: c.id, customerName: c.name, registeredAt: now(), status: 'Pending', observations: clean(observations), total: +lines.reduce((n, l) => n + l.subtotal, 0).toFixed(2), isOnline, details: lines };
  orders.push(o);
  return o;
}
function setOrderStatus(o, status) {
  if (o.status === status) return o;
  if (o.status === 'Delivered') fail(409, 'El pedido ya fue entregado y no puede cambiar de estado.');
  if (o.status === 'Cancelled') fail(409, 'El pedido está cancelado y no puede cambiar de estado.');
  if (status === 'Delivered') {
    for (const l of o.details) { const p = product(l.productId); if (p.stock < l.quantity) fail(409, `No hay unidades suficientes de «${p.name}» para entregar el pedido. Registra una entrada en Inventario y vuelve a intentarlo.`); }
    for (const l of o.details) adjust(l.productId, 'Exit', l.quantity, `Entrega del pedido PED-${String(o.id).padStart(3, '0')}`);
  }
  o.status = status;
  return o;
}

const TRANSITIONS = { Requested: ['InProgress', 'Cancelled'], InProgress: ['Completed', 'Cancelled'], Completed: ['Delivered'], Delivered: [], Cancelled: [] };
const mockupDto = m => {
  const totalPaid = +m.payments.reduce((n, p) => n + p.amount, 0).toFixed(2);
  return { ...m, customerName: customer(m.customerId).name, totalPaid, pendingBalance: +(m.agreedPrice - totalPaid).toFixed(2) };
};
const mockupSummary = m => { const { payments, observations, statusUpdatedAt, ...rest } = mockupDto(m); return rest; };
const mockup = id => mockups.find(m => m.id === Number(id)) ?? fail(404, 'La solicitud de maqueta no existe.');

const purchaseDto = p => ({ ...p, supplierName: suppliers.find(s => s.id === p.supplierId)?.name ?? '' });
const purchaseSummary = p => { const { details, ...rest } = purchaseDto(p); return rest; };

// Pedidos y maquetas de ejemplo
createOrder(1, [{ productId: 3, quantity: 2 }], 'Lo recojo el lunes', true);
const o2 = createOrder(1, [{ productId: 1, quantity: 2 }, { productId: 8, quantity: 1 }], 'Paso el viernes', true); o2.status = 'InProgress'; o2.registeredAt = daysAgo(3);
const o3 = createOrder(2, [{ productId: 11, quantity: 3 }], null, false); o3.registeredAt = daysAgo(6);
mockups.push({ id: next('mockup'), customerId: 1, institution: 'Colegio Don Bosco', type: 'Volcán en erupción', size: 'Mediana', deliveryAt: new Date(Date.now() + 5 * 864e5).toISOString(), observations: 'Con humo de algodón', status: 'InProgress', requestedAt: daysAgo(8), statusUpdatedAt: daysAgo(4), agreedPrice: 150, payments: [{ id: next('payment'), amount: 50, paidAt: daysAgo(8), note: 'Anticipo' }] });
mockups.push({ id: next('mockup'), customerId: 2, institution: 'U.E. San Andrés', type: 'Sistema solar', size: 'Grande', deliveryAt: new Date(Date.now() + 1.5 * 864e5).toISOString(), observations: null, status: 'Requested', requestedAt: daysAgo(2), statusUpdatedAt: daysAgo(2), agreedPrice: 220, payments: [] });
purchases.push({ id: next('purchase'), supplierId: 1, registeredAt: daysAgo(4), status: 'Pending', receivedAt: null, total: 120, details: [{ id: 1, productId: 2, productCode: 'CUA-CUAD', productName: 'Cuaderno cuadriculado', quantity: 20, unitCost: 6, subtotal: 120 }] });

// ---------- Sesión de demostración ----------
let current = users[0];

// ---------- Rutas ----------
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, regex: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler });

route('POST', '/auth/login', ({ body }) => {
  const email = norm(body.email);
  if (!email || !body.password) fail(400, 'Ingresa tu correo y contraseña.');
  current = users.find(u => u.email === email) ?? (email.startsWith('admin') ? users[0] : { ...users[1], email, fullName: users[1].fullName });
  if (!current.isActive) fail(403, 'Tu cuenta está desactivada. Comunícate con la administración.');
  current.lastLoginAt = now();
  return { token: `demo-${current.id}`, expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(), user: current };
});
route('POST', '/auth/register', ({ body }) => {
  const email = norm(body.email);
  if (users.some(u => u.email === email)) fail(409, 'Ya existe una cuenta con ese correo.');
  let c = customers.find(x => norm(x.email) === email && !users.some(u => u.customerId === x.id));
  if (!c) { c = { id: next('customer'), name: body.fullName.trim(), phone: clean(body.phone), email }; customers.push(c); }
  current = { id: next('user'), fullName: body.fullName.trim(), email, role: 'Customer', isActive: true, createdAt: now(), lastLoginAt: now(), customerId: c.id };
  users.push(current);
  return [201, { token: `demo-${current.id}`, expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(), user: current }];
});
route('GET', '/auth/me', () => current);
route('PUT', '/auth/password', () => [204]);
route('GET', '/users', () => users);
route('POST', '/users', ({ body }) => {
  const email = norm(body.email);
  if (users.some(u => u.email === email)) fail(409, 'Ya existe una cuenta con ese correo.');
  const u = { id: next('user'), fullName: body.fullName.trim(), email, role: body.role, isActive: true, createdAt: now(), lastLoginAt: null, customerId: null };
  users.push(u); return [201, u];
});
route('PUT', '/users/:id/status', ({ params, body }) => { const u = users.find(x => x.id === Number(params.id)) ?? fail(404, 'El usuario no existe.'); if (u.id === current.id && !body.isActive) fail(409, 'No puedes desactivar tu propia cuenta.'); u.isActive = body.isActive; return u; });
route('PUT', '/users/:id/password', () => [204]);

route('GET', '/products', () => products.map(productDto));
route('GET', '/products/:id', ({ params }) => productDto(product(params.id)));
const saveProduct = (body, existing) => {
  const code = String(body.code ?? '').trim().toUpperCase(), name = String(body.name ?? '').trim();
  if (!code || !name || !(Number(body.price) >= 0)) fail(400, 'Completa el código, el nombre y un precio válido.');
  if (products.some(p => p !== existing && p.code === code)) fail(409, 'Ya existe un producto con ese código.');
  if (products.some(p => p !== existing && norm(p.name) === norm(name))) fail(409, 'Ya existe un producto con ese nombre.');
  const category = CATEGORIES.find(c => norm(c) === norm(body.category || 'Otros')) ?? fail(400, 'Selecciona una categoría válida.');
  return { code, name, description: clean(body.description), price: Number(body.price), category };
};
route('POST', '/products', ({ body }) => { const p = { id: next('product'), ...saveProduct(body), isActive: true, stock: 0 }; products.push(p); return [201, productDto(p)]; });
route('PUT', '/products/:id', ({ params, body }) => { const p = product(params.id); Object.assign(p, saveProduct(body, p)); return productDto(p); });
route('PATCH', '/products/:id/deactivate', ({ params }) => { product(params.id).isActive = false; return [204]; });
route('PATCH', '/products/:id/activate', ({ params }) => { product(params.id).isActive = true; return [204]; });

route('GET', '/inventory', () => [...products].sort((a, b) => a.name.localeCompare(b.name, 'es')).map(p => ({ productId: p.id, code: p.code, name: p.name, isActive: p.isActive, stock: p.stock })));
route('GET', '/inventory/:id', ({ params }) => { const p = product(params.id); return { productId: p.id, code: p.code, name: p.name, isActive: p.isActive, stock: p.stock }; });
route('GET', '/inventory/:id/movements', ({ params }) => movements.filter(m => m.productId === Number(params.id)).sort((a, b) => b.id - a.id).slice(0, 50));
route('POST', '/inventory/:id/movements', ({ params, body }) => {
  const q = Number(body.quantity);
  if (!['Entry', 'Exit'].includes(body.type) || !Number.isInteger(q) || q < 1 || !String(body.reason ?? '').trim()) fail(400, 'Ingresa una cantidad entera positiva y un motivo.');
  return [201, adjust(params.id, body.type, q, body.reason.trim())];
});
route('POST', '/availability', ({ body }) => {
  const items = (body.items ?? []).map(i => {
    const p = product(i.productId); const q = Number(i.quantity);
    return { productId: p.id, code: p.code, name: p.name, isActive: p.isActive, requestedQuantity: q, availableQuantity: p.stock, isSufficient: p.isActive && p.stock >= q, missingQuantity: p.isActive ? Math.max(0, q - p.stock) : q };
  });
  if (!items.length) fail(400, 'Agrega al menos un producto.');
  return { allAvailable: items.every(i => i.isSufficient), items };
});

route('GET', '/suppliers', ({ query }) => { const s = norm(query.get('search')); return suppliers.filter(x => !s || norm(x.name).includes(s) || norm(x.identifier).includes(s)); });
route('GET', '/suppliers/:id', ({ params }) => suppliers.find(s => s.id === Number(params.id)) ?? fail(404, 'El proveedor no existe.'));
route('POST', '/suppliers', ({ body }) => {
  const identifier = String(body.identifier ?? '').trim(), name = String(body.name ?? '').trim();
  if (!identifier || !name) fail(400, 'El nombre y el identificador son obligatorios.');
  if (!clean(body.phone) && !clean(body.email)) fail(400, 'Registra al menos un teléfono o un correo de contacto.');
  if (suppliers.some(s => norm(s.identifier) === norm(identifier))) fail(409, 'Ya existe un proveedor con ese identificador.');
  const s = { id: next('supplier'), identifier, name, contactName: clean(body.contactName), phone: clean(body.phone), email: clean(body.email), address: clean(body.address) };
  suppliers.push(s); return [201, s];
});
route('PUT', '/suppliers/:id', ({ params, body }) => { const s = suppliers.find(x => x.id === Number(params.id)) ?? fail(404, 'El proveedor no existe.'); Object.assign(s, { name: body.name.trim(), contactName: clean(body.contactName), phone: clean(body.phone), email: clean(body.email), address: clean(body.address) }); return s; });

route('GET', '/purchases', () => [...purchases].reverse().map(purchaseSummary));
route('GET', '/purchases/:id', ({ params }) => purchaseDto(purchases.find(p => p.id === Number(params.id)) ?? fail(404, 'La compra no existe.')));
route('POST', '/purchases', ({ body }) => {
  if (!suppliers.some(s => s.id === Number(body.supplierId))) fail(404, 'El proveedor no existe.');
  if (!body.details?.length) fail(400, 'Agrega al menos un producto.');
  const details = body.details.map((d, i) => { const p = product(d.productId); return { id: i + 1, productId: p.id, productCode: p.code, productName: p.name, quantity: Number(d.quantity), unitCost: Number(d.unitCost), subtotal: +(Number(d.quantity) * Number(d.unitCost)).toFixed(2) }; });
  const p = { id: next('purchase'), supplierId: Number(body.supplierId), registeredAt: now(), status: 'Pending', receivedAt: null, total: +details.reduce((n, d) => n + d.subtotal, 0).toFixed(2), details };
  purchases.push(p); return [201, purchaseDto(p)];
});
route('POST', '/purchases/:id/receive', ({ params }) => {
  const p = purchases.find(x => x.id === Number(params.id)) ?? fail(404, 'La compra no existe.');
  if (p.status === 'Received') fail(409, 'La compra ya fue recibida.');
  for (const d of p.details) adjust(d.productId, 'Entry', d.quantity, `Recepción de la compra COMP-${p.id}`);
  p.status = 'Received'; p.receivedAt = now(); return purchaseDto(p);
});

route('GET', '/customers', () => [...customers].sort((a, b) => a.name.localeCompare(b.name, 'es')));
route('GET', '/customers/:id', ({ params }) => customer(params.id));
route('POST', '/customers', ({ body }) => { if (!String(body.name ?? '').trim()) fail(400, 'El nombre del cliente es obligatorio.'); const c = { id: next('customer'), name: body.name.trim(), phone: clean(body.phone), email: clean(body.email) }; customers.push(c); return [201, c]; });
route('PUT', '/customers/:id', ({ params, body }) => Object.assign(customer(params.id), { name: body.name.trim(), phone: clean(body.phone), email: clean(body.email) }));
const history = id => {
  const c = customer(id);
  return { customer: c,
    orders: orders.filter(o => o.customerId === c.id).sort((a, b) => b.id - a.id).map(o => ({ id: o.id, registeredAt: o.registeredAt, status: o.status, total: o.total })),
    mockups: mockups.filter(m => m.customerId === c.id).sort((a, b) => b.id - a.id).map(m => { const d = mockupDto(m); return { id: d.id, institution: d.institution, type: d.type, status: d.status, requestedAt: d.requestedAt, deliveryAt: d.deliveryAt, agreedPrice: d.agreedPrice, totalPaid: d.totalPaid, pendingBalance: d.pendingBalance }; }) };
};
route('GET', '/customers/:id/history', ({ params }) => history(params.id));

route('GET', '/orders', () => [...orders].reverse().map(orderSummary));
route('GET', '/orders/pending-online', () => ({ count: orders.filter(o => o.isOnline && o.status === 'Pending').length }));
route('GET', '/orders/:id', ({ params }) => orders.find(o => o.id === Number(params.id)) ?? fail(404, 'El pedido no existe.'));
route('POST', '/orders', ({ body }) => [201, createOrder(body.customerId, body.details, body.observations, false)]);
route('PUT', '/orders/:id/status', ({ params, body }) => setOrderStatus(orders.find(o => o.id === Number(params.id)) ?? fail(404, 'El pedido no existe.'), body.status));

route('GET', '/mockups', () => [...mockups].reverse().map(mockupSummary));
route('GET', '/mockups/:id', ({ params }) => mockupDto(mockup(params.id)));
route('POST', '/mockups', ({ body }) => {
  customer(body.customerId);
  if (!(Number(body.agreedPrice) > 0)) fail(400, 'El precio acordado debe ser mayor a cero.');
  if (new Date(body.deliveryAt) <= new Date()) fail(400, 'La fecha de entrega debe ser futura.');
  const m = { id: next('mockup'), customerId: Number(body.customerId), institution: body.institution.trim(), type: body.type.trim(), size: body.size.trim(), deliveryAt: body.deliveryAt, observations: clean(body.observations), status: 'Requested', requestedAt: now(), statusUpdatedAt: now(), agreedPrice: Number(body.agreedPrice), payments: [] };
  mockups.push(m); return [201, mockupDto(m)];
});
route('POST', '/mockups/:id/payments', ({ params, body }) => {
  const m = mockup(params.id); const amount = Number(body.amount); const d = mockupDto(m);
  if (!(amount > 0)) fail(400, 'El monto debe ser mayor a cero.');
  if (amount > d.pendingBalance) fail(409, 'El pago supera el saldo pendiente.');
  m.payments.push({ id: next('payment'), amount, paidAt: now(), note: clean(body.note) }); return [201, mockupDto(m)];
});
route('PUT', '/mockups/:id/status', ({ params, body }) => {
  const m = mockup(params.id);
  if (!TRANSITIONS[m.status]?.includes(body.status)) fail(409, 'La transición de estado de la maqueta no es válida.');
  m.status = body.status; m.statusUpdatedAt = now(); return mockupDto(m);
});

route('GET', '/catalog/categories', () => CATEGORIES.map(name => ({ name, count: products.filter(p => p.isActive && p.category === name).length })).filter(c => c.count));
route('GET', '/catalog/categories/all', () => CATEGORIES);
route('GET', '/catalog/products', ({ query }) => { const c = query.get('category'), s = norm(query.get('search')); return products.filter(p => p.isActive && (!c || p.category === c) && (!s || norm(`${p.name} ${p.code} ${p.description}`).includes(s))).sort((a, b) => a.name.localeCompare(b.name, 'es')).map(catalogDto); });
route('GET', '/catalog/products/:id', ({ params }) => { const p = product(params.id); if (!p.isActive) fail(404, 'El producto no existe.'); return catalogDto(p); });

const mine = () => current.customerId ?? fail(403, 'Solo para clientes.');
route('GET', '/me/history', () => history(mine()));
route('GET', '/me/orders/:id', ({ params }) => { const o = orders.find(x => x.id === Number(params.id)); if (!o || o.customerId !== mine()) fail(404, 'El pedido no existe.'); return o; });
route('POST', '/me/orders', ({ body }) => [201, createOrder(mine(), body.details, body.observations, true)]);
route('POST', '/me/orders/:id/cancel', ({ params }) => {
  const o = orders.find(x => x.id === Number(params.id)); if (!o || o.customerId !== mine()) fail(404, 'El pedido no existe.');
  if (o.status !== 'Pending') fail(409, o.status === 'Cancelled' ? 'El pedido ya estaba cancelado.' : 'La librería ya está preparando tu pedido. Comunícate con nosotros para cancelarlo.');
  o.status = 'Cancelled'; return o;
});
route('GET', '/me/mockups/:id', ({ params }) => { const m = mockup(params.id); if (m.customerId !== mine()) fail(404, 'La solicitud de maqueta no existe.'); return mockupDto(m); });

// ---------- Servidor ----------
http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') return res.end();
  const url = new URL(req.url, 'http://demo');
  const path = url.pathname.replace(/^\/api/, '');
  const match = routes.map(r => ({ r, m: req.method === r.method && path.match(r.regex) })).find(x => x.m);
  try {
    if (!match) fail(404, `Ruta no disponible en la demo: ${req.method} ${path}`);
    let raw = ''; for await (const chunk of req) raw += chunk;
    const result = await match.r.handler({ params: match.m.groups ?? {}, body: raw ? JSON.parse(raw) : {}, query: url.searchParams });
    const [status, body] = Array.isArray(result) && typeof result[0] === 'number' ? result : [200, result];
    res.statusCode = status;
    res.end(status === 204 || body === undefined ? '' : JSON.stringify(body));
  } catch (error) {
    res.statusCode = error instanceof ApiError ? error.status : 500;
    res.end(JSON.stringify({ title: error instanceof ApiError ? error.message : 'Error en la API de demostración.', status: res.statusCode }));
    if (!(error instanceof ApiError)) console.error(error);
  }
}).listen(PORT, () => console.log(`API de demostración en http://localhost:${PORT}/api`));
