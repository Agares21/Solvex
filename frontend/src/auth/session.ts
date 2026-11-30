export type Role = 'Admin' | 'Employee' | 'Customer';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  customerId: number | null;
}

export interface Session { token: string; expiresAt: string; user: AuthUser }

const KEY = 'lacentral.session';
/** Evento que avisa a la interfaz que la sesión terminó (expiró o el servidor la rechazó). */
export const SESSION_ENDED = 'lacentral:session-ended';

export const roleLabels: Record<Role, string> = { Admin: 'Administrador', Employee: 'Personal de librería', Customer: 'Cliente' };
export const isStaff = (user: AuthUser | null | undefined) => user?.role === 'Admin' || user?.role === 'Employee';

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    if (!session?.token || !session.user || new Date(session.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function saveSession(session: Session) {
  try { localStorage.setItem(KEY, JSON.stringify(session)); } catch { /* almacenamiento no disponible: la sesión dura lo que la pestaña */ }
}

export function clearSession() {
  try { localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ }
}

export const getToken = () => readSession()?.token ?? null;

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('') || '?';
}
