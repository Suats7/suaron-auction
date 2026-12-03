import { useState } from 'react';
import { Pause, Play, Radio } from 'lucide-react';
import type {
  AuctionRoomState,
  Category,
  GameSettings,
  RecentGameSummary,
} from '@suaron/shared';

interface BroadcastTickerProps {
  roomState: AuctionRoomState | null;
  categories: Category[];
  settings: GameSettings;
  recentGames: RecentGameSummary[];
}

export function BroadcastTicker({
  roomState,
  categories,
  settings,
  recentGames,
}: BroadcastTickerProps) {
  const [paused, setPaused] = useState(false);

  const totalCards = categories.reduce(
    (sum, cat) => sum + (cat.characterCount ?? 0),
    0
  );

  const items: string[] = roomState
    ? [
        `ODA ${roomState.roomCode} · ${roomState.categoryName.toUpperCase()}`,
        ...(roomState.scenarioTitle
          ? [`SENARYO: ${roomState.scenarioTitle.toUpperCase()}`]
          : []),
        roomState.currentCharacter
          ? `SAHNEDEKİ KART: ${roomState.currentCharacter.name.toUpperCase()}`
          : `FİNAL SONUCU: ${
              roomState.winner === 'blue'
                ? roomState.players.blue.name
                : roomState.winner === 'red'
                  ? roomState.players.red.name
                  : roomState.winner === 'draw'
                    ? 'BERABERE'
                    : 'KADRO KARŞILAŞTIRMASI'
            }`,
        `GÜNCEL TEKLİF: ${roomState.currentBid}${roomState.settings.currencySymbol}${
          roomState.currentBidder
            ? ` (${roomState.players[roomState.currentBidder].name})`
            : ''
        }`,
        `${roomState.players.blue.name}: ${roomState.players.blue.remainingBudget}${roomState.settings.currencySymbol} (${roomState.players.blue.roster.length} KART)`,
        `${roomState.players.red.name}: ${roomState.players.red.remainingBudget}${roomState.settings.currencySymbol} (${roomState.players.red.roster.length} KART)`,
        ...roomState.activityLog.slice(0, 3).map((a) => a.message),
      ]
    : [
        `SUARON BROADCAST ARENA HAZIR`,
        `${categories.length} KATEGORİ · ${totalCards.toLocaleString('tr-TR')} KOLEKSİYON KARTI`,
        `AKTİF BÜTÇE: ${settings.blueStartingBudget ?? settings.startingBudget}${settings.currencySymbol} VS ${settings.redStartingBudget ?? settings.startingBudget}${settings.currencySymbol}`,
        `TEKLİF SİSTEMİ: ${settings.turnRule === 'alternating' ? 'SIRALI TUR' : 'SERBEST'} · ${settings.passRule === 'instant_award' ? 'PAS = ANINDA SATIŞ' : 'MANUEL ÇEKİÇ'}`,
        ...(recentGames[0]
          ? [
              `SON YAYIN: ${recentGames[0].categoryName} (${recentGames[0].blueName} vs ${recentGames[0].redName})`,
            ]
          : []),
      ];

  return (
    <div
      className={`broadcast-ticker-wrap border-b border-white/10 bg-[#080A0E] ${
        roomState ? 'hidden sm:block' : ''
      }`}
      data-paused={paused ? 'true' : 'false'}
    >
      <div className="mx-auto flex max-w-[1480px] items-center gap-2 px-3 py-1 sm:gap-3 sm:px-6 sm:py-1.5">
        <div className="broadcast-skew shrink-0 bg-[#F44336] px-2 py-0.5 shadow-md shadow-[#F44336]/25 sm:px-2.5">
          <span className="broadcast-unskew font-display flex items-center gap-1 text-[10px] font-bold tracking-widest text-white uppercase sm:gap-1.5 sm:text-[11px]">
            <Radio className="h-3 w-3" aria-hidden="true" />
            <span>{roomState ? 'CANLI YAYIN' : 'STÜDYO'}<span className="hidden sm:inline">{roomState ? '' : ' AKIŞI'}</span></span>
          </span>
        </div>

        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="broadcast-ticker-track font-mono-num text-[11px] font-semibold tracking-wide text-white/85">
            {[0, 1].map((dupIndex) => (
              <div
                key={dupIndex}
                aria-hidden={dupIndex === 1 ? 'true' : undefined}
                className="flex items-center gap-6"
              >
                {items.map((text, idx) => (
                  <span
                    key={`${dupIndex}-${idx}`}
                    className="inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <span className="h-1.5 w-1.5 rotate-45 bg-[#F5C542]" />
                    <span>{text}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Yayın şeridini oynat' : 'Yayın şeridini duraklat'}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 bg-[#151922] px-2 py-0.5 text-[11px] font-semibold text-[#9BA4B5] transition hover:border-[#F5C542]/50 hover:text-white"
        >
          {paused ? (
            <>
              <Play className="h-3 w-3 text-[#F5C542]" aria-hidden="true" />
              <span className="hidden sm:inline">Şeridi Oynat</span>
            </>
          ) : (
            <>
              <Pause className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">Şeridi Duraklat</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
