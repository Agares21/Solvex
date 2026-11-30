import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../services/http';
import { useCart } from './cart';
import { ProductCover } from './ProductCover';
import { availabilityLabel, bs, catalogApi, type CatalogProduct } from './storeApi';

/** Ficha de un producto con selector de cantidad y productos de la misma categoría. */
export function StoreProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { add, items } = useCart();
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [related, setRelated] = useState<CatalogProduct[]>([]);
  const [error, setError] = useState<{ message: string; missing: boolean } | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setProduct(null); setError(null); setQuantity(1); setAdded(false);
    catalogApi.product(Number(id), controller.signal).then(p => {
      setProduct(p);
      document.title = `${p.name} · La Central`;
      return catalogApi.products({ category: p.category }, controller.signal).then(list => setRelated(list.filter(r => r.id !== p.id && r.availability !== 'OutOfStock').slice(0, 4)));
    }).catch(e => { if (!controller.signal.aborted) setError({ message: e.message, missing: e instanceof ApiError && e.status === 404 }); });
    return () => controller.abort();
  }, [id]);

  if (error) return <div className="store-empty"><span aria-hidden="true">📭</span>
    <h3>{error.missing ? 'Este producto ya no está disponible' : 'No se pudo cargar el producto'}</h3>
    <p role="alert">{error.missing ? 'Puede que se haya retirado del catálogo.' : error.message}</p>
    <Link className="button secondary" to="/tienda">Volver al catálogo</Link></div>;
  if (!product) return <p className="notice" role="status">Cargando producto…</p>;

  const inCart = items.find(i => i.productId === product.id)?.quantity ?? 0;
  const max = Math.max(0, product.stock - inCart);
  const soldOut = product.availability === 'OutOfStock';

  return <>
    <nav className="store-breadcrumb" aria-label="Ruta"><Link to="/tienda">Catálogo</Link> / <Link to={`/tienda?categoria=${encodeURIComponent(product.category)}`}>{product.category}</Link> / <span>{product.name}</span></nav>
    <article className="store-product">
      <ProductCover name={product.name} category={product.category} size="large" />
      <div className="store-product-info">
        <small>{product.category} · Código {product.code}</small>
        <h1>{product.name}</h1>
        <p className="store-price">{bs(product.price)}</p>
        <span className={`stock-tag inline ${product.availability}`}>{availabilityLabel[product.availability]}{product.availability === 'LowStock' && ` · quedan ${product.stock}`}</span>
        <p className="store-description">{product.description || 'Producto disponible en La Central. Consúltanos por marcas y presentaciones.'}</p>
        {!soldOut && <div className="store-buy">
          <div className="qty" role="group" aria-label="Cantidad">
            <button type="button" className="secondary" onClick={() => setQuantity(q => Math.max(1, q - 1))} disabled={quantity <= 1} aria-label="Quitar uno">−</button>
            <output aria-live="polite">{quantity}</output>
            <button type="button" className="secondary" onClick={() => setQuantity(q => Math.min(max, q + 1))} disabled={quantity >= max} aria-label="Agregar uno">+</button>
          </div>
          <button type="button" disabled={max === 0} onClick={() => { add(product, quantity); setAdded(true); setQuantity(1); }}>
            {max === 0 ? 'Ya tienes todas las unidades' : 'Agregar al carrito'}
          </button>
        </div>}
        {added && <div className="notice success" role="status">Producto agregado. <button type="button" className="link-button" onClick={() => navigate('/tienda/carrito')}>Ver carrito →</button></div>}
        {inCart > 0 && !added && <p className="muted">Tienes {inCart} en tu carrito.</p>}
      </div>
    </article>
    {related.length > 0 && <section className="store-related" aria-labelledby="related-title">
      <h2 id="related-title">También en {product.category}</h2>
      <ul className="store-grid">{related.map(r => <li key={r.id} className="store-card">
        <Link to={`/tienda/producto/${r.id}`} className="store-card-link"><ProductCover name={r.name} category={r.category} /></Link>
        <div className="store-card-body"><h3><Link to={`/tienda/producto/${r.id}`}>{r.name}</Link></h3><div className="store-card-foot"><strong>{bs(r.price)}</strong></div></div>
      </li>)}</ul>
    </section>}
  </>;
}
