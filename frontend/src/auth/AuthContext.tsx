import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { authApi, type RegisterInput } from '../services/auth';
import { ApiError } from '../services/http';
import { clearSession, isStaff, readSession, saveSession, SESSION_ENDED, type AuthUser, type Role, type Session } from './session';

interface AuthState {
  user: AuthUser | null;
  /** Mensaje que se muestra en el login cuando la sesión terminó sola. */
  notice: string;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readSession()?.user ?? null);
  const [notice, setNotice] = useState('');

  const start = useCallback((session: Session) => {
    saveSession(session); setNotice(''); setUser(session.user);
    return session.user;
  }, []);

  useEffect(() => {
    const ended = () => { setUser(null); setNotice('Tu sesión terminó. Vuelve a iniciar sesión.'); };
    window.addEventListener(SESSION_ENDED, ended);
    // Comprueba en el servidor que la cuenta siga activa y actualiza nombre o rol.
    const session = readSession();
    const controller = new AbortController();
    if (session) authApi.me(controller.signal).then(fresh => {
      saveSession({ ...session, user: fresh }); setUser(fresh);
    }).catch(error => {
      if (error instanceof ApiError && error.status === 403) { clearSession(); setUser(null); setNotice(error.message); }
    });
    // Cierra la sesión cuando vence el token aunque la pestaña quede abierta.
    const timer = session ? window.setTimeout(() => { clearSession(); ended(); }, Math.min(new Date(session.expiresAt).getTime() - Date.now(), 2 ** 31 - 1)) : undefined;
    return () => { window.removeEventListener(SESSION_ENDED, ended); controller.abort(); window.clearTimeout(timer); };
  }, []);

  const value = useMemo<AuthState>(() => ({
    user, notice,
    login: async (email, password) => start(await authApi.login(email.trim(), password)),
    register: async input => start(await authApi.register(input)),
    logout: () => { clearSession(); setNotice(''); setUser(null); },
  }), [user, notice, start]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider.');
  return context;
}

/** Página de inicio que corresponde a cada rol después de iniciar sesión. */
export const homeFor = (user: AuthUser) => (isStaff(user) ? '/' : '/tienda');

/** Protege una sección: sin sesión manda al login y con otro rol manda a su propia página de inicio. */
export function RequireAuth({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  return <>{children}</>;
}
