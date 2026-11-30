import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../auth/AuthContext';
import { isStaff } from '../auth/session';
import '../styles/auth.css';

/** Marco compartido por las pantallas de acceso: panel de marca a la izquierda y formulario a la derecha. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · La Central`; }, [title]);
  return <div className="auth-page">
    <aside className="auth-brand" aria-hidden="true">
      <div className="auth-brand-top">
        <span className="brand-icon">📚</span>
        <span className="brand-text"><strong>La Central</strong><small>LIBRERÍA</small></span>
      </div>
      <div className="auth-shelf">
        {['#f5c542', '#e99142', '#d94b43', '#8fb3e0', '#f5c542', '#fff1c4', '#e99142'].map((c, i) =>
          <span key={i} style={{ background: c, height: `${62 + ((i * 37) % 38)}%` }} />)}
      </div>
      <blockquote>Útiles, libros y maquetas para cada etapa escolar, en un solo lugar.</blockquote>
      <p className="auth-brand-foot">Sistema de gestión · Solvex</p>
    </aside>
    <main className="auth-main">
      <div className="auth-card">
        <Link className="auth-mobile-brand" to="/login"><span className="brand-icon" aria-hidden="true">📚</span><strong>La Central</strong></Link>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
      </div>
    </main>
  </div>;
}

export function PasswordField({ label, value, onChange, autoComplete, id }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; id: string }) {
  const [visible, setVisible] = useState(false);
  return <div className="auth-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-input">
      <input id={id} type={visible ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} autoComplete={autoComplete} required />
      <button type="button" className="password-toggle" onClick={() => setVisible(v => !v)} aria-pressed={visible} aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
        {visible ? 'Ocultar' : 'Mostrar'}
      </button>
    </div>
  </div>;
}

export function LoginPage() {
  const { user, login, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [sending, setSending] = useState(false);

  if (user) return <Navigate to={homeFor(user)} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) { setError('Ingresa tu correo y contraseña.'); return; }
    setSending(true); setError('');
    try {
      const signedIn = await login(email, password);
      // Vuelve a la página pedida solo si corresponde al rol del usuario.
      const target = from && from !== '/login' && (isStaff(signedIn) !== from.startsWith('/tienda')) ? from : homeFor(signedIn);
      navigate(target, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión.');
      setSending(false);
    }
  }

  return <AuthLayout title="Bienvenido de nuevo" subtitle="Ingresa con tu cuenta para continuar.">
    {notice && !error && <div className="notice" role="status">{notice}</div>}
    {error && <div className="notice error" role="alert">{error}</div>}
    <form className="auth-form" onSubmit={submit} noValidate>
      <div className="auth-field">
        <label htmlFor="login-email">Correo electrónico</label>
        <input id="login-email" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" placeholder="tucorreo@ejemplo.com" required autoFocus />
      </div>
      <PasswordField id="login-password" label="Contraseña" value={password} onChange={setPassword} autoComplete="current-password" />
      <button type="submit" className="auth-submit" disabled={sending}>{sending ? 'Ingresando…' : 'Iniciar sesión'}</button>
    </form>
    <p className="auth-switch">¿Eres cliente y aún no tienes cuenta? <Link to="/registro">Crea tu cuenta</Link></p>
    <p className="auth-switch"><Link to="/tienda">Ver el catálogo sin iniciar sesión →</Link></p>
    {import.meta.env.DEV && <p className="auth-dev-hint">Desarrollo: el administrador inicial es <code>admin@lacentral.bo</code> (ver README).</p>}
  </AuthLayout>;
}
