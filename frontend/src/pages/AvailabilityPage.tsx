import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { HowTo } from '../components/HowTo';
import { ProductSearch } from '../components/ProductSearch';
import { useStock } from '../components/useStock';
import { inventory } from '../services/inventory';
import { products as productsApi } from '../services/products';
import type { Availability } from '../types/inventory';
import type { Product } from '../types/product';
import { formatBs } from '../utils/money';

interface Line { productId: number; quantity: string }

/**
 * Comprueba una lista completa de productos contra las existencias (sin modificarlas).
 * Útil cuando un cliente pregunta por varios productos a la vez; la lista puede convertirse en pedido.
 */
export function AvailabilityPage() {
  const navigate = useNavigate();
  const { items, loading, error, refresh } = useStock();
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false), [formError, setFormError] = useState(''), [result, setResult] = useState<Availability>();

  // Categorías y precios para el buscador; si no cargan, se busca solo por nombre y código.
  useEffect(() => {
    const controller = new AbortController();
    productsApi.list(controller.signal).then(setCatalog).catch(() => { /* opcional */ });
    return () => controller.abort();
  }, []);

  const searchable = useMemo(() => items.filter(p => p.isActive).map(p => {
    const info = catalog.find(c => c.id === p.productId);
    return { id: p.productId, code: p.code, name: p.name, stock: p.stock, category: info?.category ?? null, price: info?.price };
  }), [items, catalog]);
  const byId = (id: number) => searchable.find(p => p.id === id);
  const resultFor = (id: number) => result?.items.find(i => i.productId === id);

  const edit = (next: Line[]) => { setLines(next); setResult(undefined); setFormError(''); };
  const add = (id: number) => edit([...lines, { productId: id, quantity: '1' }]);

  async function check() {
    const requested = lines.map(l => ({ productId: l.productId, quantity: Number(l.quantity) }));
    if (!requested.length) { setFormError('Agrega al menos un producto a la lista.'); return; }
    if (requested.some(r => !Number.isInteger(r.quantity) || r.quantity <= 0)) { setFormError('Las cantidades deben ser números enteros mayores a cero.'); return; }
    setBusy(true); setResult(undefined); setFormError('');
    try { setResult(await inventory.availability({ items: requested })); refresh(); }
    catch (e) { setFormError((e as Error).message); }
    finally { setBusy(false); }
  }

  const missing = result?.items.filter(i => !i.isSufficient) ?? [];
  const estimate = lines.reduce((n, l) => n + (byId(l.productId)?.price ?? 0) * (Number(l.quantity) || 0), 0);

  return <>
    <div className="page-heading" data-icon="🔎"><div><p className="eyebrow">DISPONIBILIDAD DE PRODUCTOS</p><h1>¿Tenemos todo lo que pide?</h1><p className="muted">Arma la lista que pide un cliente y comprueba en un paso qué hay y qué falta.</p></div></div>
    <HowTo>
      <p><strong>Ejemplo:</strong> un colegio pregunta «¿tienen 30 cuadernos, 30 reglas y 15 témperas?».</p>
      <ol>
        <li>Busca cada producto por nombre, código o categoría y agrégalo a la lista.</li>
        <li>Escribe cuántas unidades pide el cliente.</li>
        <li>Pulsa <em>Comprobar disponibilidad</em>: verás qué alcanza y cuántas unidades faltan.</li>
        <li>Si el cliente confirma, convierte la lista en un pedido con un clic.</li>
      </ol>
      <p><strong>¿En qué se diferencia de Inventario?</strong> Inventario muestra y modifica las existencias de un producto a la vez. Disponibilidad compara una lista completa contra las existencias y <strong>no cambia nada</strong>: no reserva ni descuenta unidades.</p>
    </HowTo>
    <Feedback error={error} loading={loading} loadingMessage="Consultando existencias…"/>{error && <button onClick={refresh}>Reintentar</button>}
    {!loading && !error && <div className="availability-layout">
      <section className="panel availability-builder" aria-labelledby="availability-list-title">
        <h2 id="availability-list-title">Lista del cliente</h2>
        {!searchable.length ? <p className="notice">No hay productos activos para consultar.</p> : <>
          <ProductSearch products={searchable} excludedIds={lines.map(l => l.productId)} onPick={p => add(p.id)} label="Agregar producto a la lista" />
          <Feedback error={formError}/>
          {lines.length === 0
            ? <div className="availability-empty"><span aria-hidden="true">🧾</span><p>La lista está vacía. Busca un producto arriba para empezar.</p></div>
            : <ul className="availability-lines">{lines.map((line, index) => {
              const p = byId(line.productId); const r = resultFor(line.productId);
              const quantity = Number(line.quantity) || 0;
              const state = r ? (r.isSufficient ? 'ok' : 'missing') : p && p.stock != null && quantity > p.stock ? 'warn' : '';
              return <li key={line.productId} className={`availability-line ${state}`}>
                <div className="availability-line-info"><strong>{p?.name ?? `Producto ${line.productId}`}</strong>
                  <small>{p?.code}{p?.category ? ` · ${p.category}` : ''} · hay {r?.availableQuantity ?? p?.stock ?? 0} u.</small></div>
                <label className="availability-qty">Cantidad solicitada<span className="sr-only"> de {p?.name}</span>
                  <input type="number" min="1" step="1" value={line.quantity} aria-label={`Cantidad solicitada ${index + 1}`}
                    onChange={e => edit(lines.map(l => l.productId === line.productId ? { ...l, quantity: e.target.value } : l))} /></label>
                <span className="availability-state" aria-live="polite">
                  {r ? (r.isSufficient ? '✔ Alcanza' : !r.isActive ? 'Inactivo' : `Faltan ${r.missingQuantity}`) : state === 'warn' ? `Faltarían ${quantity - (p?.stock ?? 0)}` : ''}
                </span>
                <button type="button" className="secondary availability-remove" aria-label={`Quitar ${p?.name ?? 'producto'}`} onClick={() => edit(lines.filter(l => l.productId !== line.productId))}>×</button>
              </li>;
            })}</ul>}
          {lines.length > 0 && <div className="availability-footer">
            {estimate > 0 && <span className="muted">Total estimado: <strong>{formatBs(estimate)}</strong></span>}
            <div className="actions">
              <button type="button" className="secondary" disabled={busy} onClick={() => edit([])}>Vaciar lista</button>
              <button type="button" disabled={busy} onClick={check}>{busy ? 'Consultando…' : 'Comprobar disponibilidad'}</button>
            </div>
          </div>}
        </>}
      </section>
      {result && <section className="panel availability-verdict" aria-labelledby="availability-result-title">
        <span className="availability-verdict-icon" aria-hidden="true">{result.allAvailable ? '✅' : '⚠️'}</span>
        <h2 id="availability-result-title">{result.allAvailable ? '¡Hay de todo!' : 'Faltan productos'}</h2>
        <p role="status" className="muted">{result.allAvailable ? 'Las existencias alcanzan para toda la lista.' : `${missing.length} de ${result.items.length} productos no alcanzan.`}</p>
        {missing.length > 0 && <ul className="availability-missing">{missing.map(m => <li key={m.productId}><strong>{m.name}</strong>: pide {m.requestedQuantity}, hay {m.availableQuantity} → faltan {m.missingQuantity}</li>)}</ul>}
        <div className="availability-verdict-actions">
          <button type="button" onClick={() => navigate('/orders', { state: { prefill: lines.map(l => ({ productId: l.productId, quantity: Number(l.quantity) })) } })}>📋 Crear pedido con esta lista</button>
          {!result.allAvailable && <button type="button" className="secondary" onClick={() => navigate('/purchases')}>🛒 Comprar lo que falta</button>}
        </div>
        <p className="muted availability-note">Resultado al momento de consultar: no reserva unidades.</p>
      </section>}
    </div>}
  </>;
}
