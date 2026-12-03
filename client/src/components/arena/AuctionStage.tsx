import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Gavel,
  Pause,
  Play,
  SlidersHorizontal,
  Timer,
  Undo2,
} from 'lucide-react';
import type { AuctionRoomState } from '@suaron/shared';
import { getMinimumValidBid } from '../../lib/auctionHelpers.ts';
import { CharacterPortrait } from '../ui/CharacterPortrait.tsx';

interface AuctionStageProps {
  state: AuctionRoomState;
  isHost: boolean;
  onPause: () => void;
  onResume: () => void;
  onUndo: () => void;
  onOpenSettings: () => void;
  onCopyInvite: () => void;
}

export function AuctionStage({
  state,
  isHost,
  onPause,
  onResume,
  onUndo,
  onOpenSettings,
  onCopyInvite,
}: AuctionStageProps) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (state.status === 'paused' && state.pausedTimerRemainingMs !== null) {
      setSecondsLeft(Math.ceil(state.pausedTimerRemainingMs / 1000));
      return;
    }
    if (!state.timerEndsAt || state.status !== 'active') {
      setSecondsLeft(null);
      return;
    }

    const updateTimer = () => {
      const diff = new Date(state.timerEndsAt!).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(diff / 1000)));
    };
    updateTimer();
    const interval = setInterval(updateTimer, 250);
    return () => clearInterval(interval);
  }, [state.timerEndsAt, state.status, state.pausedTimerRemainingMs]);

  const character = state.currentCharacter;
  const minBid = getMinimumValidBid(state);
  const currency = state.settings.currencySymbol;
  const bidderName = state.currentBidder
    ? state.players[state.currentBidder].name
    : null;

  const statusBadge =
    state.status === 'paused'
      ? {
          label: 'DURAKLATILDI',
          cls: 'border-amber-400/50 bg-amber-400/15 text-amber-300',
        }
      : state.currentBidder && state.passedTeams.length > 0
        ? {
            label: 'ÇEKİÇ BEKLENİYOR',
            cls: 'border-[#F5C542]/60 bg-[#F5C542]/20 text-[#F5C542]',
          }
        : state.currentBidder
          ? {
              label: 'TEKLİFLER AÇIK',
              cls: 'border-emerald-400/50 bg-emerald-400/15 text-emerald-300',
            }
          : {
              label: 'AÇILIŞ BEKLENİYOR',
              cls: 'border-sky-400/40 bg-sky-400/15 text-sky-200',
            };

  const recentRoundBids = [...state.roundBids].reverse().slice(0, 5);
  const spotlightColor =
    state.currentBidder === 'blue'
      ? 'from-[#2196F3]/22'
      : state.currentBidder === 'red'
        ? 'from-[#F44336]/22'
        : 'from-[#F5C542]/16';

  const foilTone =
    state.currentBidder === 'blue'
      ? 'blue'
      : state.currentBidder === 'red'
        ? 'red'
        : 'gold';

  return (
    <section
      aria-label="Açık artırma sahnesi"
      className="bg-carbon neon-stage-gold relative overflow-hidden rounded-2xl"
    >
      {/* Dynamic Studio Spotlight Backdrop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b ${spotlightColor} to-transparent`}
      />

      {/* Broadcast Stage Top Toolbar */}
      <div className="broadcast-stripes relative flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2 sm:px-6 sm:py-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="broadcast-skew hidden bg-[#F5C542] px-2.5 py-0.5 text-[#0B0D12] sm:inline-block">
            <span className="broadcast-unskew font-display block text-xs font-bold tracking-wider uppercase">
              {state.categoryName}
            </span>
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase sm:px-2.5 sm:text-[11px] ${statusBadge.cls}`}
          >
            {statusBadge.label}
          </span>
          {state.mode === 'online' ? (
            <button
              type="button"
              onClick={() => {
                onCopyInvite();
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#F5C542]/45 bg-[#090B10]/90 px-2.5 py-0.5 text-xs font-bold text-[#F5C542] transition hover:bg-[#F5C542]/15"
              title="Davet bağlantısını kopyala"
              aria-label={`Oda ${state.roomCode} davet bağlantısını kopyala`}
            >
              <span className="font-mono-num">ODA: {state.roomCode}</span>
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {secondsLeft !== null ? (
            <span
              className={`font-mono-num inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-bold sm:px-2.5 ${
                secondsLeft <= 5
                  ? 'border-[#F44336]/60 bg-[#F44336]/20 text-rose-200'
                  : 'border-white/15 bg-[#090B10] text-[#F5C542]'
              }`}
            >
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              {secondsLeft}sn
            </span>
          ) : null}

          {isHost ? (
            <>
              {state.status === 'active' ? (
                <button
                  type="button"
                  onClick={onPause}
                  aria-label="Yayını duraklat"
                  className="console-key-dark inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold sm:px-3"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Duraklat</span>
                </button>
              ) : state.status === 'paused' ? (
                <button
                  type="button"
                  onClick={onResume}
                  aria-label="Yayını devam ettir"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30 sm:px-3"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Devam Et</span>
                </button>
              ) : null}

              <button
                type="button"
                disabled={!state.canUndo}
                onClick={onUndo}
                aria-label="Son teklif, pas veya satışı geri al"
                className="console-key-dark inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-35 sm:px-3"
                title="Son teklif, pas veya satışı geri al"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Geri Al</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="console-key-dark inline-flex items-center justify-center rounded-lg p-1.5 text-[#9BA4B5] hover:text-white"
                title="Kurallar"
                aria-label="Oda kurallarını aç"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="relative p-2.5 sm:p-6">
        {/* Previous Round Broadcast Banner */}
        {state.lastResolution ? (
          <div
            key={`${state.lastResolution.character.id}-${state.lastResolution.resolvedAt}`}
            className="animate-stamp-enter mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#090B10]/90 px-3 py-1.5 text-xs sm:mb-4 sm:px-3.5 sm:py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Gavel className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" aria-hidden="true" />
              {state.lastResolution.status === 'sold' &&
              state.lastResolution.winner ? (
                <span className="truncate text-white/90">
                  Önceki:{' '}
                  <strong className="text-white">
                    {state.lastResolution.character.name.split(' · ')[0]}
                  </strong>{' '}
                  →{' '}
                  <strong
                    className={
                      state.lastResolution.winner === 'blue'
                        ? 'text-sky-300'
                        : 'text-rose-300'
                    }
                  >
                    {state.players[state.lastResolution.winner].name}
                  </strong>
                </span>
              ) : (
                <span className="truncate text-[#9BA4B5]">
                  Önceki:{' '}
                  <strong className="text-white">
                    {state.lastResolution.character.name.split(' · ')[0]}
                  </strong>{' '}
                  atlandı.
                </span>
              )}
            </div>
            {state.lastResolution.status === 'sold' ? (
              <span className="font-mono-num shrink-0 rounded bg-[#F5C542]/18 px-2 py-0.5 font-extrabold text-[#F5C542]">
                {state.lastResolution.finalPrice}
                {currency}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Main 3D Collectible Foil Card Showcase (Container-Responsive) */}
        {character ? (
          <div className="stage-container">
            <div
              key={character.id}
              className="animate-card-reveal stage-card-layout"
            >
              <div className="stage-portrait-col">
                <CharacterPortrait
                  name={character.name}
                  imageUrl={character.imageUrl}
                  accentColor={
                    state.currentBidder === 'blue'
                      ? '#2196F3'
                      : state.currentBidder === 'red'
                        ? '#F44336'
                        : '#F5C542'
                  }
                  interactive3d
                  foilTone={foilTone}
                  lotLabel={`LOT #${String(state.currentRoundIndex + 1).padStart(2, '0')}`}
                  className="!max-w-full"
                />
              </div>

              <div className="stage-meta-col">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#9BA4B5] sm:gap-2 sm:text-xs">
                  <span className="font-mono-num rounded bg-white/10 px-2 py-0.5 font-bold text-white">
                    KART #{state.currentRoundIndex + 1}/{state.totalCharacters}
                  </span>
                  {character.basePrice !== null ? (
                    <span className="font-mono-num rounded border border-[#F5C542]/35 bg-[#F5C542]/12 px-2 py-0.5 font-bold text-[#F5C542]">
                      Taban: {character.basePrice}
                      {currency}
                    </span>
                  ) : null}
                  <span className="font-mono-num hidden text-[10px] tracking-wider text-[#9BA4B5] uppercase sm:inline">
                    · 3D FOIL KART
                  </span>
                </div>

                <h1 className="font-display mt-1.5 text-[clamp(1.15rem,0.85rem+2.2vw,2.25rem)] leading-tight font-bold tracking-wide text-white uppercase sm:mt-2">
                  {character.name.split(' · ')[0] ?? character.name}
                </h1>
                {character.name.includes(' · ') ? (
                  <div className="mt-1 inline-flex items-center rounded-md border border-[#F5C542]/40 bg-[#F5C542]/12 px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#F5C542] sm:px-2.5 sm:text-xs">
                    {character.name.split(' · ').slice(1).join(' · ')}
                  </div>
                ) : null}

                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#9BA4B5] sm:mt-2 sm:line-clamp-none sm:text-sm">
                  {character.description ||
                    'Bu karakter için açık artırma teklifleri devam ediyor.'}
                </p>
              </div>

              {/* Broadcast Lower-Third Timing / Bid Box */}
              <div className="stage-bid-col relative overflow-hidden rounded-xl border border-white/12 bg-[#090B10]/95 p-2.5 sm:p-4">
                <div
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 w-1.5 ${
                    state.currentBidder === 'blue'
                      ? 'bg-[#2196F3]'
                      : state.currentBidder === 'red'
                        ? 'bg-[#F44336]'
                        : 'bg-[#F5C542]'
                  }`}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pl-2 sm:gap-3">
                  <div>
                    <div className="font-mono-num text-[10px] font-bold tracking-widest text-[#9BA4B5] uppercase sm:text-[11px]">
                      {state.currentBidder
                        ? 'Güncel En Yüksek Teklif'
                        : 'Henüz Teklif Yok'}
                    </div>
                    <div
                      key={`${state.currentBid}-${state.currentBidder ?? 'none'}`}
                      className="animate-bid-pop font-mono-num mt-0.5 text-2xl font-extrabold text-[#F5C542] sm:mt-1 sm:text-5xl"
                    >
                      {state.currentBid}
                      <span className="ml-1 text-lg sm:text-2xl">{currency}</span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9BA4B5] uppercase">
                      Teklif Sahibi
                    </div>
                    {bidderName ? (
                      <div
                        className={`mt-1 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-display text-xs font-bold uppercase sm:px-3 sm:py-1.5 sm:text-sm ${
                          state.currentBidder === 'blue'
                            ? 'border-[#2196F3]/60 bg-[#2196F3]/20 text-sky-200'
                            : 'border-[#F44336]/60 bg-[#F44336]/20 text-rose-200'
                        }`}
                      >
                        {bidderName}
                      </div>
                    ) : (
                      <div className="font-mono-num mt-1 text-xs font-bold text-white/75 sm:text-sm">
                        Min. açılış: {minBid}
                        {currency}
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Round Bid Strip */}
                {recentRoundBids.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2.5 pl-2 sm:mt-3 sm:pt-3">
                    {recentRoundBids.map((entry) => {
                      const isBlue = entry.team === 'blue';
                      return (
                        <span
                          key={entry.id}
                          className={`font-mono-num rounded border px-2 py-0.5 text-[10px] font-bold sm:text-[11px] ${
                            entry.type === 'pass'
                              ? 'border-white/10 bg-white/5 text-[#9BA4B5]'
                              : isBlue
                                ? 'border-[#2196F3]/40 bg-[#2196F3]/18 text-sky-200'
                                : 'border-[#F44336]/40 bg-[#F44336]/18 text-rose-200'
                          }`}
                        >
                          {state.players[entry.team].name}:{' '}
                          {entry.type === 'pass'
                            ? 'PAS'
                            : `${entry.amount}${currency}`}
                        </span>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Paused Overlay Banner */}
        {state.status === 'paused' ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
            <span>
              Yayın duraklatıldı. Teklifler kilitli; yönetici kuralları
              düzenleyebilir veya devam ettirebilir.
            </span>
            {isHost ? (
              <button
                type="button"
                onClick={onResume}
                className="console-key-gold inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold uppercase"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Devam Ettir</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
