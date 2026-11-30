import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../auth/AuthContext';
import { AuthLayout, PasswordField } from './LoginPage';

/** Registro de clientes para comprar y hacer pedidos desde el catálogo. */
export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '' });
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState('');
  const [error, setError] = useState(''), [sending, setSending] = useState(false);

  if (user) return <Navigate to={homeFor(user)} replace />;
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [key]: e.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.fullName.trim() || !form.email.trim()) { setError('Completa tu nombre y correo.'); return; }
    if (password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    if (password !== confirm) { setError('Las contraseñas no coinciden.'); return; }
    setSending(true); setError('');
    try {
      const created = await register({ fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone.trim() || undefined, password });
      navigate(homeFor(created), { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la cuenta.');
      setSending(false);
    }
  }

  return <AuthLayout title="Crea tu cuenta" subtitle="Regístrate para consultar el catálogo y hacer pedidos.">
    {error && <div className="notice error" role="alert">{error}</div>}
    <form className="auth-form" onSubmit={submit} noValidate>
      <div className="auth-field"><label htmlFor="reg-name">Nombre completo</label>
        <input id="reg-name" value={form.fullName} onChange={set('fullName')} autoComplete="name" required autoFocus /></div>
      <div className="auth-field"><label htmlFor="reg-email">Correo electrónico</label>
        <input id="reg-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></div>
      <div className="auth-field"><label htmlFor="reg-phone">Teléfono <span className="muted">(opcional)</span></label>
        <input id="reg-phone" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="70000000" /></div>
      <PasswordField id="reg-password" label="Contraseña (mínimo 8 caracteres)" value={password} onChange={setPassword} autoComplete="new-password" />
      <PasswordField id="reg-confirm" label="Repite la contraseña" value={confirm} onChange={setConfirm} autoComplete="new-password" />
      <button type="submit" className="auth-submit" disabled={sending}>{sending ? 'Creando cuenta…' : 'Crear cuenta'}</button>
    </form>
    <p className="auth-switch">¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link></p>
    <p className="auth-switch"><Link to="/tienda">Ver el catálogo →</Link></p>
  </AuthLayout>;
}
