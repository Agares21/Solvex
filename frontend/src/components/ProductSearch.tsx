import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { formatBs } from '../utils/money';
import './ProductSearch.css';

export interface SearchableProduct { id: number; code: string; name: string; category?: string | null; price?: number; stock?: number | null }

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca coincidencias en nombre, código y categoría; todas las palabras escritas deben aparecer. */
export function matchProducts<T extends SearchableProduct>(products: T[], query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return products;
  return products.filter(p => {
    const haystack = normalize(`${p.name} ${p.code} ${p.category ?? ''}`);
    return words.every(w => haystack.includes(w));
  });
}

/**
 * Buscador para agregar productos a una lista (pedidos, disponibilidad…).
 * Se escribe parte del nombre, código o categoría y se elige con clic o con ↑ ↓ Enter.
 */
export function ProductSearch<T extends SearchableProduct>({ products, excludedIds = [], onPick, label = 'Buscar producto', placeholder = 'Escribe nombre, código o categoría…', showStock = true }: {
  products: T[]; excludedIds?: number[]; onPick: (product: T) => void; label?: string; placeholder?: string; showStock?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => matchProducts(products, query).slice(0, 8), [products, query]);
  const isAdded = (p: T) => excludedIds.includes(p.id);

  function pick(product: T | undefined) {
    if (!product || isAdded(product)) return;
    onPick(product);
    // Se cierra la lista para que no tape lo agregado; vuelve a abrirse al escribir o con ↓.
    setQuery(''); setActive(0); setOpen(false);
    input.current?.focus();
  }

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive(a => Math.min(a + 1, results.length - 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (event.key === 'Enter') { if (open && results.length) { event.preventDefault(); pick(results[active]); } }
    else if (event.key === 'Escape') setOpen(false);
  }

  return <div className="product-search">
    <label htmlFor={`${id}-input`}>{label}</label>
    <div className="product-search-box">
      <span aria-hidden="true">🔍</span>
      <input ref={input} id={`${id}-input`} type="search" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `${id}-opt-${results[active]!.id}` : undefined}
        value={query} placeholder={placeholder} autoComplete="off"
        onChange={e => { setQuery(e.target.value); setActive(0); setOpen(true); }} onClick={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)} onKeyDown={keys} />
    </div>
    {open && <ul className="product-search-list" id={`${id}-list`} role="listbox" aria-label="Resultados">
      {results.length === 0
        ? <li className="product-search-empty">No hay productos que coincidan con «{query}».</li>
        : results.map((p, i) => {
          const added = isAdded(p);
          const out = p.stock != null && p.stock <= 0;
          return <li key={p.id} id={`${id}-opt-${p.id}`} role="option" aria-selected={i === active} aria-disabled={added}
            className={`${i === active ? 'active' : ''} ${added ? 'added' : ''}`}
            onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(p)}>
            <span className="product-search-main"><strong>{p.name}</strong><small>{p.code}{p.category ? ` · ${p.category}` : ''}</small></span>
            {p.price != null && <span className="product-search-price">{formatBs(p.price)}</span>}
            {showStock && p.stock != null && <span className={`product-search-stock ${out ? 'out' : p.stock <= 5 ? 'low' : ''}`}>{out ? 'Sin stock' : `${p.stock} u.`}</span>}
            {added && <span className="product-search-added">✓ En la lista</span>}
          </li>;
        })}
    </ul>}
  </div>;
}
