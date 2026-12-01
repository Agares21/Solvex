import { useEffect, useRef, useState } from 'react';
import { HowTo } from '../components/HowTo';
import { LOW_STOCK } from './HomePage';
import { Link } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { useStock } from '../components/useStock';
import { inventory } from '../services/inventory';
import { downloadCsv } from '../services/reports';
import type { Movement, MovementType } from '../types/inventory';

export function InventoryPage() {
  const { items, loading, error, refresh } = useStock();
  const [query, setQuery] = useState(''); const [selectedId, setSelectedId] = useState<number>();
  const [type, setType] = useState<MovementType>('Entry'); const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState(''); const [success, setSuccess] = useState(''); const [exportError, setExportError] = useState('');
  const [movements, setMovements] = useState<Movement[]>([]); const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false); const [historyVersion, setHistoryVersion] = useState(0);
  const selected = items.find(p => p.productId === selectedId);
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const panel = useRef<HTMLDivElement>(null);
  // Al elegir «Gestionar», la pantalla baja hasta el formulario para que se vea enseguida.
  useEffect(() => { if (selectedId) panel.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }, [selectedId]);
  const matches = (p: { name: string; code: string; stock: number; isActive: boolean }) => `${p.name} ${p.code}`.toLowerCase().includes(query.toLowerCase())
    && (filter === 'all' || (filter === 'out' ? p.stock === 0 : p.isActive && p.stock > 0 && p.stock <= LOW_STOCK));
  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController(); setHistoryLoading(true); setHistoryError(''); setMovements([]);
    inventory.movements(selectedId, controller.signal).then(setMovements).catch(e => { if (!controller.signal.aborted) setHistoryError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [selectedId, historyVersion]);
  return <><div className="page-heading" data-icon="📦"><div><p className="eyebrow">CONTROL DE INVENTARIO</p><h1>Existencias claras.</h1><p className="muted">Registra entradas y salidas con su motivo y consulta el historial.</p></div><button className="secondary" disabled={loading || busy} onClick={refresh}>Actualizar existencias</button><button className="secondary" onClick={async () => { try { setExportError(''); await downloadCsv('inventory', { search: query }); } catch (e) { setExportError((e as Error).message); } }}>Exportar CSV</button></div>
    <HowTo>
      <p>Aquí ves cuántas unidades hay de cada producto y registras los cambios que no vienen de una compra ni de un pedido: un conteo inicial, productos dañados, una corrección, etc.</p>
      <ul>
        <li>Pulsa <strong>Gestionar</strong> en un producto para registrar una <strong>entrada</strong> (suma) o una <strong>salida</strong> (resta) con su motivo.</li>
        <li>Las <strong>compras recibidas</strong> suman solas y los <strong>pedidos entregados</strong> restan solos; no hace falta registrarlos aquí.</li>
        <li>Cada cambio queda en el historial de movimientos del producto.</li>
      </ul>
    </HowTo>
    <Feedback error={error} loading={loading} loadingMessage="Consultando existencias…"/>
    {error && <button onClick={refresh}>Reintentar</button>}
    {success && <p className="notice success" role="status">{success}</p>}
    {exportError && <p className="notice error" role="alert">{exportError}</p>}
    {!error && !loading && <section className="panel catalog"><div className="catalog-heading"><h2>Stock por producto</h2><label className="search">Buscar por nombre o código<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar productos…"/></label></div>
      <div className="inventory-filters" role="group" aria-label="Filtrar existencias">
        {([['all', `Todos · ${items.length}`], ['low', `Stock bajo · ${items.filter(p => p.isActive && p.stock > 0 && p.stock <= LOW_STOCK).length}`], ['out', `Sin stock · ${items.filter(p => p.stock === 0).length}`]] as const)
          .map(([value, label]) => <button key={value} type="button" className="secondary" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      {items.length ? <div className="table-scroll"><table><thead><tr><th>Producto</th><th>Código</th><th>Estado</th><th>Existencias</th><th>Acción</th></tr></thead><tbody>{items.filter(matches).map(p => <tr key={p.productId} className={p.productId === selectedId ? 'inventory-selected' : ''}><td>{p.name}</td><td>{p.code}</td><td><span className={`badge ${p.isActive ? '' : 'inactive'}`}>{p.isActive ? 'Activo' : 'Inactivo'}</span></td><td><strong className={`stock-count ${p.stock === 0 ? 'out' : p.stock <= LOW_STOCK ? 'low' : ''}`}>{p.stock}</strong></td><td><button className="secondary" disabled={busy} onClick={() => { setSelectedId(p.productId); setFormError(''); setQuantity(''); setReason(''); setSuccess(''); }}>Gestionar</button></td></tr>)}</tbody></table>{!items.some(matches) && <p className="empty">Sin coincidencias.</p>}</div> : <div className="empty"><p>Registra productos para comenzar a controlar sus existencias.</p><Link to="/products/new">Registrar producto →</Link></div>}
    </section>}
    {selected && <div className="inventory-grid" ref={panel} key={selected.productId}><section className="panel detail"><div className="inventory-panel-head"><h2>{selected.name}</h2><button type="button" className="secondary" onClick={() => setSelectedId(undefined)}>Cerrar</button></div><p className="muted">Código {selected.code} · Saldo consultado: <strong>{selected.stock}</strong></p>
      {!selected.isActive && <p className="notice">Producto inactivo: conserva su historial, pero no admite nuevos movimientos.</p>}
      <form onSubmit={async e => {
        e.preventDefault(); if (busy) return;
        const amount = Number(quantity);
        if (!Number.isInteger(amount) || amount <= 0 || amount > 2147483647 || !reason.trim()) { setFormError('Ingresa una cantidad entera positiva y un motivo.'); return; }
        if (type === 'Exit' && amount > selected.stock) { setFormError('La salida supera las existencias consultadas. Actualiza el saldo si cambió.'); return; }
        setBusy(true); setFormError(''); setSuccess('');
        try { const result = await inventory.adjust(selected.productId, { type, quantity: amount, reason: reason.trim() }); setSuccess(`Movimiento registrado. Nuevo saldo guardado: ${result.currentStock} unidades.`); setQuantity(''); setReason(''); refresh(); setHistoryVersion(v => v + 1); }
        catch (e) { setFormError((e as Error).message); refresh(); }
        finally { setBusy(false); }
      }}><Feedback error={formError}/><fieldset disabled={busy || loading || !selected.isActive}><legend>Registrar ajuste</legend><label>Tipo de movimiento<select value={type} onChange={e => setType(e.target.value as MovementType)}><option value="Entry">Entrada</option><option value="Exit">Salida</option></select></label><label>Cantidad *<input required type="number" min="1" max="2147483647" step="1" value={quantity} onChange={e => setQuantity(e.target.value)}/></label><label>Motivo *<textarea required maxLength={300} rows={3} value={reason} onChange={e => setReason(e.target.value)}/></label><button type="submit">{busy ? 'Guardando…' : 'Guardar movimiento'}</button></fieldset></form>
    </section><section className="panel detail"><h2>Movimientos recientes</h2><p className="muted">Últimos 50 registros de {selected.code}.</p><Feedback error={historyError} loading={historyLoading} loadingMessage="Consultando movimientos…"/>{historyError && <button className="secondary" onClick={() => setHistoryVersion(v => v + 1)}>Reintentar historial</button>}{!historyError && !historyLoading && (movements.length ? <ol className="movement-list">{movements.map(m => <li key={m.id}><div><span className={`badge ${m.type === 'Entry' ? '' : 'inactive'}`}>{m.type === 'Entry' ? 'Entrada' : 'Salida'} · {m.quantity}</span><time dateTime={m.registeredAt}>{new Date(m.registeredAt).toLocaleString('es-BO')}</time></div><p>{m.reason}</p></li>)}</ol> : <p className="empty">Este producto todavía no tiene movimientos.</p>)}</section></div>}
  </>;
}
