import { useEffect, useState } from 'react';
import { Gavel, Gift, SkipForward } from 'lucide-react';
import type { AuctionRoomState, ParticipantRole, TeamId } from '@suaron/shared';
import { getMinimumValidBid } from '../../lib/auctionHelpers.ts';

interface BidControlsProps {
  state: AuctionRoomState;
  role: ParticipantRole;
  isHost: boolean;
  onBid: (team: TeamId, amount: number) => void;
  onPass: (team: TeamId) => void;
  onFinalize: () => void;
}

interface TeamControlCardProps {
  state: AuctionRoomState;
  team: TeamId;
  minValidBid: number;
  onBid: (team: TeamId, amount: number) => void;
  onPass: (team: TeamId) => void;
}

function TeamControlCard({
  state,
  team,
  minValidBid,
  onBid,
  onPass,
}: TeamControlCardProps) {
  const player = state.players[team];
  const opponentTeam: TeamId = team === 'blue' ? 'red' : 'blue';
  const opponent = state.players[opponentTeam];
  const isBlue = team === 'blue';
  const [customAmount, setCustomAmount] = useState<string>(String(minValidBid));

  useEffect(() => {
    setCustomAmount(String(minValidBid));
  }, [minValidBid, state.currentRoundIndex]);

  const isPaused = state.status !== 'active';
  const hasPassed = state.passedTeams.includes(team);
  const isHighest = state.currentBidder === team;
  const wrongTurn =
    state.settings.turnRule === 'alternating' && state.currentTurn !== team;
  const rosterFull =
    state.settings.maxRosterSize !== null &&
    player.roster.length >= state.settings.maxRosterSize;
  const cantAffordMin = player.remainingBudget < minValidBid;

  const equalSquad = state.settings.equalSquadMode;
  const bothZeroBudget =
    equalSquad &&
    state.currentBidder === null &&
    player.remainingBudget === 0 &&
    opponent.remainingBudget === 0;

  const opponentCannotBid =
    opponent.remainingBudget < minValidBid ||
    (state.settings.maxRosterSize !== null &&
      opponent.roster.length >= state.settings.maxRosterSize);

  const isLeaveToOpponent =
    equalSquad &&
    state.currentBidder === null &&
    (state.passedTeams.includes(opponentTeam) || opponentCannotBid);

  const canBid =
    !isPaused &&
    !hasPassed &&
    !isHighest &&
    !wrongTurn &&
    !rosterFull &&
    !cantAffordMin;

  const canFreeClaim =
    bothZeroBudget && !isPaused && !hasPassed && !wrongTurn && !rosterFull;

  const canPass = !isPaused && !hasPassed && !isHighest && !wrongTurn;

  const currency = state.settings.currencySymbol;
  const baseForSteps =
    state.currentBidder === null
      ? minValidBid - state.settings.minBidIncrement
      : state.currentBid;

  const borderTheme = isBlue
    ? 'border-[#2196F3]/45 bg-[#0D131D]/90'
    : 'border-[#F44336]/45 bg-[#1B1014]/90';

  const consoleBtn = isBlue ? 'console-key-blue' : 'console-key-red';

  let disabledReason = '';
  if (isPaused) disabledReason = 'Yayın duraklatıldı';
  else if (isHighest) disabledReason = 'Lider teklif sizde';
  else if (hasPassed) disabledReason = 'Bu tur pas geçildi';
  else if (wrongTurn) disabledReason = 'Rakip sırası';
  else if (rosterFull) disabledReason = 'Kadro dolu';
  else if (bothZeroBudget) disabledReason = '0 CR dağıtım seçimi';
  else if (player.remainingBudget <= 0) disabledReason = 'Bütçe bitti';
  else if (cantAffordMin)
    disabledReason = `Min. ${minValidBid}${currency} için bütçe yetersiz`;

  const isMyTurnNow = !isPaused && !hasPassed && !isHighest && !wrongTurn && !rosterFull;
  const passButtonLabel = isLeaveToOpponent
    ? `Rakibe Bırak (0${currency})`
    : 'Pas';

  return (
    <div className={`rounded-xl border p-3 sm:p-3.5 ${borderTheme}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`font-display truncate text-sm font-bold tracking-wide uppercase ${
              isBlue ? 'text-sky-300' : 'text-rose-300'
            }`}
          >
            {player.name}
          </span>
          {isMyTurnNow ? (
            <span className="shrink-0 rounded bg-[#F5C542]/20 px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-[#F5C542] uppercase">
              Sıra Sende
            </span>
          ) : null}
        </div>
        <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[#9BA4B5] sm:text-xs">
          {disabledReason || `KALAN: ${player.remainingBudget}${currency}`}
        </span>
      </div>

      {equalSquad && !wrongTurn && !isPaused && !rosterFull && opponentCannotBid && player.remainingBudget > 0 ? (
        <div className="mb-2 rounded-lg border border-[#F5C542]/35 bg-[#F5C542]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#F5C542]">
          Rakibin bütçesi tükendi: Teklifle alabilir ya da{' '}
          <strong>Rakibe Bırak</strong> yapabilirsin.
        </div>
      ) : null}

      {bothZeroBudget ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canFreeClaim}
            onClick={() => onBid(team, 0)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-extrabold uppercase transition disabled:cursor-not-allowed disabled:opacity-35 ${consoleBtn}`}
          >
            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ücretsiz Al (0{currency})</span>
          </button>
          <button
            type="button"
            disabled={!canPass}
            onClick={() => onPass(team)}
            className="console-key-dark inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-bold text-[#CBD5E1] uppercase transition hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Rakibe Bırak (0{currency})</span>
          </button>
        </div>
      ) : (
        <>
          {/* Broadcast Console Quick Keys */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {state.settings.quickBidSteps.map((step, idx) => {
              const targetBid =
                state.currentBidder === null && idx === 0
                  ? minValidBid
                  : Math.max(minValidBid, baseForSteps + step);
              const exceeds = targetBid > player.remainingBudget;
              return (
                <button
                  key={`${team}-step-${step}-${idx}`}
                  type="button"
                  disabled={!canBid || exceeds}
                  onClick={() => onBid(team, targetBid)}
                  className={`font-mono-num rounded-lg px-1.5 py-2.5 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-35 sm:px-2 sm:py-2 ${consoleBtn}`}
                >
                  {targetBid}
                  {currency}
                </button>
              );
            })}

            <button
              type="button"
              disabled={!canBid || player.remainingBudget < minValidBid}
              onClick={() => onBid(team, player.remainingBudget)}
              className="console-key-gold rounded-lg px-1.5 py-2.5 text-xs font-extrabold uppercase transition disabled:cursor-not-allowed disabled:opacity-35 sm:px-2 sm:py-2"
              title="Tüm kalan bütçe ile teklif ver"
            >
              All-In
            </button>
          </div>

          {/* Custom Bid + Pass / Leave to Opponent */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(customAmount);
              if (Number.isInteger(parsed) && parsed > 0) {
                onBid(team, parsed);
              }
            }}
            className="mt-2.5 grid grid-cols-[68px_1fr_auto] items-center gap-1.5 sm:mt-3 sm:flex sm:flex-wrap sm:gap-2"
          >
            <input
              type="number"
              inputMode="numeric"
              min={minValidBid}
              max={Math.max(minValidBid, player.remainingBudget)}
              step={1}
              disabled={!canBid}
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              aria-label={`${player.name} özel teklif miktarı`}
              className="font-mono-num w-full min-w-0 rounded-lg border border-white/20 bg-[#090B10] px-2 py-2 text-base font-bold text-white outline-none focus:border-[#F5C542] disabled:opacity-40 sm:w-20 sm:shrink-0 sm:px-2.5 sm:text-xs"
            />
            <button
              type="submit"
              disabled={!canBid}
              className="console-key-dark min-w-0 flex-1 whitespace-nowrap rounded-lg px-2.5 py-2.5 text-xs font-bold uppercase transition disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[84px] sm:px-3 sm:py-2"
            >
              Teklif Ver
            </button>
            <button
              type="button"
              disabled={!canPass}
              onClick={() => onPass(team)}
              className={`inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-2.5 text-xs font-bold uppercase transition disabled:cursor-not-allowed disabled:opacity-35 sm:px-3 sm:py-2 ${
                isLeaveToOpponent
                  ? 'border border-[#F5C542]/50 bg-[#F5C542]/15 text-[#F5C542] hover:bg-[#F5C542]/25'
                  : 'console-key-dark text-[#CBD5E1] hover:text-amber-200'
              }`}
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{passButtonLabel}</span>
            </button>
          </form>
        </>
      )}
    </div>
  );
}

export function BidControls({
  state,
  role,
  isHost,
  onBid,
  onPass,
  onFinalize,
}: BidControlsProps) {
  const minValidBid = getMinimumValidBid(state);
  const soldCount = state.history.filter((h) => h.status === 'sold').length;
  const skippedCount = state.history.filter((h) => h.status === 'skipped').length;
  const remainingCount = Math.max(
    0,
    state.totalCharacters - state.history.length
  );
  const progressPct =
    state.totalCharacters > 0
      ? Math.round((state.history.length / state.totalCharacters) * 100)
      : 0;

  const showBlue = state.mode === 'local' || role === 'blue';
  const showRed = state.mode === 'local' || role === 'red';

  return (
    <section
      aria-label="Açık artırma konsolu ve ilerleme"
      className="bg-carbon broadcast-panel safe-bottom sticky bottom-0 z-20 space-y-3 rounded-t-2xl border-t-2 border-[#F5C542]/45 p-3 shadow-[0_-12px_32px_rgba(0,0,0,0.7)] md:static md:space-y-4 md:rounded-2xl md:border-t md:border-white/12 md:p-5 md:shadow-none"
    >
      {/* Broadcast Progress Telemetry */}
      <div className="space-y-1.5 sm:space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="font-display font-bold tracking-wide text-white uppercase">
              İlerleme:{' '}
              <span className="font-mono-num text-[#F5C542]">
                {state.history.length}/{state.totalCharacters}
              </span>
            </span>
            <span className="hidden text-emerald-300 sm:inline">
              Dağıtılan: <strong className="font-mono-num">{soldCount}</strong>
            </span>
            {skippedCount > 0 ? (
              <span className="hidden text-[#9BA4B5] sm:inline">
                Atlanan:{' '}
                <strong className="font-mono-num">{skippedCount}</strong>
              </span>
            ) : null}
            <span className="hidden text-sky-300 sm:inline">
              Kalan: <strong className="font-mono-num">{remainingCount}</strong>
            </span>
            {state.settings.equalSquadMode && state.settings.maxRosterSize ? (
              <span className="rounded bg-[#F5C542]/15 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[#F5C542] sm:px-2">
                {state.settings.maxRosterSize} vs{' '}
                {state.settings.maxRosterSize}
              </span>
            ) : null}
          </div>
          <span className="font-mono-num font-bold text-[#F5C542]">
            %{progressPct}
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-[#090B10] sm:h-2.5">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${progressPct}%`,
              background:
                'linear-gradient(to right var(--in-oklch), #2196F3, #F5C542, #F44336)',
            }}
          />
        </div>
      </div>

      {/* Console Controls */}
      {showBlue || showRed ? (
        <div
          className={`grid gap-2.5 sm:gap-3 ${
            showBlue && showRed ? 'md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {showBlue ? (
            <TeamControlCard
              state={state}
              team="blue"
              minValidBid={minValidBid}
              onBid={onBid}
              onPass={onPass}
            />
          ) : null}
          {showRed ? (
            <TeamControlCard
              state={state}
              team="red"
              minValidBid={minValidBid}
              onBid={onBid}
              onPass={onPass}
            />
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#090B10]/80 px-4 py-3 text-center text-xs text-[#9BA4B5]">
          {role === 'spectator'
            ? 'İzleyici modundasınız. Canlı yayını takip ediyorsunuz.'
            : 'Hakem / Yönetici konsolundasınız. Teklifleri takip edip satışı onaylayabilirsiniz.'}
        </div>
      )}

      {/* Host Hammer Action */}
      {isHost ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-2.5 sm:gap-3 sm:pt-3">
          <p className="hidden text-xs text-[#9BA4B5] sm:block">
            {state.currentBidder
              ? `Çekiç vurulduğunda ${state.currentCharacter?.name}, ${state.currentBid}${state.settings.currencySymbol} karşılığında ${state.players[state.currentBidder].name} kadrosuna geçer.`
              : state.settings.equalSquadMode
                ? 'Eşit kadro modunda teklifsiz tamamlanırsa kart 0 bedelle sıradaki eksik kadroya eklenir.'
                : 'Henüz teklif yok. Tamamlarsanız kart bu turda atlanır.'}
          </p>
          <button
            type="button"
            disabled={state.status !== 'active'}
            onClick={onFinalize}
            className="console-key-gold inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold tracking-wide uppercase disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:px-5"
          >
            <Gavel className="h-4 w-4" aria-hidden="true" />
            <span>
              {state.currentBidder
                ? 'Açık Artırmayı Tamamla (Sat)'
                : state.settings.equalSquadMode
                  ? `Kartı 0${state.settings.currencySymbol} ile Dağıt`
                  : 'Karakteri Geç (Teklifsiz)'}
            </span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
