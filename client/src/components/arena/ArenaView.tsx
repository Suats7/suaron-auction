import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Play,
  SlidersHorizontal,
  Users,
  Wifi,
} from 'lucide-react';
import type {
  AuctionRoomState,
  GameSummaryStats,
  ParticipantRole,
  TeamId,
} from '@suaron/shared';
import { SettingsBadgeSummary } from '../settings/GameSettingsModal.tsx';
import { AuctionStage } from './AuctionStage.tsx';
import { BidControls } from './BidControls.tsx';
import { GameOverView } from './GameOverView.tsx';
import { PlayerPanel } from './PlayerPanel.tsx';

interface ArenaViewProps {
  state: AuctionRoomState;
  summary: GameSummaryStats;
  role: ParticipantRole;
  onStartGame: () => void;
  onBid: (team: TeamId, amount: number) => void;
  onPass: (team: TeamId) => void;
  onFinalize: () => void;
  onPause: () => void;
  onResume: () => void;
  onUndo: () => void;
  onDeclareWinner: (winner: TeamId | 'draw') => void;
  onRematch: () => void;
  onOpenSettings: () => void;
  onExitToLobby: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', msg: string) => void;
}

export function ArenaView({
  state,
  summary,
  role,
  onStartGame,
  onBid,
  onPass,
  onFinalize,
  onPause,
  onResume,
  onUndo,
  onDeclareWinner,
  onRematch,
  onOpenSettings,
  onExitToLobby,
  onNotify,
}: ArenaViewProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [mobileTab, setMobileTab] = useState<'blue' | 'red' | 'log'>(() =>
    role === 'red' ? 'red' : 'blue'
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [state.status, state.gameId]);

  const isHost =
    state.mode === 'local'
      ? role === 'host'
      : role === 'host' || (state.hostRole === 'blue' && role === 'blue');

  const copyInviteLink = async () => {
    const url = `${window.location.origin}/?join=${state.roomCode}`;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const area = document.createElement('textarea');
        area.value = url;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.focus();
        area.select();
        copied = document.execCommand('copy');
        area.remove();
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedCode(true);
      onNotify('info', `Davet bağlantısı kopyalandı (${state.roomCode}).`);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      onNotify('info', `Oda kodu: ${state.roomCode}`);
    }
  };

  if (state.status === 'finished') {
    return (
      <GameOverView
        state={state}
        summary={summary}
        isHost={isHost}
        onDeclareWinner={onDeclareWinner}
        onRematch={onRematch}
        onUndo={onUndo}
        onExitToLobby={onExitToLobby}
      />
    );
  }

  if (state.status === 'lobby') {
    const blue = state.players.blue;
    const red = state.players.red;
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-3 py-4 sm:px-6 sm:py-8">
        <section className="bg-carbon broadcast-panel overflow-hidden rounded-2xl">
          <div className="broadcast-stripes flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-6 sm:py-4">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-[#2196F3] uppercase">
                <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Online Yayın Lobisi</span>
              </div>
              <h1 className="font-display mt-1 text-xl font-bold tracking-wide text-white uppercase sm:text-3xl">
                {state.categoryName} ({state.totalCharacters} Kart)
              </h1>
            </div>

            <button
              type="button"
              onClick={() => void copyInviteLink()}
              aria-label={`Oda ${state.roomCode} davet bağlantısını kopyala`}
              className="console-key-gold inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold"
            >
              <span className="font-mono-num tracking-[0.2em]">
                {state.roomCode}
              </span>
              {copiedCode ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="space-y-4 p-4 sm:space-y-6 sm:p-8">
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              {[blue, red].map((p) => {
                const isBlue = p.team === 'blue';
                return (
                  <div
                    key={p.team}
                    className={`rounded-xl p-4 ${
                      isBlue ? 'neon-panel-blue' : 'neon-panel-red'
                    } bg-[#0B0D12]/90`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-display text-xs font-bold tracking-wider uppercase ${
                          isBlue ? 'text-sky-300' : 'text-rose-300'
                        }`}
                      >
                        {isBlue ? 'P1 // Mavi Takım' : 'P2 // Kırmızı Takım'}
                      </span>
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${
                          p.connected
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {p.connected ? 'HAZIR / BAĞLI' : 'BEKLENİYOR'}
                      </span>
                    </div>
                    <div className="font-display mt-2 text-xl font-bold text-white uppercase">
                      {p.name}
                    </div>
                    <div className="font-mono-num mt-1 text-xs text-[#9BA4B5]">
                      Başlangıç Bütçesi: {p.startingBudget}
                      {state.settings.currencySymbol}
                    </div>
                  </div>
                );
              })}
            </div>

            {state.scenarioTitle ? (
              <div className="rounded-xl border border-[#F5C542]/30 bg-[#F5C542]/8 px-4 py-3">
                <div className="font-mono-num text-[11px] font-bold tracking-wider text-[#F5C542] uppercase">
                  MAÇ SENARYOSU · {state.scenarioTitle}
                </div>
                {state.scenarioDescription ? (
                  <p className="mt-0.5 text-xs text-[#CBD5E1]">
                    {state.scenarioDescription}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="rounded-xl border border-white/10 bg-[#0B0D12]/70 p-3.5 sm:p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold tracking-wider text-white/90 uppercase">
                  Yayın Kuralları
                </span>
                {isHost ? (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5C542] hover:underline"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ayarları Düzenle</span>
                  </button>
                ) : null}
              </div>
              <SettingsBadgeSummary settings={state.settings} />
            </div>

            <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="flex items-center gap-2 text-xs text-[#9BA4B5]">
                <Users className="h-4 w-4 shrink-0 text-[#F5C542]" aria-hidden="true" />
                <span>
                  Oda kodunu ({state.roomCode}) veya davet linkini rakibinize
                  gönderin.
                </span>
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={onStartGame}
                  className="console-key-gold inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold uppercase sm:w-auto"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Yayını & Açık Artırmayı Başlat</span>
                </button>
              ) : (
                <span className="rounded-xl border border-white/10 bg-[#0B0D12] px-4 py-2 text-center text-xs font-semibold text-[#9BA4B5]">
                  Yöneticinin yayını başlatması bekleniyor...
                </span>
              )}
            </div>
          </div>
        </section>
      </main>
    );
  }

  const blue = state.players.blue;
  const red = state.players.red;
  const totalRemaining = blue.remainingBudget + red.remainingBudget;
  const blueSharePct =
    totalRemaining > 0
      ? Math.round((blue.remainingBudget / totalRemaining) * 100)
      : 50;
  const currency = state.settings.currencySymbol;

  return (
    <main className="safe-bottom mx-auto w-full max-w-[1480px] flex-1 space-y-2 px-2.5 pt-2 pb-6 sm:space-y-4 sm:px-6 sm:py-5">
      {/* F1 / Broadcast Match Scorebug Strip */}
      <section
        aria-label="Canlı yayın skor ve bütçe şeridi"
        className="bg-carbon broadcast-panel overflow-hidden rounded-2xl"
      >
        {/* Mobile Compact Scorebug (< sm) */}
        <div className="sm:hidden">
          <div className="broadcast-stripes flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B0D12]/90 px-3 py-1">
            <span className="font-mono-num rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">
              LOT #{String(state.currentRoundIndex + 1).padStart(2, '0')}/
              {String(state.totalCharacters).padStart(2, '0')}
            </span>
            <span className="truncate font-mono-num text-[10px] font-bold text-[#F5C542]">
              {state.categoryName}
            </span>
          </div>

          <div className="grid grid-cols-2">
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#2196F3]/22 via-[#2196F3]/8 to-transparent px-3 py-1.5">
              <div className="min-w-0">
                <div className="font-mono-num text-[9px] font-bold tracking-wider text-sky-300 uppercase">
                  P1 · {blue.roster.length} KART
                </div>
                <div className="font-display truncate text-xs font-bold text-white uppercase">
                  {blue.name}
                </div>
              </div>
              <div className="font-mono-num shrink-0 text-base font-extrabold text-sky-300">
                {blue.remainingBudget}
                {currency}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-l border-white/10 bg-gradient-to-l from-[#F44336]/22 via-[#F44336]/8 to-transparent px-3 py-1.5">
              <div className="font-mono-num shrink-0 text-base font-extrabold text-rose-300">
                {red.remainingBudget}
                {currency}
              </div>
              <div className="min-w-0 text-right">
                <div className="font-mono-num text-[9px] font-bold tracking-wider text-rose-300 uppercase">
                  {red.roster.length} KART · P2
                </div>
                <div className="font-display truncate text-xs font-bold text-white uppercase">
                  {red.name}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop / Tablet Full 3-Column Scorebug (sm+) */}
        <div className="hidden sm:grid sm:grid-cols-[1fr_auto_1fr] items-stretch">
          {/* Blue Scorebug Wing */}
          <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#2196F3]/22 via-[#2196F3]/8 to-transparent px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="h-7 w-1.5 shrink-0 rounded-full bg-[#2196F3]" />
              <div className="min-w-0">
                <div className="font-mono-num text-[10px] font-bold tracking-widest text-sky-300 uppercase">
                  P1 // {blue.roster.length} KART
                </div>
                <div className="font-display truncate text-base font-bold text-white uppercase">
                  {blue.name}
                </div>
              </div>
            </div>
            <div className="font-mono-num shrink-0 text-right">
              <div className="text-[10px] text-[#9BA4B5] uppercase">Bütçe</div>
              <div className="text-xl font-extrabold text-sky-300">
                {blue.remainingBudget}
                {currency}
              </div>
            </div>
          </div>

          {/* Center Scorebug Shield */}
          <div className="broadcast-stripes flex items-center justify-center gap-3 border-x border-white/10 bg-[#0B0D12]/90 px-4 py-2">
            <span className="font-mono-num rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white">
              LOT #{String(state.currentRoundIndex + 1).padStart(2, '0')}/
              {String(state.totalCharacters).padStart(2, '0')}
            </span>
            <span className="font-display text-sm font-bold tracking-widest text-[#F5C542] uppercase">
              VS
            </span>
            <span className="font-mono-num text-[11px] font-bold text-[#9BA4B5]">
              {state.categoryName}
            </span>
          </div>

          {/* Red Scorebug Wing */}
          <div className="flex items-center justify-between gap-3 bg-gradient-to-l from-[#F44336]/22 via-[#F44336]/8 to-transparent px-4 py-2.5">
            <div className="font-mono-num shrink-0 text-left">
              <div className="text-[10px] text-[#9BA4B5] uppercase">Bütçe</div>
              <div className="text-xl font-extrabold text-rose-300">
                {red.remainingBudget}
                {currency}
              </div>
            </div>
            <div className="flex min-w-0 items-center justify-end gap-2.5 text-right">
              <div className="min-w-0">
                <div className="font-mono-num text-[10px] font-bold tracking-widest text-rose-300 uppercase">
                  {red.roster.length} KART // P2
                </div>
                <div className="font-display truncate text-base font-bold text-white uppercase">
                  {red.name}
                </div>
              </div>
              <span className="h-7 w-1.5 shrink-0 rounded-full bg-[#F44336]" />
            </div>
          </div>
        </div>

        {/* Remaining Budget Balance Telemetry Bar */}
        <div
          className="flex h-1 w-full bg-[#090B10]"
          aria-hidden="true"
        >
          <div
            className="h-full bg-[#2196F3] transition-all duration-300"
            style={{ width: `${blueSharePct}%` }}
          />
          <div
            className="h-full bg-[#F44336] transition-all duration-300"
            style={{ width: `${100 - blueSharePct}%` }}
          />
        </div>

        {state.scenarioTitle ? (
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 bg-[#090B10]/80 px-3 py-1 text-[11px] sm:gap-2 sm:px-4 sm:py-1.5 sm:text-xs">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span className="font-mono-num shrink-0 rounded bg-[#F5C542]/15 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-[#F5C542] uppercase sm:px-2">
                SENARYO
              </span>
              <span className="font-display truncate font-bold text-white uppercase">
                {state.scenarioTitle}
              </span>
            </div>
            {state.scenarioDescription ? (
              <span className="hidden text-[11px] text-[#9BA4B5] sm:inline">
                {state.scenarioDescription}
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className="arena-grid">
        {/* Left: Blue Team (Desktop/Tablet) */}
        <div className="arena-blue hidden md:block">
          <PlayerPanel
            player={state.players.blue}
            currencySymbol={state.settings.currencySymbol}
            isCurrentTurn={
              state.status === 'active' &&
              (state.settings.turnRule === 'free' || state.currentTurn === 'blue')
            }
            isHighestBidder={state.currentBidder === 'blue'}
            hasPassed={state.passedTeams.includes('blue')}
            isMySeat={state.mode === 'online' && role === 'blue'}
            isOnlineMode={state.mode === 'online'}
            maxRosterSize={state.settings.maxRosterSize}
          />
        </div>

        {/* Center: Stage + Controls */}
        <div className="arena-stage space-y-2.5 sm:space-y-4">
          <AuctionStage
            state={state}
            isHost={isHost}
            onPause={onPause}
            onResume={onResume}
            onUndo={onUndo}
            onOpenSettings={onOpenSettings}
            onCopyInvite={() => void copyInviteLink()}
          />

          <BidControls
            state={state}
            role={role}
            isHost={isHost}
            onBid={onBid}
            onPass={onPass}
            onFinalize={onFinalize}
          />

          {/* Mobile Roster & Telemetry Tab Switcher (< md) */}
          <div className="space-y-2.5 md:hidden">
            <div
              role="tablist"
              aria-label="Kadro ve yayın kayıtları"
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#090B10] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === 'blue'}
                onClick={() => setMobileTab('blue')}
                className={`rounded-lg px-2 py-2 text-xs font-bold transition ${
                  mobileTab === 'blue'
                    ? 'bg-[#2196F3]/25 text-sky-200 border border-[#2196F3]/50'
                    : 'text-[#9BA4B5] hover:text-white'
                }`}
              >
                {blue.name.split(' ')[0]} ({blue.roster.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === 'red'}
                onClick={() => setMobileTab('red')}
                className={`rounded-lg px-2 py-2 text-xs font-bold transition ${
                  mobileTab === 'red'
                    ? 'bg-[#F44336]/25 text-rose-200 border border-[#F44336]/50'
                    : 'text-[#9BA4B5] hover:text-white'
                }`}
              >
                {red.name.split(' ')[0]} ({red.roster.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === 'log'}
                onClick={() => setMobileTab('log')}
                className={`rounded-lg px-2 py-2 text-xs font-bold transition ${
                  mobileTab === 'log'
                    ? 'bg-[#F5C542]/20 text-[#F5C542] border border-[#F5C542]/45'
                    : 'text-[#9BA4B5] hover:text-white'
                }`}
              >
                Kayıt ({state.activityLog.length})
              </button>
            </div>

            {mobileTab === 'blue' ? (
              <PlayerPanel
                player={state.players.blue}
                currencySymbol={state.settings.currencySymbol}
                isCurrentTurn={
                  state.status === 'active' &&
                  (state.settings.turnRule === 'free' ||
                    state.currentTurn === 'blue')
                }
                isHighestBidder={state.currentBidder === 'blue'}
                hasPassed={state.passedTeams.includes('blue')}
                isMySeat={state.mode === 'online' && role === 'blue'}
                isOnlineMode={state.mode === 'online'}
                maxRosterSize={state.settings.maxRosterSize}
              />
            ) : mobileTab === 'red' ? (
              <PlayerPanel
                player={state.players.red}
                currencySymbol={state.settings.currencySymbol}
                isCurrentTurn={
                  state.status === 'active' &&
                  (state.settings.turnRule === 'free' ||
                    state.currentTurn === 'red')
                }
                isHighestBidder={state.currentBidder === 'red'}
                hasPassed={state.passedTeams.includes('red')}
                isMySeat={state.mode === 'online' && role === 'red'}
                isOnlineMode={state.mode === 'online'}
                maxRosterSize={state.settings.maxRosterSize}
              />
            ) : (
              <section
                aria-label="İşlem kayıtları"
                className="bg-carbon broadcast-panel rounded-2xl p-3.5"
              >
                <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-widest text-[#9BA4B5] uppercase">
                  <span>Yayın Telemetrisi</span>
                  <span className="font-mono-num text-[#F5C542]">
                    {state.activityLog.length} KAYIT
                  </span>
                </div>
                {state.activityLog.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#9BA4B5]">
                    Henüz işlem kaydı yok.
                  </p>
                ) : (
                  <ul className="suaron-scroll max-h-48 space-y-1.5 text-xs text-white/85">
                    {state.activityLog.slice(0, 12).map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
                      >
                        <span className="truncate">{item.message}</span>
                        <span className="font-mono-num shrink-0 text-[10px] text-[#9BA4B5]">
                          {new Date(item.createdAt).toLocaleTimeString('tr-TR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>

          {/* Compact Telemetry Log (Desktop/Tablet md+) */}
          {state.activityLog.length > 0 ? (
            <section
              aria-label="İşlem kayıtları"
              className="bg-carbon broadcast-panel hidden rounded-2xl p-3.5 md:block"
            >
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-widest text-[#9BA4B5] uppercase">
                <span>Yayın Telemetrisi</span>
                <span className="font-mono-num text-[#F5C542]">
                  {state.activityLog.length} KAYIT
                </span>
              </div>
              <ul className="suaron-scroll max-h-28 space-y-1 text-xs text-white/85">
                {state.activityLog.slice(0, 8).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
                  >
                    <span className="truncate">{item.message}</span>
                    <span className="font-mono-num shrink-0 text-[10px] text-[#9BA4B5]">
                      {new Date(item.createdAt).toLocaleTimeString('tr-TR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {/* Right: Red Team (Desktop/Tablet) */}
        <div className="arena-red hidden md:block">
          <PlayerPanel
            player={state.players.red}
            currencySymbol={state.settings.currencySymbol}
            isCurrentTurn={
              state.status === 'active' &&
              (state.settings.turnRule === 'free' || state.currentTurn === 'red')
            }
            isHighestBidder={state.currentBidder === 'red'}
            hasPassed={state.passedTeams.includes('red')}
            isMySeat={state.mode === 'online' && role === 'red'}
            isOnlineMode={state.mode === 'online'}
            maxRosterSize={state.settings.maxRosterSize}
          />
        </div>
      </div>
    </main>
  );
}
