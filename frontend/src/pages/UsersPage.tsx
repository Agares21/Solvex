import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { roleLabels, type AuthUser, type Role } from '../auth/session';
import { usersApi, type UserInput } from '../services/auth';
import '../styles/auth.css';

const filters: { value: Role | 'all'; label: string }[] = [
  { value: 'all', label: 'Todos' }, { value: 'Admin', label: 'Administradores' }, { value: 'Employee', label: 'Personal' }, { value: 'Customer', label: 'Clientes' },
];
const emptyForm: UserInput = { fullName: '', email: '', password: '', role: 'Employee' };
const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Nunca';

/** Administración de cuentas: alta de personal y activación o bloqueo de accesos. */
export function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [filter, setFilter] = useState<Role | 'all'>('all');
  const [form, setForm] = useState<UserInput>(emptyForm), [formError, setFormError] = useState(''), [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [resetting, setResetting] = useState<AuthUser | null>(null), [newPassword, setNewPassword] = useState(''), [resetError, setResetError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    usersApi.list(controller.signal).then(setUsers)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!form.fullName.trim() || !form.email.trim()) { setFormError('Completa el nombre y el correo.'); return; }
    if (form.password.length < 8) { setFormError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setSaving(true); setFormError(''); setMessage('');
    try {
      const created = await usersApi.create({ ...form, fullName: form.fullName.trim(), email: form.email.trim() });
      setUsers(list => [...list, created]);
      setForm(emptyForm);
      setMessage(`Cuenta de ${created.fullName} creada. Comparte la contraseña inicial de forma privada.`);
    } catch (e) { setFormError(e instanceof Error ? e.message : 'No se pudo crear la cuenta.'); }
    finally { setSaving(false); }
  }

  async function toggle(target: AuthUser) {
    setBusyId(target.id); setError(''); setMessage('');
    try {
      const updated = await usersApi.setStatus(target.id, !target.isActive);
      setUsers(list => list.map(u => u.id === updated.id ? updated : u));
      setMessage(`${updated.fullName} ${updated.isActive ? 'puede volver a ingresar' : 'ya no puede ingresar'}.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar la cuenta.'); }
    finally { setBusyId(null); }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    if (!resetting) return;
    if (newPassword.length < 8) { setResetError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setBusyId(resetting.id); setResetError(''); setMessage('');
    try {
      await usersApi.resetPassword(resetting.id, newPassword);
      setMessage(`Nueva contraseña asignada a ${resetting.fullName}. Compártela de forma privada y pídele que la cambie en «Mi cuenta».`);
      setResetting(null); setNewPassword('');
    } catch (e) { setResetError(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña.'); }
    finally { setBusyId(null); }
  }

  const visible = filter === 'all' ? users : users.filter(u => u.role === filter);

  return <div>
    <div className="page-heading" data-icon="🔐">
      <div><p className="eyebrow">USUARIOS Y ACCESOS</p><h1>Quién entra al sistema.</h1><p className="muted">Crea cuentas para el personal y bloquea los accesos que ya no se usan.</p></div>
    </div>
    {message && <div className="notice success" role="status">{message}</div>}
    {error && <div className="notice error" role="alert">{error}</div>}
    <div className="users-layout">
      <section className="panel" aria-labelledby="users-title">
        <h2 id="users-title">Cuentas registradas</h2>
        <div className="users-filter" role="group" aria-label="Filtrar por rol">
          {filters.map(f => <button key={f.value} type="button" className="secondary" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>{f.label}</button>)}
        </div>
        {loading ? <p className="notice" role="status">Cargando usuarios…</p> : visible.length === 0 ? <p className="muted">No hay cuentas con este rol.</p> :
          <div className="table-scroll"><table className="users-table">
            <thead><tr><th>Usuario</th><th>Rol</th><th>Último ingreso</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>{visible.map(u => <tr key={u.id}>
              <td><strong>{u.fullName}</strong>{u.id === me?.id && ' (tú)'}<small>{u.email}</small></td>
              <td><span className={`role-pill ${u.role}`}>{roleLabels[u.role]}</span></td>
              <td>{formatDate(u.lastLoginAt)}</td>
              <td>{u.isActive ? 'Activo' : <span className="status-off">Bloqueado</span>}</td>
              <td className="users-actions">{u.id !== me?.id && <>
                <button type="button" className="secondary" disabled={busyId === u.id} onClick={() => { setResetting(u); setNewPassword(''); setResetError(''); }}>Restablecer contraseña</button>
                <button type="button" className={`secondary${u.isActive ? ' danger' : ''}`} disabled={busyId === u.id} onClick={() => toggle(u)}>{u.isActive ? 'Bloquear' : 'Activar'}</button>
              </>}</td>
            </tr>)}</tbody>
          </table></div>}
        {resetting && <form className="users-reset" onSubmit={resetPassword} noValidate aria-label={`Restablecer contraseña de ${resetting.fullName}`}>
          <strong>Nueva contraseña para {resetting.fullName}</strong>
          <p className="muted">Úsalo cuando alguien olvidó su contraseña. La anterior deja de funcionar.</p>
          {resetError && <div className="notice error" role="alert">{resetError}</div>}
          <label>Contraseña nueva<input type="text" value={newPassword} onChange={e => setNewPassword(e.target.value)} autoComplete="off" autoFocus /></label>
          <div className="actions"><button type="submit" disabled={busyId === resetting.id}>{busyId === resetting.id ? 'Guardando…' : 'Asignar contraseña'}</button>
            <button type="button" className="secondary" onClick={() => setResetting(null)}>Cancelar</button></div>
        </form>}
      </section>
      <section className="panel" aria-labelledby="new-user-title">
        <h2 id="new-user-title">Nueva cuenta de personal</h2>
        {formError && <div className="notice error" role="alert">{formError}</div>}
        <form className="users-form" onSubmit={create} noValidate>
          <label>Nombre completo<input value={form.fullName} onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))} autoComplete="off" /></label>
          <label>Correo<input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} autoComplete="off" /></label>
          <label>Contraseña inicial<input type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} autoComplete="new-password" /></label>
          <label>Rol<select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value as UserInput['role'] }))}>
            <option value="Employee">Personal de librería</option><option value="Admin">Administrador</option>
          </select></label>
          <button type="submit" disabled={saving}>{saving ? 'Creando…' : 'Crear cuenta'}</button>
        </form>
      </section>
    </div>
  </div>;
}
