import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useCart } from './cart';
import { ProductCover, artFor } from './ProductCover';
import { availabilityLabel, bs, catalogApi, type CatalogCategory, type CatalogProduct } from './storeApi';

type Sort = 'name' | 'price-asc' | 'price-desc';
const sorters: Record<Sort, (a: CatalogProduct, b: CatalogProduct) => number> = {
  'name': (a, b) => a.name.localeCompare(b.name, 'es'),
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
};

/** Catálogo público: categorías, búsqueda, orden y acceso rápido al carrito. */
export function StoreCatalogPage() {
  const { user } = useAuth();
  const { add } = useCart();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const category = params.get('categoria') ?? '';
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const [sort, setSort] = useState<Sort>('name');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [added, setAdded] = useState<number | null>(null);

  useEffect(() => { document.title = 'Catálogo · La Central'; }, []);
  useEffect(() => {
    const controller = new AbortController();
    catalogApi.categories(controller.signal).then(setCategories).catch(() => { /* las categorías son opcionales */ });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    catalogApi.products({ search, category }, controller.signal).then(setProducts)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [search, category, attempt]);
  useEffect(() => { if (added === null) return; const t = window.setTimeout(() => setAdded(null), 1800); return () => window.clearTimeout(t); }, [added]);

  const visible = useMemo(() => products.filter(p => !onlyAvailable || p.availability !== 'OutOfStock').sort(sorters[sort]), [products, onlyAvailable, sort]);
  const total = categories.reduce((n, c) => n + c.count, 0);
  const pick = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('categoria', value); else next.delete('categoria');
    setParams(next);
  };

  return <>
    {!search && !category && <section className="store-hero">
      <div>
        <p className="store-eyebrow">TEMPORADA ESCOLAR 2026</p>
        <h1>Todo para estudiar, crear y trabajar.</h1>
        <p>Arma tu lista desde casa y recógela en la librería. {user ? '' : 'Crea tu cuenta para hacer pedidos y seguir su avance.'}</p>
        {!user && <div className="store-hero-actions"><Link className="button" to="/registro">Crear mi cuenta</Link><Link className="button secondary" to="/login" state={{ from: '/tienda' }}>Ya tengo cuenta</Link></div>}
      </div>
      <div className="store-hero-art" aria-hidden="true">{['📓', '✏️', '🎨', '📚', '🧩'].map((icon, i) => <span key={icon} style={{ animationDelay: `${i * 0.12}s` }}>{icon}</span>)}</div>
    </section>}

    <div className="store-chips" role="group" aria-label="Categorías">
      <button type="button" aria-pressed={!category} onClick={() => pick('')}>Todo{total ? ` · ${total}` : ''}</button>
      {categories.map(c => <button type="button" key={c.name} aria-pressed={category === c.name} onClick={() => pick(c.name)}>
        <span aria-hidden="true">{artFor(c.name).icon}</span> {c.name} · {c.count}
      </button>)}
    </div>

    <div className="store-toolbar">
      <h2>{search ? `Resultados para «${search}»` : category || 'Todos los productos'}{!loading && !error && <small> {visible.length} {visible.length === 1 ? 'producto' : 'productos'}</small>}</h2>
      <div className="store-toolbar-controls">
        <label className="store-check"><input type="checkbox" checked={onlyAvailable} onChange={e => setOnlyAvailable(e.target.checked)} /> Solo disponibles</label>
        <label>Ordenar <select value={sort} onChange={e => setSort(e.target.value as Sort)}>
          <option value="name">Nombre (A-Z)</option><option value="price-asc">Precio: menor a mayor</option><option value="price-desc">Precio: mayor a menor</option>
        </select></label>
      </div>
    </div>

    {error && <div className="notice error" role="alert">{error} <button className="secondary" onClick={() => setAttempt(a => a + 1)}>Reintentar</button></div>}
    {loading && <div className="store-grid" aria-busy="true" aria-label="Cargando productos">{Array.from({ length: 8 }, (_, i) => <div key={i} className="store-card store-card-skeleton" />)}</div>}
    {!loading && !error && (visible.length === 0
      ? <div className="store-empty"><span aria-hidden="true">🔎</span><h3>No encontramos productos</h3><p>Prueba con otra palabra o revisa todas las categorías.</p>
        {(search || category) && <Link className="button secondary" to="/tienda">Ver todo el catálogo</Link>}</div>
      : <ul className="store-grid">{visible.map((p, i) => <li key={p.id} className="store-card" style={{ animationDelay: `${Math.min(i, 12) * 0.03}s` }}>
        <Link to={`/tienda/producto/${p.id}`} className="store-card-link" aria-label={`${p.name}, ${bs(p.price)}`}>
          <ProductCover name={p.name} category={p.category} />
          <span className={`stock-tag ${p.availability}`}>{availabilityLabel[p.availability]}</span>
        </Link>
        <div className="store-card-body">
          <small>{p.category}</small>
          <h3><Link to={`/tienda/producto/${p.id}`}>{p.name}</Link></h3>
          <div className="store-card-foot">
            <strong>{bs(p.price)}</strong>
            <button type="button" disabled={p.availability === 'OutOfStock'} onClick={() => { add(p); setAdded(p.id); }} aria-label={`Agregar ${p.name} al carrito`}>
              {added === p.id ? '✓ Agregado' : p.availability === 'OutOfStock' ? 'Agotado' : 'Agregar'}
            </button>
          </div>
        </div>
      </li>)}</ul>)}
  </>;
}
