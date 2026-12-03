import type { Server, Socket } from 'socket.io';
import {
  declareWinnerSchema,
  formatZodError,
  joinRoomSchema,
  partialGameSettingsSchema,
  placeBidSchema,
  passTurnSchema,
  updatePlayerNamesSchema,
  type GameSettings,
  type ParticipantRole,
  type SocketActionResponse,
} from '@suaron/shared';
import type { RoomManager } from '../engine/roomManager.ts';
import { createSocketRateLimiter } from '../middleware/security.ts';

interface SocketSessionData {
  roomCode?: string;
  role?: ParticipantRole;
  playerToken?: string;
}

type AckFn<T> = ((res: T) => void) | undefined;

function extractToken(
  socket: Socket,
  payload?: { playerToken?: unknown }
): string | undefined {
  if (payload && typeof payload.playerToken === 'string' && payload.playerToken) {
    return payload.playerToken;
  }
  const data = socket.data as SocketSessionData;
  return data.playerToken;
}

function extractRoomCode(
  socket: Socket,
  payload?: { roomCode?: unknown }
): string {
  if (payload && typeof payload.roomCode === 'string' && payload.roomCode.trim()) {
    return payload.roomCode.trim().toUpperCase();
  }
  const data = socket.data as SocketSessionData;
  return data.roomCode ?? '';
}

export function registerSocketHandlers(
  io: Server,
  roomManager: RoomManager
): void {
  const rateLimiter = createSocketRateLimiter({ maxEvents: 35, windowMs: 5000 });

  roomManager.setUpdateListener((roomCode, state, summary) => {
    io.to(roomCode).emit('room:state', { state, summary });
  });

  io.on('connection', (socket) => {
    const sessionData = socket.data as SocketSessionData;

    const guarded = <TPayload, TResult extends { ok: boolean; error?: string }>(
      handler: (payload: TPayload, ack?: AckFn<TResult>) => Promise<void>
    ) => {
      return async (payload: TPayload, ack?: AckFn<TResult>) => {
        if (!rateLimiter.allow(socket.id)) {
          ack?.({
            ok: false,
            error: 'Çok hızlı işlem gönderiyorsunuz. Lütfen birkaç saniye bekleyin.',
          } as TResult);
          return;
        }
        try {
          await handler(payload, ack);
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : 'İşlem sırasında beklenmeyen sunucu hatası.';
          ack?.({ ok: false, error: message } as TResult);
        }
      };
    };

    socket.on(
      'room:join',
      guarded<unknown, { ok: boolean; error?: string }>(
        async (rawPayload, ack) => {
          const parsed = joinRoomSchema.safeParse(rawPayload);
          if (!parsed.success) {
            ack?.({ ok: false, error: formatZodError(parsed.error) });
            return;
          }

          const code = parsed.data.roomCode.toUpperCase();
          const result = await roomManager.joinRoom({
            roomCode: code,
            playerName: parsed.data.playerName,
            preferredRole: parsed.data.preferredRole,
            playerToken: parsed.data.playerToken,
          });

          if (!result.ok || !result.state) {
            ack?.(result);
            return;
          }

          if (sessionData.roomCode && sessionData.roomCode !== code) {
            await socket.leave(sessionData.roomCode);
          }

          sessionData.roomCode = code;
          sessionData.role = result.role;
          sessionData.playerToken = result.playerToken;
          await socket.join(code);

          ack?.(result);
        }
      )
    );

    socket.on(
      'room:update_settings',
      guarded<
        {
          roomCode?: string;
          playerToken?: string;
          settings?: Partial<GameSettings>;
        },
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const parsed = partialGameSettingsSchema.safeParse(rawPayload?.settings);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }
        const res = await roomManager.updateSettings(
          roomCode,
          parsed.data,
          token
        );
        ack?.(res);
      })
    );

    socket.on(
      'room:update_names',
      guarded<
        {
          roomCode?: string;
          playerToken?: string;
          blueName?: string;
          redName?: string;
        },
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const parsed = updatePlayerNamesSchema.safeParse({
          ...rawPayload,
          roomCode,
        });
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }
        const res = await roomManager.updateNames(
          roomCode,
          { blueName: parsed.data.blueName, redName: parsed.data.redName },
          token
        );
        ack?.(res);
      })
    );

    socket.on(
      'game:start',
      guarded<
        { roomCode?: string; playerToken?: string } | undefined,
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const res = await roomManager.startGame(roomCode, token);
        ack?.(res);
      })
    );

    socket.on(
      'auction:bid',
      guarded<unknown, SocketActionResponse>(async (rawPayload, ack) => {
        const payloadObj =
          typeof rawPayload === 'object' && rawPayload !== null
            ? (rawPayload as Record<string, unknown>)
            : {};
        const roomCode = extractRoomCode(socket, payloadObj);
        const token = extractToken(socket, payloadObj);
        const parsed = placeBidSchema.safeParse({ ...payloadObj, roomCode });
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }
        const res = await roomManager.bid(
          roomCode,
          parsed.data.team,
          parsed.data.amount,
          token
        );
        ack?.(res);
      })
    );

    socket.on(
      'auction:pass',
      guarded<unknown, SocketActionResponse>(async (rawPayload, ack) => {
        const payloadObj =
          typeof rawPayload === 'object' && rawPayload !== null
            ? (rawPayload as Record<string, unknown>)
            : {};
        const roomCode = extractRoomCode(socket, payloadObj);
        const token = extractToken(socket, payloadObj);
        const parsed = passTurnSchema.safeParse({ ...payloadObj, roomCode });
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }
        const res = await roomManager.pass(roomCode, parsed.data.team, token);
        ack?.(res);
      })
    );

    socket.on(
      'auction:finalize',
      guarded<
        { roomCode?: string; playerToken?: string } | undefined,
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const res = await roomManager.finalizeRound(roomCode, token);
        ack?.(res);
      })
    );

    socket.on(
      'game:pause',
      guarded<
        { roomCode?: string; playerToken?: string } | undefined,
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const res = await roomManager.pause(roomCode, token);
        ack?.(res);
      })
    );

    socket.on(
      'game:resume',
      guarded<
        { roomCode?: string; playerToken?: string } | undefined,
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const res = await roomManager.resume(roomCode, token);
        ack?.(res);
      })
    );

    socket.on(
      'game:undo',
      guarded<
        { roomCode?: string; playerToken?: string } | undefined,
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const res = await roomManager.undo(roomCode, token);
        ack?.(res);
      })
    );

    socket.on(
      'game:declare_winner',
      guarded<unknown, SocketActionResponse>(async (rawPayload, ack) => {
        const payloadObj =
          typeof rawPayload === 'object' && rawPayload !== null
            ? (rawPayload as Record<string, unknown>)
            : {};
        const roomCode = extractRoomCode(socket, payloadObj);
        const token = extractToken(socket, payloadObj);
        const parsed = declareWinnerSchema.safeParse({
          ...payloadObj,
          roomCode,
        });
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }
        const res = await roomManager.declareWinner(
          roomCode,
          parsed.data.winner,
          parsed.data.reason,
          token
        );
        ack?.(res);
      })
    );

    socket.on(
      'game:rematch',
      guarded<
        { roomCode?: string; playerToken?: string } | undefined,
        SocketActionResponse
      >(async (rawPayload, ack) => {
        const roomCode = extractRoomCode(socket, rawPayload);
        const token = extractToken(socket, rawPayload);
        const res = await roomManager.rematch(roomCode, token);
        ack?.(res);
      })
    );

    socket.on('disconnect', async () => {
      rateLimiter.cleanup(socket.id);
      try {
        if (sessionData.roomCode && sessionData.role) {
          await roomManager.markDisconnected(
            sessionData.roomCode,
            sessionData.role
          );
        }
      } catch {
        // Ignore disconnect persistence errors during server shutdown.
      }
    });
  });
}
