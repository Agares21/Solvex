import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useCart } from './cart';
import { ProductCover } from './ProductCover';
import { bs, myApi } from './storeApi';

/** Carrito y confirmación del pedido. Pide iniciar sesión solo al confirmar. */
export function CartPage() {
  const { user } = useAuth();
  const { items, total, count, setQuantity, remove, clear } = useCart();
  const navigate = useNavigate();
  const [notes, setNotes] = useState(''), [error, setError] = useState(''), [sending, setSending] = useState(false);
  useEffect(() => { document.title = 'Carrito · La Central'; }, []);

  async function confirm() {
    if (!user) { navigate('/login', { state: { from: '/tienda/carrito' } }); return; }
    setSending(true); setError('');
    try {
      const order = await myApi.placeOrder(items.map(i => ({ productId: i.productId, quantity: i.quantity })), notes);
      clear();
      navigate(`/tienda/mis-pedidos/${order.id}`, { state: { created: true } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar el pedido.');
      setSending(false);
    }
  }

  if (items.length === 0) return <div className="store-empty"><span aria-hidden="true">🛒</span><h3>Tu carrito está vacío</h3>
    <p>Explora el catálogo y agrega lo que necesites.</p><Link className="button" to="/tienda">Ir al catálogo</Link></div>;

  const staff = user && user.role !== 'Customer';
  return <div className="store-cart-page">
    <section aria-labelledby="cart-title">
      <h1 id="cart-title">Tu carrito <small>{count} {count === 1 ? 'producto' : 'productos'}</small></h1>
      <ul className="cart-list">{items.map(i => <li key={i.productId}>
        <ProductCover name={i.name} category={i.category} size="thumb" />
        <div className="cart-item-info">
          <Link to={`/tienda/producto/${i.productId}`}><strong>{i.name}</strong></Link>
          <small>{i.category} · {bs(i.price)} c/u</small>
          <button type="button" className="link-button danger" onClick={() => remove(i.productId)}>Quitar</button>
        </div>
        <div className="qty" role="group" aria-label={`Cantidad de ${i.name}`}>
          <button type="button" className="secondary" onClick={() => setQuantity(i.productId, i.quantity - 1)} disabled={i.quantity <= 1} aria-label="Quitar uno">−</button>
          <output>{i.quantity}</output>
          <button type="button" className="secondary" onClick={() => setQuantity(i.productId, i.quantity + 1)} disabled={i.quantity >= i.stock} aria-label="Agregar uno">+</button>
        </div>
        <strong className="cart-subtotal">{bs(i.price * i.quantity)}</strong>
      </li>)}</ul>
      <Link to="/tienda" className="store-back">← Seguir comprando</Link>
    </section>
    <aside className="cart-summary" aria-labelledby="summary-title">
      <h2 id="summary-title">Resumen</h2>
      <dl><div><dt>Productos</dt><dd>{count}</dd></div><div className="cart-total"><dt>Total</dt><dd>{bs(total)}</dd></div></dl>
      <label>Indicaciones para la librería <span className="muted">(opcional)</span>
        <textarea rows={3} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Ej.: paso a recoger el viernes por la tarde" /></label>
      {error && <div className="notice error" role="alert">{error}</div>}
      {staff
        ? <p className="notice">Estás con una cuenta del personal. Registra pedidos de clientes desde el panel de <Link to="/orders">Pedidos</Link>.</p>
        : <button type="button" className="cart-confirm" onClick={confirm} disabled={sending}>{sending ? 'Enviando pedido…' : user ? 'Confirmar pedido' : 'Ingresar para confirmar'}</button>}
      <p className="muted cart-hint">El pago se realiza al recoger tu pedido en la librería. Te avisaremos cuando esté listo.</p>
    </aside>
  </div>;
}
