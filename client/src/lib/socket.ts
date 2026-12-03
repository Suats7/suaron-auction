import { io, type Socket } from 'socket.io-client';
import type { ParticipantRole } from '@suaron/shared';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      withCredentials: true,
    });
  }
  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}

const TOKEN_PREFIX = 'suaron_room_session_';
const MY_ROOMS_KEY = 'suaron_my_rooms_v1';

export interface StoredRoomSession {
  roomCode: string;
  playerToken: string;
  role: ParticipantRole;
  playerName: string;
}

export interface MyRoomEntry {
  roomCode: string;
  categoryName?: string;
  updatedAt: string;
}

export function saveRoomSession(
  session: StoredRoomSession,
  categoryName?: string
): void {
  try {
    const code = session.roomCode.toUpperCase();
    localStorage.setItem(`${TOKEN_PREFIX}${code}`, JSON.stringify(session));
    localStorage.setItem('suaron_last_room', code);

    const existing = listMyRooms().filter((r) => r.roomCode !== code);
    const updated: MyRoomEntry[] = [
      { roomCode: code, categoryName, updatedAt: new Date().toISOString() },
      ...existing,
    ].slice(0, 8);
    localStorage.setItem(MY_ROOMS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

export function listMyRooms(): MyRoomEntry[] {
  try {
    const raw = localStorage.getItem(MY_ROOMS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as MyRoomEntry[];
  } catch {
    return [];
  }
}

export function loadRoomSession(roomCode: string): StoredRoomSession | null {
  try {
    const raw = localStorage.getItem(
      `${TOKEN_PREFIX}${roomCode.toUpperCase()}`
    );
    if (!raw) return null;
    return JSON.parse(raw) as StoredRoomSession;
  } catch {
    return null;
  }
}

export function clearLastRoomCode(): void {
  try {
    localStorage.removeItem('suaron_last_room');
  } catch {
    // ignore
  }
}

export function getLastRoomCode(): string | null {
  try {
    return localStorage.getItem('suaron_last_room');
  } catch {
    return null;
  }
}
