import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuctionRoomState,
  GameMode,
  GameSettings,
  GameSummaryStats,
  HostRoleMode,
  JoinRoomResponse,
  ParticipantRole,
  RecentGameSummary,
  SocketActionResponse,
  TeamId,
} from '@suaron/shared';
import { api } from '../lib/api.ts';
import {
  clearLastRoomCode,
  getSocket,
  loadRoomSession,
  saveRoomSession,
} from '../lib/socket.ts';
import { soundFx } from '../lib/sound.ts';

interface UseAuctionRoomOptions {
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

export function useAuctionRoom({ onNotify }: UseAuctionRoomOptions) {
  const [roomState, setRoomState] = useState<AuctionRoomState | null>(null);
  const [summary, setSummary] = useState<GameSummaryStats | null>(null);
  const [role, setRole] = useState<ParticipantRole>('host');
  const [playerToken, setPlayerToken] = useState<string>('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [recentGames, setRecentGames] = useState<RecentGameSummary[]>([]);
  const [busy, setBusy] = useState(false);

  const activeSessionRef = useRef<{
    roomCode: string;
    playerToken: string;
    role: ParticipantRole;
    playerName: string;
  } | null>(null);

  const prevStateRef = useRef<AuctionRoomState | null>(null);

  const refreshRecentGames = useCallback(async () => {
    try {
      const games = await api.listRecentGames();
      setRecentGames(games);
    } catch {
      // Non-critical background list
    }
  }, []);

  useEffect(() => {
    void refreshRecentGames();
  }, [refreshRecentGames]);

  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      setSocketConnected(true);
      const current = activeSessionRef.current;
      if (current) {
        socket.emit(
          'room:join',
          {
            roomCode: current.roomCode,
            playerName: current.playerName,
            preferredRole: current.role,
            playerToken: current.playerToken,
          },
          (res: JoinRoomResponse) => {
            if (res.ok && res.state && res.summary) {
              setRoomState(res.state);
              setSummary(res.summary);
              if (res.role) setRole(res.role);
            }
          }
        );
      }
    };

    const onDisconnect = () => {
      setSocketConnected(false);
    };

    const onRoomState = (payload: {
      state: AuctionRoomState;
      summary: GameSummaryStats;
    }) => {
      const prev = prevStateRef.current;
      const next = payload.state;

      if (prev && prev.gameId === next.gameId) {
        if (next.status === 'finished' && prev.status !== 'finished') {
          soundFx.play('finish');
        } else if (next.history.length > prev.history.length) {
          const latest = next.history[next.history.length - 1];
          soundFx.play(latest?.status === 'sold' ? 'sold' : 'pass');
        } else if (next.currentBid > prev.currentBid) {
          soundFx.play('bid');
        } else if (next.passedTeams.length > prev.passedTeams.length) {
          soundFx.play('pass');
        }
      }

      prevStateRef.current = next;
      setRoomState(next);
      setSummary(payload.summary);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);

    if (socket.connected) {
      setSocketConnected(true);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
    };
  }, []);

  const joinRoomWithSocket = useCallback(
    async (params: {
      roomCode: string;
      playerName: string;
      preferredRole?: ParticipantRole;
      playerToken?: string;
    }): Promise<boolean> => {
      const code = params.roomCode.trim().toUpperCase();
      const stored = loadRoomSession(code);
      const tokenToUse = params.playerToken ?? stored?.playerToken;
      const socket = getSocket();

      setBusy(true);
      return new Promise<boolean>((resolve) => {
        socket.emit(
          'room:join',
          {
            roomCode: code,
            playerName: params.playerName.trim() || 'Oyuncu',
            preferredRole: params.preferredRole,
            playerToken: tokenToUse,
          },
          (res: JoinRoomResponse) => {
            setBusy(false);
            if (!res.ok || !res.state || !res.summary || !res.playerToken || !res.role) {
              soundFx.play('error');
              onNotify('error', res.error ?? 'Odaya katılınamadı.');
              resolve(false);
              return;
            }

            const sessionRecord = {
              roomCode: res.state.roomCode,
              playerToken: res.playerToken,
              role: res.role,
              playerName: params.playerName.trim() || 'Oyuncu',
            };
            activeSessionRef.current = sessionRecord;
            saveRoomSession(sessionRecord, res.state.categoryName);
            prevStateRef.current = res.state;
            setRoomState(res.state);
            setSummary(res.summary);
            setRole(res.role);
            setPlayerToken(res.playerToken);
            onNotify('success', `${res.state.roomCode} odasına bağlanıldı.`);
            resolve(true);
          }
        );
      });
    },
    [onNotify]
  );

  const createAndJoinRoom = useCallback(
    async (params: {
      categoryId: string;
      mode: GameMode;
      hostRole: HostRoleMode;
      blueName: string;
      redName: string;
      scenarioTitle?: string;
      scenarioDescription?: string;
      settings?: Partial<GameSettings>;
    }): Promise<boolean> => {
      setBusy(true);
      try {
        const created = await api.createRoom(params);
        const sessionRecord = {
          roomCode: created.roomCode,
          playerToken: created.playerToken,
          role: created.role,
          playerName: params.blueName.trim() || 'Yönetici',
        };
        activeSessionRef.current = sessionRecord;
        saveRoomSession(sessionRecord, created.state.categoryName);
        prevStateRef.current = created.state;
        setRoomState(created.state);
        setSummary(created.summary);
        setRole(created.role);
        setPlayerToken(created.playerToken);

        // Subscribe socket to room broadcasts
        const socket = getSocket();
        await new Promise<void>((resolveJoin) => {
          socket.emit(
            'room:join',
            {
              roomCode: created.roomCode,
              playerName: sessionRecord.playerName,
              preferredRole: created.role,
              playerToken: created.playerToken,
            },
            () => resolveJoin()
          );
        });

        void refreshRecentGames();
        onNotify(
          'success',
          created.state.mode === 'online'
            ? `Online oda oluşturuldu: ${created.roomCode}`
            : `Açık artırma başladı (${created.state.categoryName})!`
        );
        return true;
      } catch (err) {
        soundFx.play('error');
        onNotify(
          'error',
          err instanceof Error ? err.message : 'Oda oluşturulamadı.'
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onNotify, refreshRecentGames]
  );

  const emitAction = useCallback(
    async (
      eventName: string,
      payload: Record<string, unknown> = {}
    ): Promise<boolean> => {
      const current = activeSessionRef.current;
      if (!current) {
        onNotify('error', 'Aktif bir oyun odası bulunmuyor.');
        return false;
      }
      const socket = getSocket();
      return new Promise<boolean>((resolve) => {
        socket.emit(
          eventName,
          {
            ...payload,
            roomCode: current.roomCode,
            playerToken: current.playerToken,
          },
          (res: SocketActionResponse) => {
            if (!res.ok) {
              soundFx.play('error');
              onNotify('error', res.error ?? 'İşlem gerçekleştirilemedi.');
              resolve(false);
              return;
            }
            if (res.state && res.summary) {
              prevStateRef.current = res.state;
              setRoomState(res.state);
              setSummary(res.summary);
            }
            resolve(true);
          }
        );
      });
    },
    [onNotify]
  );

  const leaveRoom = useCallback(() => {
    activeSessionRef.current = null;
    prevStateRef.current = null;
    clearLastRoomCode();
    setRoomState(null);
    setSummary(null);
    setPlayerToken('');
    void refreshRecentGames();
  }, [refreshRecentGames]);

  const placeBid = useCallback(
    (team: TeamId, amount: number) =>
      emitAction('auction:bid', { team, amount }),
    [emitAction]
  );

  const passTurn = useCallback(
    (team: TeamId) => emitAction('auction:pass', { team }),
    [emitAction]
  );

  const finalizeRound = useCallback(
    () => emitAction('auction:finalize'),
    [emitAction]
  );

  const startGame = useCallback(() => emitAction('game:start'), [emitAction]);

  const pauseGame = useCallback(() => emitAction('game:pause'), [emitAction]);

  const resumeGame = useCallback(() => emitAction('game:resume'), [emitAction]);

  const undoAction = useCallback(() => emitAction('game:undo'), [emitAction]);

  const updateRoomSettings = useCallback(
    (settings: Partial<GameSettings>) =>
      emitAction('room:update_settings', { settings }),
    [emitAction]
  );

  const updatePlayerNames = useCallback(
    (names: { blueName?: string; redName?: string }) =>
      emitAction('room:update_names', names),
    [emitAction]
  );

  const declareWinner = useCallback(
    (winner: TeamId | 'draw', reason?: string) =>
      emitAction('game:declare_winner', { winner, reason }),
    [emitAction]
  );

  const rematchGame = useCallback(
    () => emitAction('game:rematch'),
    [emitAction]
  );

  return {
    roomState,
    summary,
    role,
    playerToken,
    socketConnected,
    recentGames,
    busy,
    refreshRecentGames,
    createAndJoinRoom,
    joinRoomWithSocket,
    leaveRoom,
    placeBid,
    passTurn,
    finalizeRound,
    startGame,
    pauseGame,
    resumeGame,
    undoAction,
    updateRoomSettings,
    updatePlayerNames,
    declareWinner,
    rematchGame,
  };
}
