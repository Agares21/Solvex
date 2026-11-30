import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiError } from '../services/http';
import { estadoPedido } from '../pages/pedidosFormato';
import { estadoMaqueta, RECORRIDO_MAQUETA } from '../pages/maquetasFormato';
import { bs, myApi, shortDate, type MyHistory, type MyMockup, type MyOrder } from './storeApi';

const ORDER_STEPS = ['Pending', 'InProgress', 'Delivered'];
const orderCode = (id: number) => `PED-${String(id).padStart(3, '0')}`;
const mockupCode = (id: number) => `MAQ-${String(id).padStart(3, '0')}`;

/** Línea de avance de un pedido o maqueta. */
function Steps({ steps, current, label }: { steps: string[]; current: string; label: (s: string) => string }) {
  const index = steps.indexOf(current);
  if (index < 0) return <p className="steps-cancelled">{label(current)}</p>;
  return <ol className="steps" aria-label="Avance">{steps.map((s, i) =>
    <li key={s} className={i < index ? 'done' : i === index ? 'current' : ''} aria-current={i === index ? 'step' : undefined}>{label(s)}</li>)}</ol>;
}

function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<ApiError | Error | null>(null), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError(null);
    load(controller.signal).then(setData).catch(e => { if (!controller.signal.aborted) setError(e); });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);
  return { data, error, retry: () => setAttempt(a => a + 1), setData };
}

function LoadError({ error, retry, what }: { error: Error; retry: () => void; what: string }) {
  const missing = error instanceof ApiError && error.status === 404;
  return <div className="store-empty"><span aria-hidden="true">📭</span><h3>{missing ? `No encontramos ${what}` : `No se pudo cargar ${what}`}</h3>
    <p role="alert">{missing ? 'Revisa que sea uno de tus registros.' : error.message}</p>
    <div className="store-hero-actions">{!missing && <button type="button" onClick={retry}>Reintentar</button>}<Link className="button secondary" to="/tienda/mis-pedidos">Ir a Mis pedidos</Link></div></div>;
}

/** Pedidos y maquetas del cliente con su estado y saldo. */
export function MyOrdersPage() {
  useEffect(() => { document.title = 'Mis pedidos · La Central'; }, []);
  const { data, error, retry } = useLoad<MyHistory>(signal => myApi.history(signal), []);
  if (error) return <LoadError error={error} retry={retry} what="tu historial" />;
  if (!data) return <p className="notice" role="status">Cargando tus pedidos…</p>;
  const pendingBalance = data.mockups.reduce((n, m) => n + (m.status === 'Cancelled' ? 0 : m.pendingBalance), 0);
  return <div className="my-orders">
    <h1>Hola, {data.customer.name.split(' ')[0]}</h1>
    <p className="muted">Aquí ves el estado de tus pedidos y de tus maquetas.</p>
    <div className="my-stats">
      <div><span>Pedidos</span><strong>{data.orders.length}</strong></div>
      <div><span>En curso</span><strong>{data.orders.filter(o => o.status === 'Pending' || o.status === 'InProgress').length}</strong></div>
      <div><span>Maquetas</span><strong>{data.mockups.length}</strong></div>
      <div><span>Saldo de maquetas</span><strong>{bs(pendingBalance)}</strong></div>
    </div>
    <section aria-labelledby="orders-title">
      <h2 id="orders-title">Mis pedidos</h2>
      {data.orders.length === 0
        ? <div className="store-empty small"><p>Aún no hiciste pedidos.</p><Link className="button" to="/tienda">Explorar el catálogo</Link></div>
        : <ul className="my-list">{data.orders.map(o => <li key={o.id}><Link to={`/tienda/mis-pedidos/${o.id}`}>
          <span><strong>{orderCode(o.id)}</strong><small>{shortDate(o.registeredAt)}</small></span>
          <span className={`my-status ${o.status}`}>{estadoPedido(o.status)}</span>
          <strong>{bs(o.total)}</strong><span aria-hidden="true">›</span>
        </Link></li>)}</ul>}
    </section>
    <section aria-labelledby="mockups-title">
      <h2 id="mockups-title">Mis maquetas</h2>
      {data.mockups.length === 0
        ? <div className="store-empty small"><p>No tienes maquetas encargadas. Puedes solicitarlas en la librería.</p></div>
        : <ul className="my-list">{data.mockups.map(m => <li key={m.id}><Link to={`/tienda/maquetas/${m.id}`}>
          <span><strong>{m.type} · {m.institution}</strong><small>{mockupCode(m.id)} · entrega {shortDate(m.deliveryAt)}</small></span>
          <span className={`my-status ${m.status}`}>{estadoMaqueta(m.status)}</span>
          <strong>{m.status === 'Cancelled' ? '—' : m.pendingBalance > 0 ? `Saldo ${bs(m.pendingBalance)}` : 'Pagada'}</strong><span aria-hidden="true">›</span>
        </Link></li>)}</ul>}
    </section>
  </div>;
}

export function MyOrderPage() {
  const { id } = useParams();
  const created = (useLocation().state as { created?: boolean } | null)?.created;
  const { data: order, error, retry, setData } = useLoad<MyOrder>(signal => myApi.order(Number(id), signal), [id]);
  const [asking, setAsking] = useState(false), [cancelling, setCancelling] = useState(false), [cancelError, setCancelError] = useState('');
  useEffect(() => { document.title = `Pedido ${orderCode(Number(id))} · La Central`; }, [id]);
  async function cancel() {
    if (!order) return;
    setCancelling(true); setCancelError('');
    try { setData(await myApi.cancelOrder(order.id)); setAsking(false); }
    catch (e) { setCancelError(e instanceof Error ? e.message : 'No se pudo cancelar el pedido.'); }
    finally { setCancelling(false); }
  }
  if (error) return <LoadError error={error} retry={retry} what="el pedido" />;
  if (!order) return <p className="notice" role="status">Cargando pedido…</p>;
  return <div className="my-detail">
    <Link to="/tienda/mis-pedidos" className="store-back">← Mis pedidos</Link>
    {created && <div className="notice success" role="status">¡Pedido enviado! La librería lo preparará y podrás ver aquí su avance.</div>}
    <div className="my-detail-head"><h1>Pedido {orderCode(order.id)}</h1><span className="muted">{shortDate(order.registeredAt)}</span></div>
    <Steps steps={ORDER_STEPS} current={order.status} label={estadoPedido} />
    <table className="my-table">
      <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
      <tbody>{order.details.map(d => <tr key={d.id}><td>{d.productName}<small>{d.productCode}</small></td><td>{d.quantity}</td><td>{bs(d.unitPrice)}</td><td>{bs(d.subtotal)}</td></tr>)}</tbody>
      <tfoot><tr><th colSpan={3}>Total</th><td>{bs(order.total)}</td></tr></tfoot>
    </table>
    {order.observations && <p className="my-notes"><strong>Tus indicaciones:</strong> {order.observations}</p>}
    {cancelError && <div className="notice error" role="alert">{cancelError}</div>}
    {order.status === 'Pending' && !asking && <button type="button" className="secondary danger my-cancel" onClick={() => setAsking(true)}>Cancelar pedido</button>}
    {asking && <div className="my-confirm" role="group" aria-label="Confirmar cancelación">
      <strong>¿Seguro que quieres cancelar este pedido?</strong>
      <p>La librería dejará de prepararlo. Esta acción no se puede deshacer.</p>
      <div className="store-hero-actions">
        <button type="button" className="cart-confirm-danger" disabled={cancelling} onClick={cancel}>{cancelling ? 'Cancelando…' : 'Sí, cancelar'}</button>
        <button type="button" className="secondary" disabled={cancelling} onClick={() => setAsking(false)}>No, mantener pedido</button>
      </div>
    </div>}
    {order.status === 'InProgress' && <p className="muted">La librería ya está preparando tu pedido. Si necesitas cambiarlo, comunícate con nosotros.</p>}
  </div>;
}

export function MyMockupPage() {
  const { id } = useParams();
  const { data: mockup, error, retry } = useLoad<MyMockup>(signal => myApi.mockup(Number(id), signal), [id]);
  useEffect(() => { document.title = `Maqueta ${mockupCode(Number(id))} · La Central`; }, [id]);
  if (error) return <LoadError error={error} retry={retry} what="la maqueta" />;
  if (!mockup) return <p className="notice" role="status">Cargando maqueta…</p>;
  return <div className="my-detail">
    <Link to="/tienda/mis-pedidos" className="store-back">← Mis pedidos</Link>
    <div className="my-detail-head"><h1>{mockup.type}</h1><span className="muted">{mockupCode(mockup.id)} · {mockup.institution}</span></div>
    <Steps steps={RECORRIDO_MAQUETA} current={mockup.status} label={estadoMaqueta} />
    <div className="my-stats">
      <div><span>Entrega</span><strong>{shortDate(mockup.deliveryAt)}</strong></div>
      <div><span>Tamaño</span><strong>{mockup.size}</strong></div>
      <div><span>Precio acordado</span><strong>{bs(mockup.agreedPrice)}</strong></div>
      <div><span>Saldo pendiente</span><strong>{bs(mockup.pendingBalance)}</strong></div>
    </div>
    {mockup.payments.length > 0 && <table className="my-table">
      <thead><tr><th>Pago</th><th>Fecha</th><th>Monto</th></tr></thead>
      <tbody>{mockup.payments.map((p, i) => <tr key={p.id}><td>{p.note || `Pago ${i + 1}`}</td><td>{shortDate(p.paidAt)}</td><td>{bs(p.amount)}</td></tr>)}</tbody>
    </table>}
    {mockup.observations && <p className="my-notes"><strong>Detalles:</strong> {mockup.observations}</p>}
  </div>;
}
