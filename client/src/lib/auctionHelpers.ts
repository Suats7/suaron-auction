import type { AuctionRoomState } from '@suaron/shared';

export function getOpeningMinimumBid(state: AuctionRoomState): number {
  const { settings, currentCharacter } = state;
  if (settings.startingPriceMode === 'character_base') {
    const base = currentCharacter?.basePrice;
    if (typeof base === 'number' && base > 0) return base;
    return Math.max(1, settings.minBidIncrement);
  }
  if (settings.startingPriceMode === 'fixed') {
    return Math.max(1, settings.fixedStartingPrice);
  }
  return Math.max(1, settings.minBidIncrement);
}

export function getMinimumValidBid(state: AuctionRoomState): number {
  if (state.currentBidder === null) {
    return getOpeningMinimumBid(state);
  }
  return state.currentBid + state.settings.minBidIncrement;
}
