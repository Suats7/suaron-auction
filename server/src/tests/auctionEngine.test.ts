import { describe, expect, it } from 'vitest';
import type { Character } from '@suaron/shared';
import {
  computeGameSummary,
  createInitialSession,
  declareWinner,
  extractBaseEntityKey,
  finalizeCurrentRound,
  pauseGame,
  placeBid,
  passTurn,
  resumeGame,
  undoLastAction,
} from '../engine/auctionEngine.ts';

function makeChars(names: string[]): Character[] {
  const now = '2026-01-01T00:00:00.000Z';
  return names.map((name, idx) => ({
    id: `char-${idx + 1}`,
    categoryId: 'cat-test',
    name,
    description: `${name} açıklaması`,
    imageUrl: `/api/portraits/char-${idx + 1}.svg`,
    basePrice: idx + 1,
    createdAt: now,
    updatedAt: now,
  }));
}

describe('auctionEngine', () => {
  it('executes the exact Thanos bidding scenario and deducts budget only on sale', () => {
    const chars = makeChars(['Thanos', 'Joker']);
    const session = createInitialSession({
      gameId: 'g-1',
      roomCode: 'THANOS',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-test',
      categoryName: 'Efsane Kötü Adamlar',
      blueName: 'Yarışmacı 1',
      redName: 'Yarışmacı 2',
      characters: chars,
      settings: {
        startingBudget: 20,
        minBidIncrement: 1,
        startingPriceMode: 'zero',
        turnRule: 'alternating',
        passRule: 'instant_award',
        equalSquadMode: false,
        maxRosterSize: null,
      },
      // Deterministic rng keeps Thanos at index 0 after Fisher-Yates
      rng: () => 0.999,
    });

    expect(session.state.currentCharacter?.name).toBe('Thanos');
    expect(session.state.players.blue.remainingBudget).toBe(20);
    expect(session.state.players.red.remainingBudget).toBe(20);

    // Yarışmacı 1: 2$
    expect(placeBid(session, 'blue', 2).ok).toBe(true);
    // Budget MUST NOT be deducted before purchase completion
    expect(session.state.players.blue.remainingBudget).toBe(20);
    expect(session.state.currentBid).toBe(2);
    expect(session.state.currentBidder).toBe('blue');

    // Yarışmacı 2: 3$
    expect(placeBid(session, 'red', 3).ok).toBe(true);
    expect(session.state.players.red.remainingBudget).toBe(20);

    // Yarışmacı 1: 5$
    expect(placeBid(session, 'blue', 5).ok).toBe(true);
    expect(session.state.currentBid).toBe(5);

    // Yarışmacı 2: Pas -> Thanos sold for 5$ to Yarışmacı 1
    const passRes = passTurn(session, 'red');
    expect(passRes.ok).toBe(true);

    expect(session.state.players.blue.remainingBudget).toBe(15);
    expect(session.state.players.blue.spentBudget).toBe(5);
    expect(session.state.players.blue.roster).toHaveLength(1);
    expect(session.state.players.blue.roster[0]?.character.name).toBe('Thanos');
    expect(session.state.players.blue.roster[0]?.price).toBe(5);

    expect(session.state.players.red.remainingBudget).toBe(20);
    expect(session.state.currentCharacter?.name).toBe('Joker');
  });

  it('enforces budget cap, min increment, turn order, and zero-budget lock', () => {
    const chars = makeChars(['Batman', 'Superman']);
    const session = createInitialSession({
      gameId: 'g-2',
      roomCode: 'RULES1',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-test',
      categoryName: 'DC',
      blueName: 'Mavi',
      redName: 'Kırmızı',
      characters: chars,
      settings: {
        startingBudget: 10,
        minBidIncrement: 2,
        startingPriceMode: 'fixed',
        fixedStartingPrice: 3,
        turnRule: 'alternating',
        equalSquadMode: false,
        maxRosterSize: null,
      },
      rng: () => 0.999,
    });

    // Wrong turn (red cannot open when blue starts)
    expect(placeBid(session, 'red', 3).ok).toBe(false);

    // Below fixed opening price (3)
    expect(placeBid(session, 'blue', 2).ok).toBe(false);

    // Over budget (11 > 10)
    expect(placeBid(session, 'blue', 11).ok).toBe(false);

    // Valid opening bid by blue (all-in 10)
    expect(placeBid(session, 'blue', 10).ok).toBe(true);

    // Red cannot bid 11 (< 10 + minBidIncrement 2 = 12) and budget is 10
    expect(placeBid(session, 'red', 10).ok).toBe(false);

    // Red passes -> blue wins for 10, blue now has 0 budget
    expect(passTurn(session, 'red').ok).toBe(true);
    expect(session.state.players.blue.remainingBudget).toBe(0);

    // On second character, red starts because blue has 0 budget
    expect(session.state.currentTurn).toBe('red');
    // Blue cannot bid with 0 budget even in free mode
    session.state.settings.turnRule = 'free';
    expect(placeBid(session, 'blue', 3).ok).toBe(false);
  });

  it('guarantees no character appears twice and supports full undo across sales and finish', () => {
    const chars = makeChars(['A', 'B', 'C', 'D']);
    const session = createInitialSession({
      gameId: 'g-3',
      roomCode: 'UNIQUE',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-test',
      categoryName: 'Test',
      blueName: 'Mavi',
      redName: 'Kırmızı',
      characters: chars,
      settings: {
        startingBudget: 20,
        passRule: 'manual_hammer',
        winnerRule: 'roster_comparison',
        equalSquadMode: false,
        maxRosterSize: null,
      },
    });

    const seenIds = new Set<string>();
    while (session.state.status !== 'finished') {
      const ch = session.state.currentCharacter!;
      expect(seenIds.has(ch.id)).toBe(false);
      seenIds.add(ch.id);

      const bidder = session.state.currentTurn;
      expect(placeBid(session, bidder, 2).ok).toBe(true);
      // manual_hammer: passing does not auto-sell until host calls finalizeCurrentRound
      const other = bidder === 'blue' ? 'red' : 'blue';
      expect(passTurn(session, other).ok).toBe(true);
      expect(session.state.currentCharacter?.id).toBe(ch.id);
      expect(finalizeCurrentRound(session).ok).toBe(true);
    }

    expect(seenIds.size).toBe(4);
    expect(session.state.status).toBe('finished');
    // roster_comparison must NOT assume any character strength automatically
    expect(session.state.winner).toBeNull();

    // Undo from finished restores the 4th character before finalization and refunds budget!
    const spentBeforeUndo =
      session.state.players.blue.spentBudget +
      session.state.players.red.spentBudget;
    expect(undoLastAction(session).ok).toBe(true);
    expect(session.state.status).toBe('active');
    expect(session.state.currentCharacter).not.toBeNull();
    const spentAfterUndo =
      session.state.players.blue.spentBudget +
      session.state.players.red.spentBudget;
    expect(spentAfterUndo).toBe(spentBeforeUndo - 2);

    // Re-finalize and declare winner
    expect(finalizeCurrentRound(session).ok).toBe(true);
    expect(session.state.status).toBe('finished');
    expect(declareWinner(session, 'blue').ok).toBe(true);
    expect(session.state.winner).toBe('blue');

    const summary = computeGameSummary(session.state);
    expect(summary.totalSold).toBe(4);
    expect(summary.totalBids).toBe(4);
  });

  it('blocks actions while paused and resumes cleanly', () => {
    const chars = makeChars(['Gandalf', 'Aragorn']);
    const session = createInitialSession({
      gameId: 'g-4',
      roomCode: 'PAUSE1',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-test',
      categoryName: 'Film',
      blueName: 'Mavi',
      redName: 'Kırmızı',
      characters: chars,
    });

    expect(pauseGame(session).ok).toBe(true);
    expect(session.state.status).toBe('paused');
    expect(placeBid(session, 'blue', 1).ok).toBe(false);
    expect(passTurn(session, 'blue').ok).toBe(false);

    expect(resumeGame(session).ok).toBe(true);
    expect(session.state.status).toBe('active');
    expect(placeBid(session, 'blue', 1).ok).toBe(true);
  });

  it('5v5 equalSquadMode: auto-awards remaining 4 cards at 0 CR when one team reaches 5 cards after first-round 20 CR all-in', () => {
    const chars = makeChars([
      'Futbol',
      'Basketbol',
      'Tenis',
      'Boks',
      'Voleybol',
      'Yüzme',
      'Satranç',
      'Okçuluk',
      'Güreş',
      'Motor Sporları',
      'Ekstra Kart 11',
    ]);
    const session = createInitialSession({
      gameId: 'g-5v5-1',
      roomCode: 'FIVEV5',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-sports',
      categoryName: 'Spor Arenası',
      blueName: 'Mavi Takım',
      redName: 'Kırmızı Takım',
      characters: chars,
      settings: {
        startingBudget: 20,
        equalSquadMode: true,
        maxRosterSize: 5,
      },
    });

    // 11-card pool trims cleanly to 5v5 = 10 cards
    expect(session.state.totalCharacters).toBe(10);

    // Round 1: Blue goes all-in 20 CR -> opponent can't outbid (20 + 1 > 20), instant award to Blue!
    expect(placeBid(session, 'blue', 20).ok).toBe(true);
    expect(session.state.players.blue.remainingBudget).toBe(0);
    expect(session.state.players.blue.roster).toHaveLength(1);

    // Rounds 2..6: Red buys 5 cards for 1 CR each (opponent Blue has 0 CR, so each 1 CR bid awards immediately)
    for (let i = 0; i < 5; i += 1) {
      expect(session.state.status).toBe('active');
      expect(session.state.currentTurn).toBe('red');
      expect(placeBid(session, 'red', 1).ok).toBe(true);
    }

    // As soon as Red hits 5 cards, the remaining 4 cards go to Blue at 0 CR and the match finishes 5 vs 5!
    expect(session.state.status).toBe('finished');
    expect(session.state.players.red.roster).toHaveLength(5);
    expect(session.state.players.red.remainingBudget).toBe(15);
    expect(session.state.players.blue.roster).toHaveLength(5);
    expect(session.state.players.blue.remainingBudget).toBe(0);
    expect(session.state.players.blue.roster.slice(1).every((r) => r.price === 0)).toBe(true);

    // Undo restores cleanly before Red's 5th purchase and auto-distributed 4 cards
    expect(undoLastAction(session).ok).toBe(true);
    expect(session.state.status).toBe('active');
    expect(session.state.players.red.roster).toHaveLength(4);
    expect(session.state.players.blue.roster).toHaveLength(1);
    expect(session.state.players.red.remainingBudget).toBe(16);
  });

  it('5v5 equalSquadMode: allows leaving unwanted cards to 0-budget opponent at 0 CR and still finishes 5 vs 5', () => {
    const chars = makeChars(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    const session = createInitialSession({
      gameId: 'g-5v5-2',
      roomCode: 'LEAVE0',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-sports',
      categoryName: 'Spor',
      blueName: 'Mavi',
      redName: 'Kırmızı',
      characters: chars,
    });

    // Blue spends 20 CR on card 1
    expect(placeBid(session, 'blue', 20).ok).toBe(true);
    expect(session.state.players.blue.roster).toHaveLength(1);

    // Card 2 & 3: Red doesn't want them and clicks Pass ("Rakibe Bırak") -> goes to Blue at 0 CR immediately!
    expect(passTurn(session, 'red').ok).toBe(true);
    expect(session.state.players.blue.roster).toHaveLength(2);
    expect(session.state.players.blue.roster[1]?.price).toBe(0);

    expect(passTurn(session, 'red').ok).toBe(true);
    expect(session.state.players.blue.roster).toHaveLength(3);

    // Red buys the next 5 cards at 1 CR each -> remaining 2 cards go to Blue -> 5 vs 5!
    for (let i = 0; i < 5; i += 1) {
      expect(placeBid(session, 'red', 1).ok).toBe(true);
    }

    expect(session.state.status).toBe('finished');
    expect(session.state.players.blue.roster).toHaveLength(5);
    expect(session.state.players.red.roster).toHaveLength(5);
  });

  it('5v5 equalSquadMode: handles both teams at 0 CR using 0 CR claim and pass-to-opponent without deadlock', () => {
    const chars = makeChars(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    const session = createInitialSession({
      gameId: 'g-5v5-3',
      roomCode: 'BOTH00',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-sports',
      categoryName: 'Spor',
      blueName: 'Mavi',
      redName: 'Kırmızı',
      characters: chars,
    });

    // Blue takes card 1 for 20 CR, Red takes card 2 for 20 CR -> both at 0 CR
    expect(placeBid(session, 'blue', 20).ok).toBe(true);
    expect(placeBid(session, 'red', 20).ok).toBe(true);
    expect(session.state.players.blue.remainingBudget).toBe(0);
    expect(session.state.players.red.remainingBudget).toBe(0);
    expect(session.state.status).toBe('active');

    // Alternating 0 CR claim or pass-to-opponent distributes until 5 vs 5 finishes cleanly
    let guard = 0;
    while (session.state.status !== 'finished' && guard < 20) {
      const turn = session.state.currentTurn;
      if (guard % 2 === 0) {
        expect(placeBid(session, turn, 0).ok).toBe(true);
      } else {
        expect(passTurn(session, turn).ok).toBe(true);
      }
      guard += 1;
    }

    expect(session.state.status).toBe('finished');
    expect(session.state.players.blue.roster).toHaveLength(5);
    expect(session.state.players.red.roster).toHaveLength(5);
  });

  it('selectDiverseDeck prevents same base entity duplicates in one match and prioritizes unseen cards', () => {
    const chars = makeChars([
      'Fatih Sultan Mehmet',
      'Fatih Sultan Mehmet · Kuşatma',
      'Mustafa Kemal Atatürk',
      'Mustafa Kemal Atatürk · Kurmay Zekâsı',
      'Mete Han',
      'Mete Han · Gece Baskını',
      'Sultan Alparslan',
      'Sultan Alparslan · Meydan Savaşı',
    ]);

    const first = createInitialSession({
      gameId: 'g-div-1',
      roomCode: 'DIV001',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-test',
      categoryName: 'Tarihi Liderler',
      scenarioTitle: 'Meydan Savaşı',
      scenarioDescription: 'Açık arazi kapışması',
      blueName: 'Mavi',
      redName: 'Kırmızı',
      characters: chars,
      settings: { equalSquadMode: true, maxRosterSize: 2 },
    });

    expect(first.deck).toHaveLength(4);
    expect(first.state.scenarioTitle).toBe('Meydan Savaşı');
    const baseKeys = new Set(first.deck.map(extractBaseEntityKey));
    expect(baseKeys.size).toBe(4);

    const recentIds = new Set(first.deck.map((c) => c.id));
    const second = createInitialSession({
      gameId: 'g-div-2',
      roomCode: 'DIV002',
      mode: 'local',
      hostRole: 'host',
      categoryId: 'cat-test',
      categoryName: 'Tarihi Liderler',
      blueName: 'Mavi',
      redName: 'Kırmızı',
      characters: chars,
      recentCharacterIds: recentIds,
      settings: { equalSquadMode: true, maxRosterSize: 2 },
    });

    expect(second.deck).toHaveLength(4);
    expect(second.deck.some((c) => recentIds.has(c.id))).toBe(false);
    expect(new Set(second.deck.map(extractBaseEntityKey)).size).toBe(4);
  });
});
