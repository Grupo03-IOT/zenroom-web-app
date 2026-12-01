import { patch, post, request } from '../../../shared/api/http'
import type { Device, Gateway, LiveSample, Reading, Room, RoomMembership, RoomType, Site } from '../domain/models'
import { defaultRoomType, defaultRoomTypeData, normalizeSite } from '../domain/models'

export const monitoringApi = {
  sites: async (token: string) => { const sites = await request<Site[]>('/api/v1/sites', {}, token); return Array.isArray(sites) ? sites.map(normalizeSite) : sites },
  rooms: (token: string) => request<Room[]>('/api/v1/rooms', {}, token),
  devices: (token: string) => request<Device[]>('/api/v1/devices', {}, token),
  gateways: (token: string) => request<Gateway[]>('/api/v1/edges', {}, token),
  room: (token: string, id: string) => request<Room>(`/api/v1/rooms/${id}`, {}, token),
  roomTypes: (token: string, siteId: string) => request<RoomType[]>(`/api/v1/sites/${siteId}/room-types`, {}, token),
  createSite: (token: string, site: Omit<Site, 'id'>) => post<Site>('/api/v1/sites', site, token),
  createRoomType: (token: string, siteId: string, data: Pick<RoomType, 'code' | 'displayName' | 'description'>) => post<RoomType>(`/api/v1/sites/${siteId}/room-types`, data, token),
  classifyRoom: (token: string, roomId: string, roomTypeId: string) => patch<Room>(`/api/v1/rooms/${roomId}`, { roomTypeId }, token),
  createRoom: (token: string, data: { siteId: string; displayName: string; roomTypeId?: string; capacity?: number }) => post<Room>('/api/v1/rooms', data, token),
  updateRoom: (token: string, roomId: string, data: { roomTypeId?: string; capacity?: number }) => patch<Room>(`/api/v1/rooms/${roomId}`, data, token),
  // Borrado lógico: la sala desaparece, su historial se conserva y sus dispositivos se borran con ella.
  deleteRoom: (token: string, roomId: string) => request<void>(`/api/v1/rooms/${roomId}`, { method: 'DELETE' }, token),
  registerDevice: (token: string, data: { code: string; roomId: string }) => post<Device>('/api/v1/devices', data, token),
  reassignDevice: (token: string, deviceId: string, roomId: string, confirmReassign = false) => patch<Device>(`/api/v1/devices/${deviceId}`, confirmReassign ? { roomId, confirmReassign } : { roomId }, token),
  // Un miembro se une a un coworking para aparecer en la lista de su administrador.
  joinedSites: (token: string) => request<string[]>('/api/v1/sites/joined', {}, token),
  joinSite: (token: string, siteId: string) => request<void>(`/api/v1/sites/${siteId}/membership`, { method: 'POST' }, token),
  leaveSite: (token: string, siteId: string) => request<void>(`/api/v1/sites/${siteId}/membership`, { method: 'DELETE' }, token),
  // Un miembro ocupa una sala a la vez; con ella aparece en la lista de miembros de su coworking.
  joinedRoom: (token: string) => request<RoomMembership | undefined>('/api/v1/rooms/joined', {}, token),
  joinRoom: (token: string, roomId: string) => request<RoomMembership | undefined>(`/api/v1/rooms/${roomId}/membership`, { method: 'POST' }, token),
  leaveRoom: (token: string) => request<void>('/api/v1/rooms/membership', { method: 'DELETE' }, token),
  roomMembers: (token: string) => request<RoomMembership[]>('/api/v1/rooms/members', {}, token),
  // 204 (undefined) si la sala no tiene muestra en vivo.
  liveSample: (token: string, roomId: string) => request<LiveSample | undefined>(`/api/v1/rooms/${roomId}/live`, {}, token),
  readings: (token: string, roomId: string, from: string, to: string) => request<Reading[]>(`/api/v1/rooms/${roomId}/readings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, {}, token),
}

/** Tipo interno de las salas del local; se crea si el local aún no tiene ninguno. */
export async function ensureDefaultRoomType(token: string, siteId: string, known?: RoomType[]): Promise<RoomType> {
  const types = known ?? await monitoringApi.roomTypes(token, siteId)
  return defaultRoomType(types) ?? monitoringApi.createRoomType(token, siteId, defaultRoomTypeData)
}
