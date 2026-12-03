import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_GAME_SETTINGS,
  type GameMode,
  type GameSettings,
} from '@suaron/shared';
import { CategoryManagerView } from './components/admin/CategoryManagerView.tsx';
import { ArenaView } from './components/arena/ArenaView.tsx';
import { AccessGateScreen } from './components/auth/AccessGateScreen.tsx';
import { BroadcastTicker } from './components/layout/BroadcastTicker.tsx';
import { TopNav, type AppView } from './components/layout/TopNav.tsx';
import { LegalModal, type LegalTab } from './components/legal/LegalModal.tsx';
import { CreateGameModal } from './components/lobby/CreateGameModal.tsx';
import { JoinRoomModal } from './components/lobby/JoinRoomModal.tsx';
import { LobbyView } from './components/lobby/LobbyView.tsx';
import { GameSettingsModal } from './components/settings/GameSettingsModal.tsx';
import { ToastStack, type ToastItem } from './components/ui/ToastStack.tsx';
import { useAuctionRoom } from './hooks/useAuctionRoom.ts';
import { useCategories } from './hooks/useCategories.ts';
import { api } from './lib/api.ts';
import { disconnectSocket } from './lib/socket.ts';
import { soundFx } from './lib/sound.ts';

const SETTINGS_STORAGE_KEY = 'suaron_default_settings_v2';

function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_SETTINGS;
    return {
      ...DEFAULT_GAME_SETTINGS,
      ...(JSON.parse(raw) as Partial<GameSettings>),
    };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

interface AuthenticatedAppProps {
  accessProtected: boolean;
  onLockOut: () => void;
}

function AuthenticatedApp({
  accessProtected,
  onLockOut,
}: AuthenticatedAppProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [view, setView] = useState<AppView>('lobby');
  const [settings, setSettings] = useState<GameSettings>(loadSavedSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<GameMode>('local');
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinPrefillCode, setJoinPrefillCode] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');

  const openLegal = (tab: LegalTab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  };

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (kind: 'success' | 'error' | 'info', message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
      setTimeout(() => {
        dismissToast(id);
      }, 3000);
    },
    [dismissToast]
  );

  const {
    categories,
    characters,
    totalCharacters,
    selectedCategoryId,
    setSelectedCategoryId,
    characterPage,
    setCharacterPage,
    pageSize,
    characterSearch,
    setCharacterSearch,
    loadingCharacters,
    refreshCategories,
    refreshCharacters,
  } = useCategories(notify);

  const auction = useAuctionRoom({ onNotify: notify });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get('join');
    if (joinCode && joinCode.trim().length >= 4) {
      setJoinPrefillCode(joinCode.trim().toUpperCase());
      setJoinOpen(true);
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);

  const handleOpenCreate = (mode: GameMode = 'local', categoryId?: string) => {
    if (categoryId) setSelectedCategoryId(categoryId);
    setCreateMode(mode);
    setCreateOpen(true);
  };

  const handleOpenJoin = (roomCode?: string) => {
    setJoinPrefillCode(roomCode ?? '');
    setJoinOpen(true);
  };

  const isInActiveRoom = Boolean(auction.roomState) && view === 'arena';
  const roomState = auction.roomState;
  const isRoomHost =
    roomState !== null &&
    (roomState.mode === 'local'
      ? auction.role === 'host'
      : auction.role === 'host' ||
        (roomState.hostRole === 'blue' && auction.role === 'blue'));

  const canEditRoomSettings =
    roomState !== null &&
    isRoomHost &&
    (roomState.status === 'lobby' || roomState.status === 'paused');

  const handleSaveSettings = async (next: GameSettings) => {
    if (isInActiveRoom && roomState) {
      const ok = await auction.updateRoomSettings(next);
      if (ok) notify('success', 'Oda kuralları güncellendi.');
      return;
    }
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    notify('success', 'Varsayılan oyun ayarları kaydedildi.');
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundFx.enabled = next;
      return next;
    });
  };

  return (
    <div className="flex min-h-dvh flex-col text-white">
      <TopNav
        activeView={view}
        hasActiveRoom={Boolean(auction.roomState)}
        roomCode={auction.roomState?.roomCode}
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        onSelectCategory={setSelectedCategoryId}
        onNavigate={setView}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCreateGame={() => handleOpenCreate('local')}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
      />

      <BroadcastTicker
        roomState={view === 'arena' ? auction.roomState : null}
        categories={categories}
        settings={
          view === 'arena' && auction.roomState
            ? auction.roomState.settings
            : settings
        }
        recentGames={auction.recentGames}
      />

      {view === 'arena' && auction.roomState && auction.summary ? (
        <ArenaView
          state={auction.roomState}
          summary={auction.summary}
          role={auction.role}
          onStartGame={() => void auction.startGame()}
          onBid={(team, amount) => void auction.placeBid(team, amount)}
          onPass={(team) => void auction.passTurn(team)}
          onFinalize={() => void auction.finalizeRound()}
          onPause={() => void auction.pauseGame()}
          onResume={() => void auction.resumeGame()}
          onUndo={() => void auction.undoAction()}
          onDeclareWinner={(winner) => void auction.declareWinner(winner)}
          onRematch={() => void auction.rematchGame()}
          onOpenSettings={() => setSettingsOpen(true)}
          onExitToLobby={() => {
            auction.leaveRoom();
            setView('lobby');
          }}
          onNotify={notify}
        />
      ) : view === 'categories' ? (
        <CategoryManagerView
          categories={categories}
          characters={characters}
          totalCharacters={totalCharacters}
          page={characterPage}
          pageSize={pageSize}
          searchQuery={characterSearch}
          onPageChange={setCharacterPage}
          onSearchChange={setCharacterSearch}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
          loadingCharacters={loadingCharacters}
          onRefreshCategories={refreshCategories}
          onRefreshCharacters={refreshCharacters}
          onBack={() => setView('lobby')}
          onNotify={notify}
        />
      ) : (
        <LobbyView
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
          settings={settings}
          recentGames={auction.recentGames}
          onQuickCreate={handleOpenCreate}
          onOpenJoin={handleOpenJoin}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCategoryManager={() => setView('categories')}
        />
      )}

      <CreateGameModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        categories={categories}
        defaultCategoryId={selectedCategoryId}
        initialMode={createMode}
        settings={settings}
        onOpenSettings={() => setSettingsOpen(true)}
        onCreate={async (payload) => {
          const ok = await auction.createAndJoinRoom(payload);
          if (ok) setView('arena');
          return ok;
        }}
        busy={auction.busy}
      />

      <JoinRoomModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        initialRoomCode={joinPrefillCode}
        onJoin={async (payload) => {
          const ok = await auction.joinRoomWithSocket(payload);
          if (ok) {
            setView('arena');
            if (window.location.search.includes('join=')) {
              window.history.replaceState({}, '', '/');
            }
          }
          return ok;
        }}
        busy={auction.busy}
      />

      <GameSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={isInActiveRoom && roomState ? roomState.settings : settings}
        onSave={handleSaveSettings}
        isLiveRoomEdit={isInActiveRoom}
        canEdit={isInActiveRoom ? canEditRoomSettings : true}
      />

      <LegalModal
        open={legalOpen}
        initialTab={legalTab}
        onClose={() => setLegalOpen(false)}
        onNotify={notify}
      />

      <footer className="mt-auto border-t border-white/10 bg-[#080A0E]/90 px-4 py-3 text-xs text-[#9BA4B5] sm:px-6">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3">
          <span>
            SUARON AUCTION — Yalnızca eğlence amaçlı sanal kredi (
            <strong className="text-[#F5C542]">CR</strong>) kullanılır; gerçek
            para veya bahis içermez.
          </span>
          <div className="flex flex-wrap items-center gap-4 font-semibold">
            <button
              type="button"
              onClick={() => openLegal('privacy')}
              className="hover:text-white"
            >
              Gizlilik & KVKK
            </button>
            <button
              type="button"
              onClick={() => openLegal('terms')}
              className="hover:text-white"
            >
              Kullanım Şartları
            </button>
            <button
              type="button"
              onClick={() => openLegal('report')}
              className="text-rose-300 hover:text-rose-200"
            >
              İçerik Bildir
            </button>
            {accessProtected ? (
              <button
                type="button"
                onClick={onLockOut}
                className="text-amber-300 hover:text-amber-200"
              >
                Çıkış / Kilitle
              </button>
            ) : null}
          </div>
        </div>
      </footer>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

type AccessCheckStatus = 'checking' | 'locked' | 'unlocked';

export function App() {
  const [accessStatus, setAccessStatus] =
    useState<AccessCheckStatus>('checking');
  const [accessProtected, setAccessProtected] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const checkAccess = useCallback(async () => {
    setLoadError(null);
    setAccessStatus('checking');
    try {
      const status = await api.getAccessStatus();
      setAccessProtected(status.protected);
      setAccessStatus(
        !status.protected || status.authorized ? 'unlocked' : 'locked'
      );
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Sunucuya erişilemedi.'
      );
    }
  }, []);

  useEffect(() => {
    void checkAccess();
  }, [checkAccess]);

  const handleLockOut = useCallback(() => {
    void api.logoutAccess().catch(() => {
      // ignore network error while clearing session
    });
    disconnectSocket();
    setAccessStatus('locked');
  }, []);

  if (accessStatus === 'checking') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#07090D] px-4 text-center text-white">
        <p className="font-display text-lg font-extrabold tracking-widest text-[#F5C542] uppercase">
          SUARON AUCTION
        </p>
        {loadError ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-rose-300">{loadError}</p>
            <button
              type="button"
              onClick={() => void checkAccess()}
              className="rounded-xl border border-[#F5C542]/40 bg-[#F5C542]/15 px-4 py-2 text-xs font-bold text-[#F5C542] hover:bg-[#F5C542]/25"
            >
              Tekrar Dene
            </button>
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#9BA4B5]">Bağlantı hazırlanıyor...</p>
        )}
      </div>
    );
  }

  if (accessProtected && accessStatus === 'locked') {
    return <AccessGateScreen onUnlocked={() => setAccessStatus('unlocked')} />;
  }

  return (
    <AuthenticatedApp
      accessProtected={accessProtected}
      onLockOut={handleLockOut}
    />
  );
}

export default App;
