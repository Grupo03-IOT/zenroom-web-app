import { ApiError, loginErrorMessage, patch, post, request } from '../../../shared/api/http'
import { sessionFromJwt } from '../domain/session'

interface TokenResource { accessToken: string; tokenType: string; expiresIn: number }
export interface UserResource { id: string; email: string; displayName: string; active: boolean; roles: string[] }
// siteCode: local al que la credencial envía datos; null en credenciales anteriores sin atar.
export interface EdgeCredential { id: string; code: string; active: boolean; scopes: string[]; apiKey?: string; siteCode?: string | null }

export async function signIn(email: string, password: string) {
  let result: TokenResource
  try {
    result = await post<TokenResource>('/api/v1/auth/login', { email, password })
  } catch (cause) {
    const message = loginErrorMessage(cause)
    if (message && cause instanceof ApiError) throw new ApiError(cause.status, message, cause.code)
    throw cause
  }
  return sessionFromJwt(result.accessToken, result.expiresIn)
}

export function signUp(email: string, password: string, displayName: string) {
  return post<UserResource>('/api/v1/users', { email, password, displayName })
}

export function signUpAdmin(email: string, password: string, displayName: string) {
  return post<UserResource>('/api/v1/auth/sign-up/admin', { email, password, displayName })
}

// El latido permite que Cloud publique la salud y la cola de subida del Edge;
// alerts:write le permite subir las alertas que abre y cierra (POST /api/v1/alerts/events).
// Las credenciales emitidas antes conservan sus permisos: hay que recrearlas para subir alertas.
export const edgeCredentialScopes = ['readings:write', 'thresholds:read', 'edges:heartbeat', 'alerts:write'] as const

export function createEdgeCredential(token: string, code: string, siteCode: string) {
  return post<EdgeCredential & { apiKey: string }>(
    '/api/v1/credentials', { code, scopes: [...edgeCredentialScopes], siteCode }, token,
  )
}

// Perfil de la cuenta que inició sesión.
export const getMe = (token: string) => request<UserResource>('/api/v1/users/me', {}, token)
export const updateMe = (token: string, displayName: string) => patch<UserResource>('/api/v1/users/me', { displayName }, token)
export const changePassword = (token: string, currentPassword: string, newPassword: string) =>
  post<void>('/api/v1/users/me/password', { currentPassword, newPassword }, token)

export const listUsers = (token: string) => request<UserResource[]>('/api/v1/users', {}, token)
export const listEdgeCredentials = (token: string) => request<EdgeCredential[]>('/api/v1/credentials', {}, token)
export const revokeEdgeCredential = (token: string, id: string) => request<void>(`/api/v1/credentials/${encodeURIComponent(id)}`, { method: 'DELETE' }, token)

export const setUserActive = (token: string, id: string, active: boolean) => patch<UserResource>(`/api/v1/users/${encodeURIComponent(id)}`, { active }, token)
