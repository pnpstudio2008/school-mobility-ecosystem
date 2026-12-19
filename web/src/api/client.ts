import { io, Socket } from 'socket.io-client';
import { AuthUser } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export function getToken(): string | null {
  return localStorage.getItem('sme_token');
}

export function setSession(token: string, user: AuthUser) {
  localStorage.setItem('sme_token', token);
  localStorage.setItem('sme_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('sme_token');
  localStorage.removeItem('sme_user');
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem('sme_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      errMsg = body.message
        ? Array.isArray(body.message)
          ? body.message.join(', ')
          : body.message
        : errMsg;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMsg);
  }
  return res.json() as Promise<T>;
}

export function createRealtimeSocket(token: string): Socket {
  const wsUrl = import.meta.env.VITE_WS_URL || undefined;
  return io(wsUrl || window.location.origin, {
    auth: { token: `Bearer ${token}` },
    transports: ['websocket', 'polling'],
  });
}
