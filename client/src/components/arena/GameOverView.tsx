import {
  Award,
  Flame,
  Home,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import type {
  AuctionRoomState,
  GameSummaryStats,
  TeamId,
} from '@suaron/shared';
import { CharacterPortrait } from '../ui/CharacterPortrait.tsx';

interface GameOverViewProps {
  state: AuctionRoomState;
  summary: GameSummaryStats;
  isHost: boolean;
  onDeclareWinner: (winner: TeamId | 'draw') => void;
  onRematch: () => void;
  onUndo: () => void;
  onExitToLobby: () => void;
}

export function GameOverView({
  state,
  summary,
  isHost,
  onDeclareWinner,
  onRematch,
  onUndo,
  onExitToLobby,
}: GameOverViewProps) {
  const blue = state.players.blue;
  const red = state.players.red;
  const currency = state.settings.currencySymbol;

  const winnerHeading =
    state.winner === 'blue'
      ? `${blue.name} Kazandı!`
      : state.winner === 'red'
        ? `${red.name} Kazandı!`
        : state.winner === 'draw'
          ? 'Mücadele Berabere Bitti!'
          : 'Kadro Karşılaştırması Zamanı';

  return (
    <main className="mx-auto w-full max-w-[1360px] flex-1 space-y-5 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-8">
      {/* Broadcast Championship Podium */}
      <section className="bg-carbon neon-stage-gold relative overflow-hidden rounded-2xl">
        <div className="broadcast-stripes flex items-center justify-center gap-2 border-b border-white/10 px-3 py-2 text-[11px] font-bold tracking-widest text-[#F5C542] uppercase sm:py-2.5 sm:text-xs">
          <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>YAYIN SONU · {state.categoryName}</span>
        </div>

        <div className="p-4 text-center sm:p-8">
          <h1 className="font-display text-[clamp(1.5rem,5vw,3rem)] leading-tight font-bold tracking-wide text-white uppercase">
            {winnerHeading}
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-xs text-[#9BA4B5] sm:text-base">
            {state.winnerReason ??
              'Tüm karakterler dağıtıldı. İki takımın kadrolarını ve harcamalarını inceleyin.'}
          </p>

          {state.scenarioTitle ? (
            <div className="mx-auto mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#F5C542]/30 bg-[#0B0D12]/80 px-3.5 py-1.5 text-xs">
              <span className="font-mono-num font-bold text-[#F5C542] uppercase">
                Senaryo:
              </span>
              <span className="font-semibold text-white">
                {state.scenarioTitle}
              </span>
            </div>
          ) : null}

          {state.settings.winnerRule === 'roster_comparison' && isHost ? (
            <div className="mt-4 flex flex-col items-stretch justify-center gap-2 sm:mt-5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
              <button
                type="button"
                onClick={() => onDeclareWinner('blue')}
                className="console-key-blue w-full rounded-xl px-4 py-2.5 text-xs font-extrabold uppercase sm:w-auto sm:py-2"
              >
                {blue.name} Kazandı
              </button>
              <button
                type="button"
                onClick={() => onDeclareWinner('draw')}
                className="console-key-dark w-full rounded-xl px-4 py-2.5 text-xs font-extrabold uppercase sm:w-auto sm:py-2"
              >
                Berabere
              </button>
              <button
                type="button"
                onClick={() => onDeclareWinner('red')}
                className="console-key-red w-full rounded-xl px-4 py-2.5 text-xs font-extrabold uppercase sm:w-auto sm:py-2"
              >
                {red.name} Kazandı
              </button>
            </div>
          ) : null}

          <div className="mt-5 flex flex-col items-stretch justify-center gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={onRematch}
                  className="console-key-gold inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold uppercase sm:w-auto"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Aynı Ayarlarla Tekrar Oyna</span>
                </button>
                {state.canUndo ? (
                  <button
                    type="button"
                    onClick={onUndo}
                    className="console-key-dark inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold uppercase sm:w-auto"
                  >
                    <Undo2 className="h-4 w-4" aria-hidden="true" />
                    <span>Son İşlemi Geri Al</span>
                  </button>
                ) : null}
              </>
            ) : null}
            <button
              type="button"
              onClick={onExitToLobby}
              className="console-key-dark inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold uppercase sm:w-auto"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Ana Menüye Dön</span>
            </button>
          </div>
        </div>
      </section>

      {/* Highlight Broadcast Metrics */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <article className="bg-carbon broadcast-panel col-span-2 rounded-2xl border border-[#F5C542]/40 p-3.5 sm:col-span-1 sm:p-4">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#F5C542] uppercase">
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>En Pahalı Transfer</span>
          </div>
          {summary.mostExpensivePurchase ? (
            <div className="mt-3 flex items-center gap-3">
              <div className="w-16 shrink-0">
                <CharacterPortrait
                  name={summary.mostExpensivePurchase.character.name}
                  imageUrl={summary.mostExpensivePurchase.character.imageUrl}
                  interactive3d
                  foilTone={
                    summary.mostExpensivePurchase.team === 'blue'
                      ? 'blue'
                      : 'red'
                  }
                  size="md"
                />
              </div>
              <div className="min-w-0">
                <div className="font-display truncate text-base font-bold text-white uppercase">
                  {summary.mostExpensivePurchase.character.name}
                </div>
                <div className="mt-1 text-xs text-[#9BA4B5]">
                  {state.players[summary.mostExpensivePurchase.team].name} ·{' '}
                  <strong className="font-mono-num text-[#F5C542]">
                    {summary.mostExpensivePurchase.price}
                    {currency}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#9BA4B5]">Satın alma yok</p>
          )}
        </article>

        <article className="bg-carbon broadcast-panel rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-sky-300 uppercase">
            <Flame className="h-4 w-4" aria-hidden="true" />
            <span>En Çekişmeli Tur</span>
          </div>
          {summary.mostContestedRound ? (
            <div className="mt-3">
              <div className="font-display text-lg font-bold text-white uppercase">
                {summary.mostContestedRound.character.name}
              </div>
              <div className="font-mono-num mt-1 text-xs text-[#9BA4B5]">
                {summary.mostContestedRound.bidCount} teklif savaşı
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#9BA4B5]">Veri yok</p>
          )}
        </article>

        <article className="bg-carbon broadcast-panel rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-emerald-300 uppercase">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>En Uygun Fırsat</span>
          </div>
          {summary.cheapestPurchase ? (
            <div className="mt-3">
              <div className="font-display text-lg font-bold text-white uppercase">
                {summary.cheapestPurchase.character.name}
              </div>
              <div className="mt-1 text-xs text-[#9BA4B5]">
                {state.players[summary.cheapestPurchase.team].name} ·{' '}
                <strong className="font-mono-num text-emerald-300">
                  {summary.cheapestPurchase.price}
                  {currency}
                </strong>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#9BA4B5]">Satın alma yok</p>
          )}
        </article>

        <article className="bg-carbon broadcast-panel rounded-2xl p-4">
          <div className="text-xs font-bold tracking-wider text-white/90 uppercase">
            Yayın Özeti
          </div>
          <dl className="mt-3 space-y-1.5 text-xs text-[#9BA4B5]">
            <div className="flex justify-between">
              <dt>Satılan Kart</dt>
              <dd className="font-mono-num font-bold text-white">
                {summary.totalSold}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Atlanan Kart</dt>
              <dd className="font-mono-num font-bold text-white">
                {summary.totalSkipped}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Toplam Teklif</dt>
              <dd className="font-mono-num font-bold text-[#F5C542]">
                {summary.totalBids}
              </dd>
            </div>
          </dl>
        </article>
      </section>

      {/* Side-by-Side Roster Comparison */}
      <section className="grid gap-5 lg:grid-cols-2">
        {[blue, red].map((player) => {
          const isBlue = player.team === 'blue';
          return (
            <div
              key={player.team}
              className={`bg-carbon rounded-2xl p-3.5 sm:p-5 ${
                isBlue ? 'neon-panel-blue' : 'neon-panel-red'
              }`}
            >
              <div className="flex flex-col gap-3 border-b border-white/10 pb-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pb-4">
                <div className="min-w-0">
                  <span
                    className={`font-mono-num text-xs font-bold tracking-wider uppercase ${
                      isBlue ? 'text-sky-300' : 'text-rose-300'
                    }`}
                  >
                    {isBlue ? 'P1 // Mavi Takım' : 'P2 // Kırmızı Takım'}
                  </span>
                  <h2 className="font-display text-xl font-bold text-white uppercase sm:text-2xl">
                    {player.name}
                  </h2>
                </div>

                <div className="grid grid-cols-3 gap-2 text-right sm:flex sm:gap-2.5">
                  <div className="rounded-xl border border-white/10 bg-[#090B10] px-2.5 py-2 sm:px-3">
                    <div className="text-[10px] text-[#9BA4B5] uppercase">
                      Harcama
                    </div>
                    <div className="font-mono-num text-base font-bold text-white">
                      {player.spentBudget}
                      {currency}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090B10] px-3 py-2">
                    <div className="text-[10px] text-[#9BA4B5] uppercase">
                      Kalan
                    </div>
                    <div className="font-mono-num text-base font-bold text-[#F5C542]">
                      {player.remainingBudget}
                      {currency}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090B10] px-3 py-2">
                    <div className="text-[10px] text-[#9BA4B5] uppercase">
                      Kadro
                    </div>
                    <div className="font-mono-num text-base font-bold text-white">
                      {player.roster.length}
                    </div>
                  </div>
                </div>
              </div>

              {player.roster.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#9BA4B5]">
                  Bu takım hiç karakter satın almadı.
                </p>
              ) : (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {player.roster.map((item) => (
                    <div
                      key={`${item.character.id}-${item.roundIndex}`}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#090B10]/90 p-2.5"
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
                            {item.bidCount} teklif
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num shrink-0 rounded bg-[#F5C542]/18 px-2 py-1 text-xs font-extrabold text-[#F5C542]">
                        {item.price}
                        {currency}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </main>
  );
}
