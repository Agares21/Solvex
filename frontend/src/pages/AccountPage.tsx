import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { roleLabels } from '../auth/session';
import { authApi } from '../services/auth';
import { PasswordField } from './LoginPage';
import '../styles/auth.css';

/** Datos de la cuenta actual y cambio de contraseña. */
export function AccountPage() {
  const { user } = useAuth();
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [confirm, setConfirm] = useState('');
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [saving, setSaving] = useState(false);
  if (!user) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    if (next.length < 8) { setError('La nueva contraseña debe tener al menos 8 caracteres.'); return; }
    if (next !== confirm) { setError('Las contraseñas nuevas no coinciden.'); return; }
    setSaving(true); setError('');
    try {
      await authApi.changePassword(current, next);
      setCurrent(''); setNext(''); setConfirm('');
      setMessage('Contraseña actualizada.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña.'); }
    finally { setSaving(false); }
  }

  return <div>
    <div className="page-heading" data-icon="🙋">
      <div><p className="eyebrow">MI CUENTA</p><h1>{user.fullName}</h1><p className="muted">{user.email} · {roleLabels[user.role]}</p></div>
    </div>
    <section className="panel account-card" aria-labelledby="password-title">
      <h2 id="password-title">Cambiar contraseña</h2>
      {message && <div className="notice success" role="status">{message}</div>}
      {error && <div className="notice error" role="alert">{error}</div>}
      <form className="auth-form" onSubmit={submit} noValidate>
        <PasswordField id="acc-current" label="Contraseña actual" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField id="acc-new" label="Nueva contraseña" value={next} onChange={setNext} autoComplete="new-password" />
        <PasswordField id="acc-confirm" label="Repite la nueva contraseña" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        <button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar contraseña'}</button>
      </form>
    </section>
  </div>;
}
