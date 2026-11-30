import { useEffect } from 'react';
import { NavLink, Route, Routes, Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, RequireAuth, useAuth } from '../auth/AuthContext';
import { initials, roleLabels } from '../auth/session';
import { usePendingOnline } from '../auth/usePendingOnline';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { UsersPage } from '../pages/UsersPage';
import { AccountPage } from '../pages/AccountPage';
import { CartProvider } from '../store/cart';
import { StoreLayout } from '../store/StoreLayout';
import { StoreCatalogPage } from '../store/StoreCatalogPage';
import { StoreProductPage } from '../store/StoreProductPage';
import { CartPage } from '../store/CartPage';
import { MyMockupPage, MyOrderPage, MyOrdersPage } from '../store/MyOrdersPage';
import { HomePage } from '../pages/HomePage';
import { CatalogPage } from '../pages/CatalogPage';
import { ProductPage } from '../pages/ProductPage';
import { InventoryPage } from '../pages/InventoryPage';
import { AvailabilityPage } from '../pages/AvailabilityPage';
import SuppliersPage from '../features/sprint2/SuppliersPage';
import Compras from '../features/sprint2/components/compras/Compras';
import PedidosPage from '../pages/PedidosPage';
import PedidoDetallePage from '../pages/PedidoDetallePage';
import MaquetasPage from '../pages/MaquetasPage';
import MaquetaDetallePage from '../pages/MaquetaDetallePage';
import ClientesPage from '../pages/ClientesPage';
import ClienteHistorialPage from '../pages/ClienteHistorialPage';

const sections: { to: string; icon: string; label: string; title: string; adminOnly?: boolean; hidden?: boolean }[] = [
  { to: '/', icon: '🏠', label: 'Inicio', title: 'Panel principal' },
  { to: '/products', icon: '📖', label: 'Productos', title: 'Gestión de productos' },
  { to: '/inventory', icon: '📦', label: 'Inventario', title: 'Control de inventario' },
  { to: '/availability', icon: '🔎', label: 'Disponibilidad', title: 'Disponibilidad de productos' },
  { to: '/suppliers', icon: '🚚', label: 'Proveedores', title: 'Gestión de proveedores' },
  { to: '/purchases', icon: '🛒', label: 'Compras', title: 'Gestión de compras' },
  { to: '/orders', icon: '📋', label: 'Pedidos', title: 'Gestión de pedidos' },
  { to: '/maquetas', icon: '🧩', label: 'Maquetas', title: 'Gestión de maquetas' },
  { to: '/customers', icon: '👥', label: 'Clientes', title: 'Historial de clientes' },
  { to: '/users', icon: '🔐', label: 'Usuarios', title: 'Usuarios y accesos', adminOnly: true },
  { to: '/account', icon: '🙋', label: 'Mi cuenta', title: 'Mi cuenta', hidden: true },
];

function currentSection(pathname: string) {
  if (pathname === '/') return sections[0];
  return sections.find(s => s.to !== '/' && (pathname === s.to || pathname.startsWith(`${s.to}/`)))
    ?? { to: pathname, icon: '', label: 'Página no encontrada', title: 'Página no encontrada' };
}

const today = new Intl.DateTimeFormat('es-BO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

export function App() {
  return <AuthProvider><CartProvider>
    <Routes>
      <Route path="/login" element={<LoginPage/>}/>
      <Route path="/registro" element={<RegisterPage/>}/>
      <Route path="/tienda" element={<StoreLayout/>}>
        <Route index element={<StoreCatalogPage/>}/>
        <Route path="producto/:id" element={<StoreProductPage/>}/>
        <Route path="carrito" element={<CartPage/>}/>
        <Route path="mis-pedidos" element={<RequireAuth roles={['Customer']}><MyOrdersPage/></RequireAuth>}/>
        <Route path="mis-pedidos/:id" element={<RequireAuth roles={['Customer']}><MyOrderPage/></RequireAuth>}/>
        <Route path="maquetas/:id" element={<RequireAuth roles={['Customer']}><MyMockupPage/></RequireAuth>}/>
        <Route path="*" element={<div className="store-empty"><h3>Página no encontrada</h3><Link className="button" to="/tienda">Ir al catálogo</Link></div>}/>
      </Route>
      <Route path="/*" element={<RequireAuth roles={['Admin', 'Employee']}><StaffApp/></RequireAuth>}/>
    </Routes>
  </CartProvider></AuthProvider>;
}

/** Panel de gestión para administradores y personal de la librería. */
function StaffApp() {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'Admin';
  const userInitials = initials(user?.fullName ?? '');
  const signOut = () => { logout(); navigate('/login', { replace: true }); };
  const pending = usePendingOnline(Boolean(user), pathname);
  useEffect(() => { if (!pending.arrived) return; const t = window.setTimeout(pending.dismiss, 9000); return () => window.clearTimeout(t); }, [pending.arrived]);
  const section = currentSection(pathname);
  useEffect(() => { document.title = `${section.label} · La Central`; }, [section.label]);
  return <div className="app">
    <aside className="sidebar">
      <Link className="brand" to="/" aria-label="La Central, ir al inicio">
        <span className="brand-icon" aria-hidden="true">📚</span>
        <span className="brand-text"><strong>La Central</strong><small>LIBRERÍA</small></span>
      </Link>
      <p className="menu-label">MENÚ PRINCIPAL</p>
      <nav className="navigation" aria-label="Navegación principal">
        {sections.filter(s => !s.hidden && (!s.adminOnly || isAdmin)).map(s => <NavLink key={s.to} to={s.to} end={s.to === '/'} className="nav-item"
          aria-label={s.to === '/orders' && pending.count ? `${s.label}, ${pending.count} en línea por atender` : undefined}>
          <span aria-hidden="true">{s.icon}</span>{s.label}
          {s.to === '/orders' && pending.count > 0 && <span key={pending.count} className="nav-badge" aria-hidden="true">{pending.count > 99 ? '99+' : pending.count}</span>}
        </NavLink>)}
      </nav>
      <div className="sidebar-account">
        <div className="sidebar-user"><span className="avatar" aria-hidden="true">{userInitials}</span><div><strong title={user?.fullName}>{user?.fullName}</strong><small>{user && roleLabels[user.role]}</small></div></div>
        <div className="sidebar-actions"><Link to="/tienda">Ver tienda</Link><Link to="/account">Mi cuenta</Link><button type="button" onClick={signOut}>Cerrar sesión</button></div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div><span className="breadcrumb">Gestión / {section.label}</span><p className="topbar-title">{section.title}</p></div>
        <div className="topbar-right"><span className="date-label">{today.charAt(0).toUpperCase() + today.slice(1)}</span><Link to="/account" className="top-avatar" aria-label="Mi cuenta" title={user?.fullName}>{userInitials}</Link><button type="button" className="secondary topbar-logout" onClick={signOut}>Salir</button></div>
      </header>
      {pending.arrived > 0 && <div className="toast" role="status">
        <span className="toast-icon" aria-hidden="true">🛍️</span>
        <div><strong>{pending.arrived === 1 ? '¡Llegó un pedido nuevo!' : `¡Llegaron ${pending.arrived} pedidos nuevos!`}</strong><small>Desde la tienda en línea</small></div>
        <button type="button" onClick={() => { pending.dismiss(); navigate('/orders?online=1'); }}>Ver</button>
        <button type="button" className="toast-close" aria-label="Cerrar aviso" onClick={pending.dismiss}>×</button>
      </div>}
      <main>
        <div className="page-enter" key={pathname}>
          <Routes>
            <Route path="/" element={<HomePage/>}/>
            <Route path="/products" element={<CatalogPage/>}/>
            <Route path="/products/new" element={<ProductPage key="create" mode="create"/>}/>
            <Route path="/products/:id" element={<ProductPage key="detail" mode="detail"/>}/>
            <Route path="/products/:id/edit" element={<ProductPage key="edit" mode="edit"/>}/>
            <Route path="/inventory" element={<InventoryPage/>}/>
            <Route path="/availability" element={<AvailabilityPage/>}/>
            <Route path="/suppliers" element={<SuppliersPage/>}/>
            <Route path="/purchases" element={<Compras/>}/>
            <Route path="/orders" element={<PedidosPage />} />
            <Route path="/orders/:id" element={<PedidoDetallePage />} />
            <Route path="/maquetas" element={<MaquetasPage />} />
            <Route path="/maquetas/:id" element={<MaquetaDetallePage />} />
            <Route path="/customers" element={<ClientesPage />} />
            <Route path="/customers/:id" element={<ClienteHistorialPage />} />
            <Route path="/users" element={isAdmin ? <UsersPage/> : <div className="panel empty"><h1>Sin permiso</h1><p>Solo un administrador puede gestionar usuarios.</p><Link to="/">Volver al inicio</Link></div>}/>
            <Route path="/account" element={<AccountPage/>}/>
            <Route path="*" element={<div className="panel empty"><h1>Página no encontrada</h1><Link to="/">Volver al inicio</Link></div>}/>
          </Routes>
        </div>
      </main>
      <footer className="app-footer">La Central © 2026 · Sistema de gestión de librería · Solvex</footer>
    </div>
  </div>;
}
