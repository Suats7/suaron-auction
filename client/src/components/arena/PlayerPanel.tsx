import { Crown, Shield, UserCheck, WifiOff } from 'lucide-react';
import type { CurrencySymbol, PlayerState } from '@suaron/shared';
import { CharacterPortrait } from '../ui/CharacterPortrait.tsx';

interface PlayerPanelProps {
  player: PlayerState;
  currencySymbol: CurrencySymbol;
  isCurrentTurn: boolean;
  isHighestBidder: boolean;
  hasPassed: boolean;
  isMySeat: boolean;
  isOnlineMode: boolean;
  maxRosterSize: number | null;
}

export function PlayerPanel({
  player,
  currencySymbol,
  isCurrentTurn,
  isHighestBidder,
  hasPassed,
  isMySeat,
  isOnlineMode,
  maxRosterSize,
}: PlayerPanelProps) {
  const isBlue = player.team === 'blue';
  const budgetPct =
    player.startingBudget > 0
      ? Math.max(
          0,
          Math.min(100, (player.remainingBudget / player.startingBudget) * 100)
        )
      : 0;

  const panelClass = isBlue
    ? isCurrentTurn
      ? 'neon-panel-blue-active'
      : 'neon-panel-blue'
    : isCurrentTurn
      ? 'neon-panel-red-active'
      : 'neon-panel-red';

  const headerStripe = isBlue
    ? 'broadcast-stripes-blue border-b border-[#2196F3]/35'
    : 'broadcast-stripes-red border-b border-[#F44336]/35';

  const teamTagCls = isBlue
    ? 'bg-[#2196F3] text-white'
    : 'bg-[#F44336] text-white';

  const barFill = isBlue ? 'bg-[#2196F3]' : 'bg-[#F44336]';

  return (
    <section
      aria-label={`${player.name} paneli`}
      className={`bg-carbon overflow-hidden rounded-2xl transition-all ${panelClass}`}
    >
      {/* Broadcast Top Wing Header */}
      <div className={`flex items-center justify-between gap-2 px-4 py-2 ${headerStripe}`}>
        <div className="flex items-center gap-2">
          <span
            className={`broadcast-skew inline-flex items-center px-2 py-0.5 text-[10px] font-extrabold tracking-widest uppercase ${teamTagCls}`}
          >
            <span className="broadcast-unskew inline-flex items-center gap-1">
              <Shield className="h-3 w-3" aria-hidden="true" />
              {isBlue ? 'P1 // MAVİ' : 'P2 // KIRMIZI'}
            </span>
          </span>
          {isMySeat ? (
            <span className="inline-flex items-center gap-1 rounded bg-[#F5C542]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#F5C542]">
              <UserCheck className="h-3 w-3" aria-hidden="true" />
              SEN
            </span>
          ) : null}
        </div>

        {isOnlineMode ? (
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
              player.connected
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {player.connected ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                BAĞLI
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                BEKLENİYOR
              </>
            )}
          </span>
        ) : (
          <span className="font-mono-num text-[10px] font-bold text-[#9BA4B5]">
            {player.roster.length}
            {maxRosterSize ? `/${maxRosterSize}` : ''} KART
          </span>
        )}
      </div>

      <div className="p-4">
        <h2 className="font-display truncate text-xl font-bold tracking-wide text-white uppercase">
          {player.name}
        </h2>

        {/* Turn / Bid Status Indicators */}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {isHighestBidder ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#F5C542]/60 bg-[#F5C542]/18 px-2 py-0.5 text-[11px] font-bold text-[#F5C542]">
              <Crown className="h-3 w-3" aria-hidden="true" />
              LİDER TEKLİF
            </span>
          ) : null}
          {isCurrentTurn && !hasPassed ? (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                isBlue
                  ? 'bg-[#2196F3]/25 text-sky-200'
                  : 'bg-[#F44336]/25 text-rose-200'
              }`}
            >
              TEKLİF SIRASI
            </span>
          ) : null}
          {hasPassed ? (
            <span className="inline-flex items-center rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-[#9BA4B5]">
              PAS GEÇİLDİ
            </span>
          ) : null}
          {player.remainingBudget <= 0 ? (
            <span className="inline-flex items-center rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300">
              BÜTÇE TÜKENDİ
            </span>
          ) : null}
        </div>

        {/* Telemetry Budget Readouts */}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-[#090B10]/90 p-3">
            <div className="text-[10px] font-bold tracking-wider text-[#9BA4B5] uppercase">
              Kalan Bütçe
            </div>
            <div className="font-mono-num mt-0.5 text-xl font-extrabold text-white">
              {player.remainingBudget}
              <span className="ml-0.5 text-sm text-[#F5C542]">
                {currencySymbol}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#090B10]/90 p-3">
            <div className="text-[10px] font-bold tracking-wider text-[#9BA4B5] uppercase">
              Harcanan
            </div>
            <div className="font-mono-num mt-0.5 text-xl font-bold text-white/90">
              {player.spentBudget}
              <span className="ml-0.5 text-sm text-[#9BA4B5]">
                {currencySymbol}
              </span>
            </div>
          </div>
        </div>

        {/* Budget Progress Bar */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[11px] text-[#9BA4B5]">
            <span className="font-semibold">Bütçe Rezervi</span>
            <span className="font-mono-num">
              {player.remainingBudget} / {player.startingBudget}
              {currencySymbol}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#090B10]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barFill}`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
        </div>

        {/* Roster */}
        <div className="mt-4 border-t border-white/10 pt-3">
          <div className="mb-2 flex items-center justify-between text-xs font-bold tracking-wide text-white/90 uppercase">
            <span>Kazanılan Kartlar</span>
            <span className="font-mono-num rounded bg-white/10 px-2 py-0.5 text-[11px] text-[#F5C542]">
              {player.roster.length}
              {maxRosterSize ? ` / ${maxRosterSize}` : ''}
            </span>
          </div>

          {player.roster.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#090B10]/60 px-3 py-5 text-center text-xs text-[#9BA4B5]">
              Henüz kart kazanılmadı.
            </div>
          ) : (
            <ul className="suaron-scroll max-h-[340px] space-y-2 pr-1">
              {player.roster.map((item) => (
                <li
                  key={`${item.character.id}-${item.roundIndex}`}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#090B10]/90 p-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CharacterPortrait
                      name={item.character.name}
                      imageUrl={item.character.imageUrl}
                      accentColor={isBlue ? '#2196F3' : '#F44336'}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {item.character.name}
                      </div>
                      <div className="font-mono-num text-[10px] text-[#9BA4B5]">
                        LOT #{String(item.roundIndex + 1).padStart(2, '0')}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#F5C542]/30 bg-[#F5C542]/15 px-2 py-1 text-xs font-extrabold text-[#F5C542]">
                    {item.price}
                    <span>{currencySymbol}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
