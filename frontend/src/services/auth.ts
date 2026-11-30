import { request } from './http';
import type { AuthUser, Session } from '../auth/session';

export interface RegisterInput { fullName: string; email: string; phone?: string; password: string }
export interface UserInput { fullName: string; email: string; password: string; role: 'Admin' | 'Employee' }

const post = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) });

export const authApi = {
  login: (email: string, password: string) => request<Session>('/auth/login', post({ email, password })),
  register: (input: RegisterInput) => request<Session>('/auth/register', post(input)),
  me: (signal?: AbortSignal) => request<AuthUser>('/auth/me', { signal }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('/auth/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
};

export const usersApi = {
  list: (signal?: AbortSignal) => request<AuthUser[]>('/users', { signal }),
  create: (input: UserInput) => request<AuthUser>('/users', post(input)),
  setStatus: (id: number, isActive: boolean) => request<AuthUser>(`/users/${id}/status`, { method: 'PUT', body: JSON.stringify({ isActive }) }),
  resetPassword: (id: number, newPassword: string) => request<void>(`/users/${id}/password`, { method: 'PUT', body: JSON.stringify({ newPassword }) }),
};
