import { clearSession, getToken, SESSION_ENDED } from '../auth/session';

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const base = import.meta.env.VITE_API_BASE_URL;
  if (!base) throw new Error('Configura VITE_API_BASE_URL en frontend/.env.');
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(`${base.replace(/\/$/, '')}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options?.headers },
    });
  }
  catch (error) { if (error instanceof DOMException && error.name === 'AbortError') throw error; throw new Error('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo nuevamente.'); }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    if (response.status === 401 && token) {
      // El token expiró o dejó de ser válido: se cierra la sesión y la app vuelve al login.
      clearSession();
      window.dispatchEvent(new Event(SESSION_ENDED));
      throw new ApiError('Tu sesión terminó. Vuelve a iniciar sesión.', 401);
    }
    if (response.status === 403 && !problem?.title) throw new ApiError('No tienes permiso para realizar esta acción.', 403);
    const validation = problem?.errors ? Object.values(problem.errors).flat().join(' ') : '';
    throw new ApiError(validation || problem?.title || `Error del servidor (${response.status}).`, response.status);
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
