import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { initials, isStaff } from '../auth/session';
import { useCart } from './cart';
import '../styles/store.css';

/** Cabecera y pie de la tienda en línea, compartidos por todas sus páginas. */
export function StoreLayout() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  useEffect(() => { setSearch(params.get('q') ?? ''); }, [params]);
  useEffect(() => { window.scrollTo?.(0, 0); }, [pathname]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams(pathname === '/tienda' ? params : undefined);
    if (search.trim()) next.set('q', search.trim()); else next.delete('q');
    navigate(`/tienda${next.toString() ? `?${next}` : ''}`);
  }

  return <div className="store">
    <header className="store-header">
      <div className="store-header-inner">
        <Link to="/tienda" className="store-logo" aria-label="La Central, ir al catálogo">
          <span className="brand-icon" aria-hidden="true">📚</span>
          <span><strong>La Central</strong><small>LIBRERÍA</small></span>
        </Link>
        <form className="store-search" role="search" onSubmit={submit}>
          <label className="sr-only" htmlFor="store-search">Buscar en el catálogo</label>
          <input id="store-search" type="search" placeholder="Busca cuadernos, colores, libros…" value={search} onChange={e => setSearch(e.target.value)} />
          <button type="submit" aria-label="Buscar">🔍</button>
        </form>
        <nav className="store-nav" aria-label="Tienda">
          {user?.role === 'Customer' && <NavLink to="/tienda/mis-pedidos">Mis pedidos</NavLink>}
          {isStaff(user) && <Link to="/">Panel de gestión</Link>}
          <Link to="/tienda/carrito" className="store-cart" aria-label={`Carrito, ${count} productos`}>
            🛒<span className="store-cart-label">Carrito</span>{count > 0 && <span className="store-cart-count">{count > 99 ? '99+' : count}</span>}
          </Link>
          {user
            ? <div className="store-user">
              <span className="store-avatar" title={user.fullName} aria-hidden="true">{initials(user.fullName)}</span>
              <button type="button" className="secondary" onClick={() => { logout(); navigate('/tienda'); }}>Salir</button>
            </div>
            : <Link to="/login" state={{ from: pathname }} className="button store-login">Ingresar</Link>}
        </nav>
      </div>
    </header>
    <main className="store-main"><Outlet /></main>
    <footer className="store-footer">
      <div>
        <strong>La Central · Librería</strong>
        <p>Útiles escolares, libros, material de oficina y maquetas a pedido.</p>
      </div>
      <div>
        <strong>¿Necesitas una maqueta?</strong>
        <p>Pídela en mostrador o por teléfono; podrás seguir su avance en «Mis pedidos».</p>
      </div>
      <p className="store-footer-copy">© 2026 La Central · Sistema Solvex</p>
    </footer>
  </div>;
}
