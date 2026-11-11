// /shared/src/rules/flip7-engine.ts
import {
  ActionFeedEntry,
  ActionType,
  Card,
  CardColorTheme,
  ModifierType,
  OddsMatrixAnalysis,
  PendingActionInterrupt,
  PlayerState,
  PublicRoomState,
  RoundHistoryEntry,
  CardCountStat,
} from '../models/game.models.js';
import { maxPlayersForMode, MIN_PLAYERS } from '../models/room-config.js';

export const NUMBER_CARD_COUNTS: Record<number, number> = {
  0: 1,
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  11: 11,
  12: 12,
};

export const COLOR_THEMES_BY_NUMBER: Record<number, CardColorTheme> = {
  0: 'rose',
  1: 'blue',
  2: 'cyan',
  3: 'emerald',
  4: 'purple',
  5: 'amber',
  6: 'blue',
  7: 'gold',
  8: 'cyan',
  9: 'emerald',
  10: 'purple',
  11: 'amber',
  12: 'rose',
};

export const PRESET_PLAYER_COLORS = [
  '#ae291b', // Vermilion Punch
  '#1d3557', // Royal Indigo
  '#2a9d8f', // Forest Sage
  '#f4a261', // Marigold Sun
  '#7209b7', // Velvet Mulberry
  '#e04d3a', // Coral
  '#006874', // Teal
  '#8b4c11', // Amber Walnut
];

/** One complete deck per group of up to 18 seated players. */
export function deckCountForPlayers(playerCount: number): number {
  return Math.max(1, Math.ceil(playerCount / 18));
}

/**
 * Generates the official 94-card Flip 7 deck:
 * - 79 Number Cards: 0 (x1), 1 (x1), 2 (x2), ..., 12 (x12)
 * - 9 Action Cards: Second Chance (x3), Freeze (x3), Flip Three (x3)
 * - 6 Modifier Cards: +2, +4, +6, +8, +10, x2 (1 each)
 */
export function createOfficialDeck(deckCount = 1): Card[] {
  if (!Number.isInteger(deckCount) || deckCount < 1) throw new RangeError('Invalid deck count.');
  const cards: Card[] = [];
  let seq = 1;

  // 1. Number Cards (0 to 12) -> 79 cards
  for (let num = 0; num <= 12; num++) {
    const count = NUMBER_CARD_COUNTS[num];
    for (let i = 0; i < count; i++) {
      cards.push({
        id: `card_${seq++}`,
        key: `NUM_${num}`,
        category: 'NUMBER',
        numberValue: num,
        label: num.toString(),
        subLabel: num === 7 ? '★ FLIP 7 KEY CARD ★' : `Number ${num}`,
        colorTheme: COLOR_THEMES_BY_NUMBER[num],
      });
    }
  }

  // 2. Action Cards -> 9 cards
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: `card_${seq++}`,
      key: 'ACT_SECOND_CHANCE',
      category: 'ACTION',
      actionType: 'SECOND_CHANCE',
      label: 'Second Chance',
      subLabel: 'Shields from next duplicate bust',
      colorTheme: 'cyan',
    });
  }

  for (let i = 0; i < 3; i++) {
    cards.push({
      id: `card_${seq++}`,
      key: 'ACT_FREEZE',
      category: 'ACTION',
      actionType: 'FREEZE',
      label: 'Freeze',
      subLabel: 'Forces any player to bank and stay',
      colorTheme: 'blue',
    });
  }

  for (let i = 0; i < 3; i++) {
    cards.push({
      id: `card_${seq++}`,
      key: 'ACT_FLIP_THREE',
      category: 'ACTION',
      actionType: 'FLIP_THREE',
      label: 'Flip Three',
      subLabel: 'Forces player to flip 3 cards in a row',
      colorTheme: 'purple',
    });
  }

  // 3. Modifier Cards -> 6 cards (+2, +4, +6, +8, +10, x2)
  const flatBonuses: { mod: ModifierType; val: number }[] = [
    { mod: '+2', val: 2 },
    { mod: '+4', val: 4 },
    { mod: '+6', val: 6 },
    { mod: '+8', val: 8 },
    { mod: '+10', val: 10 },
  ];

  for (const b of flatBonuses) {
    cards.push({
      id: `card_${seq++}`,
      key: `MOD_PLUS_${b.val}`,
      category: 'MODIFIER',
      modifierType: b.mod,
      label: b.mod,
      subLabel: `Adds ${b.val} bonus points`,
      colorTheme: 'emerald',
    });
  }

  cards.push({
    id: `card_${seq++}`,
    key: 'MOD_X2',
    category: 'MODIFIER',
    modifierType: 'x2',
    label: 'x2',
    subLabel: 'Doubles sum of number cards',
    colorTheme: 'gold',
  });

  if (deckCount === 1) return cards;
  return Array.from({ length: deckCount }, (_, deck) => cards.map(card => ({
    ...card, id: `${card.id}_deck_${deck + 1}`,
  }))).flat();
}

/**
 * Fisher-Yates shuffle supporting custom randomInt or random float generator
 */
export function shuffleDeck<T>(
  array: T[],
  randomIndexFn: (maxExclusive: number) => number = (max) => Math.floor(Math.random() * max)
): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomIndexFn(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Computes un-ordered frequency map of remaining cards in the drawPile.
 * Safe to broadcast to clients for the Odds & Matrix feature without leaking card order.
 */
export function computeRemainingDeckCounts(drawPile: Card[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (let n = 0; n <= 12; n++) {
    counts[`NUM_${n}`] = 0;
  }
  counts['ACT_SECOND_CHANCE'] = 0;
  counts['ACT_FREEZE'] = 0;
  counts['ACT_FLIP_THREE'] = 0;
  counts['MOD_PLUS_2'] = 0;
  counts['MOD_PLUS_4'] = 0;
  counts['MOD_PLUS_6'] = 0;
  counts['MOD_PLUS_8'] = 0;
  counts['MOD_PLUS_10'] = 0;
  counts['MOD_X2'] = 0;

  for (const card of drawPile) {
    counts[card.key] = (counts[card.key] || 0) + 1;
  }
  return counts;
}

/**
 * Official Flip 7 Scoring Formula:
 * Round Score = (Sum of Number Cards * (has x2 ? 2 : 1)) + Sum of Flat Modifiers + (has 7 unique numbers ? 15 : 0)
 */
export function calculateRoundPoints(
  cards: Card[],
  options: { hasFlipSevenBonus?: boolean; isBusted?: boolean } = {}
): {
  numberPoints: number;
  bonusPoints: number;
  multiplier: number;
  flipSevenBonus: number;
  totalPoints: number;
  uniqueNumbers: number[];
} {
  if (options.isBusted) {
    return {
      numberPoints: 0,
      bonusPoints: 0,
      multiplier: 1,
      flipSevenBonus: 0,
      totalPoints: 0,
      uniqueNumbers: [],
    };
  }

  const numberCards = cards.filter(
    (c) => c.category === 'NUMBER' && typeof c.numberValue === 'number'
  );
  const uniqueNumbers = Array.from(
    new Set(numberCards.map((c) => c.numberValue as number))
  ).sort((a, b) => a - b);
  const numberPoints = uniqueNumbers.reduce((sum, n) => sum + n, 0);

  let bonusPoints = 0;
  let hasMultiplier = false;

  for (const c of cards) {
    if (c.category === 'MODIFIER') {
      if (c.modifierType === 'x2') {
        hasMultiplier = true;
      } else if (c.modifierType) {
        const val = parseInt(c.modifierType.replace('+', ''), 10);
        if (!Number.isNaN(val)) {
          bonusPoints += val;
        }
      }
    }
  }

  const multiplier = hasMultiplier ? 2 : 1;
  const isFlip7 = options.hasFlipSevenBonus ?? uniqueNumbers.length >= 7;
  const flipSevenBonus = isFlip7 ? 15 : 0;

  const totalPoints = numberPoints * multiplier + bonusPoints + flipSevenBonus;

  return {
    numberPoints,
    bonusPoints,
    multiplier,
    flipSevenBonus,
    totalPoints,
    uniqueNumbers,
  };
}

export function checkFlipSevenCondition(cards: Card[]): boolean {
  const numberCards = cards.filter(
    (c) => c.category === 'NUMBER' && typeof c.numberValue === 'number'
  );
  const unique = new Set(numberCards.map((c) => c.numberValue));
  return unique.size >= 7;
}

/**
 * Calculates Odds & Matrix probabilities strictly from `remainingDeckCounts` and `drawPileCount`
 * so it works identically in Offline and Online modes without ever exposing `drawPile`.
 */
export function calculateOddsMatrixFromCounts(
  remainingDeckCounts: Record<string, number>,
  drawPileCount: number,
  activePlayer: PlayerState | null,
  deckCount = 1
): OddsMatrixAnalysis {
  const activeNumbers = new Set<number>(
    (activePlayer?.numberCards || [])
      .filter((c) => c.category === 'NUMBER' && typeof c.numberValue === 'number')
      .map((c) => c.numberValue as number)
  );

  let duplicateCount = 0;
  for (const num of activeNumbers) {
    duplicateCount += remainingDeckCounts[`NUM_${num}`] || 0;
  }

  const rawBustPercent = drawPileCount > 0 ? (duplicateCount / drawPileCount) * 100 : 0;
  const effectiveBustPercent = activePlayer?.hasSecondChance ? 0 : rawBustPercent;

  const stats: CardCountStat[] = [];

  for (let num = 0; num <= 12; num++) {
    const total = NUMBER_CARD_COUNTS[num] * deckCount;
    const inDeck = remainingDeckCounts[`NUM_${num}`] || 0;
    const isHazard = activeNumbers.has(num);
    stats.push({
      key: `NUM_${num}`,
      label: num.toString(),
      category: 'NUMBER',
      numberValue: num,
      totalInDeck: total,
      inDeckRemaining: inDeck,
      revealedCount: Math.max(0, total - inDeck),
      drawChancePercent: drawPileCount > 0 ? (inDeck / drawPileCount) * 100 : 0,
      isBustHazardForActivePlayer: isHazard,
    });
  }

  const scInDeck = remainingDeckCounts['ACT_SECOND_CHANCE'] || 0;
  stats.push({
    key: 'ACT_SECOND_CHANCE',
    label: '2nd Chance',
    category: 'ACTION',
    totalInDeck: 3 * deckCount,
    inDeckRemaining: scInDeck,
    revealedCount: Math.max(0, 3 * deckCount - scInDeck),
    drawChancePercent: drawPileCount > 0 ? (scInDeck / drawPileCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  const freezeInDeck = remainingDeckCounts['ACT_FREEZE'] || 0;
  stats.push({
    key: 'ACT_FREEZE',
    label: 'Freeze',
    category: 'ACTION',
    totalInDeck: 3 * deckCount,
    inDeckRemaining: freezeInDeck,
    revealedCount: Math.max(0, 3 * deckCount - freezeInDeck),
    drawChancePercent: drawPileCount > 0 ? (freezeInDeck / drawPileCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  const flip3InDeck = remainingDeckCounts['ACT_FLIP_THREE'] || 0;
  stats.push({
    key: 'ACT_FLIP_THREE',
    label: 'Flip 3',
    category: 'ACTION',
    totalInDeck: 3 * deckCount,
    inDeckRemaining: flip3InDeck,
    revealedCount: Math.max(0, 3 * deckCount - flip3InDeck),
    drawChancePercent: drawPileCount > 0 ? (flip3InDeck / drawPileCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  const modsInDeck =
    (remainingDeckCounts['MOD_PLUS_2'] || 0) +
    (remainingDeckCounts['MOD_PLUS_4'] || 0) +
    (remainingDeckCounts['MOD_PLUS_6'] || 0) +
    (remainingDeckCounts['MOD_PLUS_8'] || 0) +
    (remainingDeckCounts['MOD_PLUS_10'] || 0) +
    (remainingDeckCounts['MOD_X2'] || 0);

  stats.push({
    key: 'MOD_ALL',
    label: 'Modifiers (+/x2)',
    category: 'MODIFIER',
    totalInDeck: 6 * deckCount,
    inDeckRemaining: modsInDeck,
    revealedCount: Math.max(0, 6 * deckCount - modsInDeck),
    drawChancePercent: drawPileCount > 0 ? (modsInDeck / drawPileCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  return {
    deckRemainingCount: drawPileCount,
    duplicateCardCountInDeck: duplicateCount,
    bustProbabilityPercent: rawBustPercent,
    effectiveBustProbabilityPercent: effectiveBustPercent,
    stats,
  };
}

/**
 * Internal Engine State (contains server-private ordered `drawPile` and `discardPile`)
 */
export interface InternalResumeContext {
  stage: 'DEALING' | 'IN_PROGRESS';
  returnPlayerIndex: number;
  initialDealQueue: string[];
}

export interface InternalFlipThreeQueue {
  targetPlayerId: string;
  cardsLeft: number;
  queuedActions: { card: Card; drawerId: string }[];
  remainingQueuedActions: { card: Card; drawerId: string }[];
  returnContext: InternalResumeContext;
}

export interface InternalEngineState {
  roomId: string;
  mode: 'OFFLINE' | 'ONLINE_PRIVATE' | 'ONLINE_MATCHMAKING';
  status: PublicRoomState['status'];
  roundNumber: number;
  config: {
    targetPoints: number;
    maxPlayers: number;
  };
  hostPlayerId: string;
  dealerIndex: number;
  activePlayerIndex: number;
  players: PlayerState[];
  drawPile: Card[];
  discardPile: Card[];
  lastReshuffleRound?: number;
  activeCard: Card | null;
  initialDealQueue: string[];
  pendingInterrupt: (PendingActionInterrupt & {
    remainingQueuedActions?: { card: Card; drawerId: string }[];
    resumeFlipThree?: boolean;
  }) | null;
  resumeContext: InternalResumeContext | null;
  flipThreeQueue: InternalFlipThreeQueue | null;
  actionFeed: ActionFeedEntry[];
  roundHistory: RoundHistoryEntry[];
  winnerId: string | null;
  turnDeadlineAt: number | null;
}

/**
 * Authoritative, deterministic Flip 7 Game Engine.
 * Shared between offline sessions and the online GameRoom.
 */
export class Flip7GameEngine {
  private state: InternalEngineState;
  private randomIndexFn: (maxExclusive: number) => number;
  private pendingDrawId: string | null = null;
  private deckCount: number;

  constructor(
    options: {
      roomId: string;
      mode: 'OFFLINE' | 'ONLINE_PRIVATE' | 'ONLINE_MATCHMAKING';
      targetPoints: number;
      maxPlayers: number;
      hostPlayerId: string;
      initialPlayers?: {
        id: string;
        displayName: string;
        color?: string;
        avatarSeed?: string;
        isGuest?: boolean;
      }[];
    },
    randomIndexFn: (maxExclusive: number) => number = (max) => Math.floor(Math.random() * max)
  ) {
    if (!Number.isInteger(options.maxPlayers) || options.maxPlayers < MIN_PLAYERS ||
      options.maxPlayers > maxPlayersForMode(options.mode) ||
      (options.initialPlayers?.length ?? 0) > options.maxPlayers) {
      throw new RangeError('Invalid player capacity for this room mode.');
    }
    this.randomIndexFn = randomIndexFn;
    const players: PlayerState[] = (options.initialPlayers || []).map((p, idx) => ({
      id: p.id,
      displayName: p.displayName || `Player ${idx + 1}`,
      color: p.color || PRESET_PLAYER_COLORS[idx % PRESET_PLAYER_COLORS.length],
      avatarSeed: p.avatarSeed || p.id,
      isGuest: p.isGuest ?? true,
      isConnected: true,
      totalScore: 0,
      roundScore: 0,
      status: 'ACTIVE',
      numberCards: [],
      modifierCards: [],
      roundCards: [],
      hasSecondChance: false,
      hasFlipSevenBonus: false,
    }));

    this.deckCount = deckCountForPlayers(players.length);
    const initialDeck = shuffleDeck(createOfficialDeck(this.deckCount), this.randomIndexFn);

    this.state = {
      roomId: options.roomId,
      mode: options.mode,
      status: 'WAITING_FOR_PLAYERS',
      roundNumber: 1,
      config: {
        targetPoints: options.targetPoints,
        maxPlayers: options.maxPlayers,
      },
      hostPlayerId: options.hostPlayerId,
      dealerIndex: 0,
      activePlayerIndex: 0,
      players,
      drawPile: initialDeck,
      discardPile: [],
      activeCard: null,
      initialDealQueue: [],
      pendingInterrupt: null,
      resumeContext: null,
      flipThreeQueue: null,
      actionFeed: [
        {
          id: `evt_${Date.now()}_init`,
          timestamp: Date.now(),
          type: 'SYSTEM',
          message: `Table initialized (${options.targetPoints} pts target).`,
        },
      ],
      roundHistory: [],
      winnerId: null,
      turnDeadlineAt: null,
    };
  }

  private refreshTurnDeadline(): void {
    const s = this.state;
    if (s.mode === 'OFFLINE') {
      s.turnDeadlineAt = null;
      return;
    }
    if (
      (s.status === 'IN_PROGRESS' && !s.flipThreeQueue) ||
      s.status === 'AWAITING_ACTION_TARGET'
    ) {
      s.turnDeadlineAt = Date.now() + 30_000;
    } else {
      s.turnDeadlineAt = null;
    }
  }

  public getInternalState(): InternalEngineState {
    return this.state;
  }

  /**
   * Produces the sanitized PublicRoomState safe for broadcasting to all clients.
   * NEVER includes `drawPile` or `discardPile` arrays.
   */
  public getPublicState(): PublicRoomState {
    const s = this.state;
    const currentTurnPlayerId =
      s.status === 'AWAITING_ACTION_TARGET' && s.pendingInterrupt
        ? s.pendingInterrupt.sourcePlayerId
        : s.players[s.activePlayerIndex]?.id || null;

    return {
      roomId: s.roomId,
      mode: s.mode,
      status: s.status,
      roundNumber: s.roundNumber,
      config: { ...s.config },
      hostPlayerId: s.hostPlayerId,
      dealerIndex: s.dealerIndex,
      currentTurnPlayerId,
      pendingInterrupt: s.pendingInterrupt
        ? {
            sourcePlayerId: s.pendingInterrupt.sourcePlayerId,
            actionCard: s.pendingInterrupt.actionCard,
            actionType: s.pendingInterrupt.actionType,
            eligibleTargetIds: [...s.pendingInterrupt.eligibleTargetIds],
            flipThreeRemainingDraws: s.pendingInterrupt.flipThreeRemainingDraws,
          }
        : null,
      flipThreeActive: s.flipThreeQueue
        ? {
            targetPlayerId: s.flipThreeQueue.targetPlayerId,
            remainingDraws: s.flipThreeQueue.cardsLeft,
          }
        : null,
      activeCard: s.activeCard,
      players: s.players.map((p) => ({
        ...p,
        numberCards: [...p.numberCards],
        modifierCards: [...p.modifierCards],
        roundCards: [...p.roundCards],
      })),
      drawPileCount: s.drawPile.length,
      discardPileCount: s.discardPile.length,
      lastReshuffleRound: s.lastReshuffleRound,
      remainingDeckCounts: computeRemainingDeckCounts(s.drawPile),
      actionFeed: [...s.actionFeed],
      roundHistory: [...s.roundHistory],
      winnerId: s.winnerId,
      turnDeadlineAt: s.turnDeadlineAt,
    };
  }

  public addPlayer(player: {
    id: string;
    displayName: string;
    isGuest: boolean;
    color?: string;
    avatarSeed?: string;
  }): boolean {
    const existing = this.state.players.find((p) => p.id === player.id);
    if (existing) {
      existing.isConnected = true;
      if (player.displayName) {
        existing.displayName = player.displayName;
      }
      return true;
    }

    if (this.state.status !== 'WAITING_FOR_PLAYERS') {
      return false;
    }
    if (this.state.players.length >= this.state.config.maxPlayers) {
      return false;
    }

    const idx = this.state.players.length;
    this.state.players.push({
      id: player.id,
      displayName: player.displayName || `Player ${idx + 1}`,
      color: player.color || PRESET_PLAYER_COLORS[idx % PRESET_PLAYER_COLORS.length],
      avatarSeed: player.avatarSeed || player.id,
      isGuest: player.isGuest,
      isConnected: true,
      totalScore: 0,
      roundScore: 0,
      status: 'ACTIVE',
      numberCards: [],
      modifierCards: [],
      roundCards: [],
      hasSecondChance: false,
      hasFlipSevenBonus: false,
    });
    this.resizeLobbyDeck();

    this.appendFeed({
      type: 'SYSTEM',
      message: `${player.displayName} joined the table.`,
      actorId: player.id,
    });
    return true;
  }

  public removePlayer(playerId: string): void {
    if (this.state.status === 'WAITING_FOR_PLAYERS') {
      const leaving = this.state.players.find((p) => p.id === playerId);
      this.state.players = this.state.players.filter((p) => p.id !== playerId);
      this.resizeLobbyDeck();
      if (leaving) {
        this.appendFeed({
          type: 'SYSTEM',
          message: `${leaving.displayName} left the lobby.`,
          actorId: playerId,
        });
      }
      if (this.state.hostPlayerId === playerId && this.state.players.length > 0) {
        this.state.hostPlayerId = this.state.players[0].id;
      }
    } else {
      const p = this.state.players.find((pl) => pl.id === playerId);
      if (p) {
        p.isConnected = false;
      }
    }
  }

  public setPlayerConnected(playerId: string, connected: boolean): void {
    const p = this.state.players.find((pl) => pl.id === playerId);
    if (p) {
      p.isConnected = connected;
    }
  }

  private appendFeed(entry: Omit<ActionFeedEntry, 'id' | 'timestamp'>): void {
    let draw: ActionFeedEntry['draw'];
    if (entry.card && entry.card.id === this.pendingDrawId) {
      const player = this.state.players.find((p) => p.id === (entry.targetId || entry.actorId));
      if (player) {
        draw = {
          player: { ...player, roundCards: [...player.roundCards], numberCards: [...player.numberCards], modifierCards: [...player.modifierCards] },
          initialDeal: this.state.status === 'DEALING' || this.state.resumeContext?.stage === 'DEALING',
          flipThreeRemaining: this.state.flipThreeQueue?.cardsLeft ?? null,
        };
      }
      this.pendingDrawId = null;
    }
    const item: ActionFeedEntry = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      ...entry,
      ...(draw ? { draw } : {}),
    };
    // Retain an entire opening deal even for a 255-seat offline table.
    this.state.actionFeed = [item, ...this.state.actionFeed].slice(0, Math.max(100, this.state.config.maxPlayers * 4));
  }

  private resizeLobbyDeck(): void {
    const count = deckCountForPlayers(this.state.players.length);
    if (count === this.deckCount) return;
    this.deckCount = count;
    this.state.drawPile = shuffleDeck(createOfficialDeck(count), this.randomIndexFn);
  }

  private reshuffleIfNeeded(): boolean {
    if (this.state.drawPile.length > 0 || this.state.discardPile.length === 0) return false;
    this.state.drawPile = shuffleDeck([...this.state.discardPile], this.randomIndexFn);
    this.state.discardPile = [];
    this.state.lastReshuffleRound = this.state.roundNumber;
    return true;
  }

  private drawNextCard(): Card | null {
    if (this.reshuffleIfNeeded()) {
      this.appendFeed({
        type: 'SYSTEM',
        message: `Draw pile exhausted mid-round. Reshuffled ${this.state.drawPile.length} cards from discard pile!`,
      });
    }
    // Cards still on a mat must never be recycled or replaced with a fresh deck.
    const card = this.state.drawPile.shift();
    if (!card) return null;
    this.pendingDrawId = card.id;
    return card;
  }

  private syncPlayerCardBuckets(player: PlayerState): void {
    player.numberCards = player.roundCards.filter((c) => c.category === 'NUMBER');
    player.modifierCards = player.roundCards.filter((c) => c.category === 'MODIFIER');
    player.roundScore = calculateRoundPoints(player.roundCards, {
      hasFlipSevenBonus: player.hasFlipSevenBonus,
      isBusted: player.status === 'BUSTED',
    }).totalPoints;
  }

  /**
   * Starts a round (Round 1 or subsequent rounds).
   * Moves all dealt player cards from previous round to `discardPile` and does NOT reshuffle `drawPile`
   * unless `drawPile` is empty.
   */
  public startRound(incrementRound = false): PublicRoomState {
    if (this.state.players.length < 2) {
      return this.getPublicState();
    }

    // Completed rounds already moved these cards to discard in finishRound.
    if (this.state.status !== 'ROUND_SUMMARY' && this.state.status !== 'GAME_OVER') {
      for (const p of this.state.players) {
        if (p.roundCards.length > 0) this.state.discardPile.push(...p.roundCards);
      }
    }

    if (incrementRound) {
      this.state.roundNumber += 1;
      this.state.dealerIndex = (this.state.dealerIndex + 1) % this.state.players.length;
    } else {
      this.state.roundNumber = 1;
      this.state.dealerIndex = this.randomIndexFn(this.state.players.length);
    }

    this.reshuffleIfNeeded();

    for (const p of this.state.players) {
      p.roundCards = [];
      p.numberCards = [];
      p.modifierCards = [];
      p.hasSecondChance = false;
      p.hasFlipSevenBonus = false;
      p.status = 'ACTIVE';
      p.roundScore = 0;
    }

    const count = this.state.players.length;
    const queue: string[] = [];
    for (let i = 0; i < count; i++) {
      const idx = (this.state.dealerIndex + 1 + i) % count;
      queue.push(this.state.players[idx].id);
    }

    this.state.initialDealQueue = queue;
    this.state.activePlayerIndex = (this.state.dealerIndex + 1) % count;
    this.state.activeCard = null;
    this.state.pendingInterrupt = null;
    this.state.resumeContext = null;
    this.state.flipThreeQueue = null;
    this.state.status = 'DEALING';

    const dealer = this.state.players[this.state.dealerIndex];
    this.appendFeed({
      type: 'DEAL',
      message: `Round ${this.state.roundNumber} started. Dealer: ${dealer.displayName}. Initial deal begun.`,
      actorId: dealer.id,
    });

    this.advanceInitialDealQueue();
    return this.getPublicState();
  }

  public canActivePlayerBank(): boolean {
    if (this.state.status !== 'IN_PROGRESS') return false;
    if (this.state.flipThreeQueue) return false;
    if (this.state.pendingInterrupt) return false;

    const player = this.state.players[this.state.activePlayerIndex];
    if (!player || player.status !== 'ACTIVE') return false;
    return true;
  }

  public canActivePlayerHit(): boolean {
    if (this.state.status !== 'IN_PROGRESS') {
      return false;
    }
    if (this.state.pendingInterrupt) return false;
    const player = this.state.players[this.state.activePlayerIndex];
    return Boolean(player && player.status === 'ACTIVE' &&
      (this.state.drawPile.length || this.state.discardPile.length));
  }

  /**
   * Bank (Stay) for the current turn player
   */
  public bank(actorPlayerId?: string): PublicRoomState {
    if (!this.canActivePlayerBank()) {
      return this.getPublicState();
    }

    const activePlayer = this.state.players[this.state.activePlayerIndex];
    if (actorPlayerId && activePlayer.id !== actorPlayerId) {
      return this.getPublicState();
    }

    const { totalPoints } = calculateRoundPoints(activePlayer.roundCards, {
      hasFlipSevenBonus: activePlayer.hasFlipSevenBonus,
    });

    activePlayer.status = 'BANKED';
    activePlayer.roundScore = totalPoints;
    activePlayer.totalScore += totalPoints;

    this.appendFeed({
      type: 'BANK',
      message: `${activePlayer.displayName} banked ${totalPoints} points!`,
      actorId: activePlayer.id,
    });

    if (this.isRoundFinished()) {
      this.finishRound('ALL_DONE');
      return this.getPublicState();
    }

    this.advanceToNextActivePlayer(this.state.activePlayerIndex);
    return this.getPublicState();
  }

  /**
   * Hit (Flip Card) for the current turn player
   */
  public hit(actorPlayerId?: string): PublicRoomState {
    if (!this.canActivePlayerHit()) {
      return this.getPublicState();
    }

    const activePlayer = this.state.players[this.state.activePlayerIndex];
    if (actorPlayerId && activePlayer.id !== actorPlayerId) {
      return this.getPublicState();
    }

    if (this.state.flipThreeQueue) {
      this.executeFlipThreeStep();
      return this.getPublicState();
    }

    if (this.state.status === 'DEALING') {
      this.executeInitialDealStep();
      return this.getPublicState();
    }

    this.executeVoluntaryHit();
    return this.getPublicState();
  }

  /** Server/session-owned forced draw. Its recipient is the queue, not a UI turn actor. */
  public advanceFlipThree(): PublicRoomState {
    if (this.state.status === 'IN_PROGRESS' && !this.state.pendingInterrupt && this.state.flipThreeQueue) {
      this.executeFlipThreeStep();
    }
    return this.getPublicState();
  }

  private executeInitialDealStep(): void {
    if (this.state.initialDealQueue.length === 0) {
      this.transitionToInProgressStage();
      return;
    }

    const targetPlayerId = this.state.initialDealQueue[0];
    const targetIdx = this.state.players.findIndex((p) => p.id === targetPlayerId);
    const targetPlayer = this.state.players[targetIdx];

    if (!targetPlayer || targetPlayer.status !== 'ACTIVE') {
      this.state.initialDealQueue.shift();
      return;
    }

    const drawnCard = this.drawNextCard();
    if (!drawnCard) {
      this.state.initialDealQueue.shift();
      return;
    }
    this.state.activeCard = drawnCard;

    if (drawnCard.category === 'ACTION') {
      this.handleActionCardDraw(targetPlayer, targetIdx, drawnCard, true);
      return;
    }

    if (drawnCard.category === 'NUMBER' && targetPlayer.numberCards.some(c => c.numberValue === drawnCard.numberValue)) {
      if (targetPlayer.hasSecondChance) {
        const shield = targetPlayer.roundCards.find(c => c.actionType === 'SECOND_CHANCE');
        targetPlayer.roundCards = targetPlayer.roundCards.filter(c => c.actionType !== 'SECOND_CHANCE');
        targetPlayer.hasSecondChance = false;
        this.state.discardPile.push(drawnCard);
        if (shield) this.state.discardPile.push(shield);
      } else {
        targetPlayer.roundCards.push(drawnCard);
        targetPlayer.status = 'BUSTED';
      }
      this.syncPlayerCardBuckets(targetPlayer);
      this.state.initialDealQueue.shift();
      this.appendFeed({
        type: targetPlayer.status === 'BUSTED' ? 'BUST' : 'ACTION_TRIGGER',
        message: targetPlayer.status === 'BUSTED'
          ? `${targetPlayer.displayName} busted on duplicate ${drawnCard.label} during the initial deal.`
          : `${targetPlayer.displayName}'s Second Chance saved them from duplicate ${drawnCard.label}.`,
        actorId: targetPlayer.id,
        card: drawnCard,
      });
      return;
    }

    targetPlayer.roundCards.push(drawnCard);
    this.syncPlayerCardBuckets(targetPlayer);
    this.state.initialDealQueue.shift();

    if (checkFlipSevenCondition(targetPlayer.roundCards)) {
      this.triggerFlipSevenJackpot(targetPlayer, targetIdx, drawnCard);
      return;
    }

    this.appendFeed({
      type: 'DEAL',
      message: `${targetPlayer.displayName} dealt initial card ${drawnCard.label}.`,
      actorId: targetPlayer.id,
      card: drawnCard,
    });

  }

  private advanceInitialDealQueue(): void {
    while (this.state.initialDealQueue.length > 0) {
      const nextId = this.state.initialDealQueue[0];
      const nextIdx = this.state.players.findIndex((p) => p.id === nextId);
      if (nextIdx !== -1 && this.state.players[nextIdx].status === 'ACTIVE') {
        this.state.activePlayerIndex = nextIdx;
        this.state.status = 'DEALING';
        this.executeInitialDealStep();
        if (this.state.status !== 'DEALING') return;
        continue;
      }
      this.state.initialDealQueue.shift();
    }
    this.transitionToInProgressStage();
  }

  private transitionToInProgressStage(): void {
    if (this.isRoundFinished()) {
      this.finishRound('ALL_DONE');
      return;
    }

    const count = this.state.players.length;
    let firstTurnIdx = (this.state.dealerIndex + 1) % count;
    if (this.state.players[firstTurnIdx].status !== 'ACTIVE') {
      firstTurnIdx = this.getNextActivePlayerIndex(this.state.dealerIndex);
    }

    this.state.status = 'IN_PROGRESS';
    this.state.activePlayerIndex = firstTurnIdx !== -1 ? firstTurnIdx : 0;
    this.state.initialDealQueue = [];

    const firstPlayer = this.state.players[this.state.activePlayerIndex];
    this.appendFeed({
      type: 'SYSTEM',
      message: `Initial deal complete! Turn loop begins with ${firstPlayer?.displayName || 'Player'}.`,
      actorId: firstPlayer?.id,
    });
    this.refreshTurnDeadline();
  }

  private executeVoluntaryHit(): void {
    const activeIdx = this.state.activePlayerIndex;
    const player = this.state.players[activeIdx];
    if (!player || player.status !== 'ACTIVE') return;

    const drawnCard = this.drawNextCard();
    if (!drawnCard) return;
    this.state.activeCard = drawnCard;

    if (drawnCard.category === 'ACTION') {
      this.handleActionCardDraw(player, activeIdx, drawnCard, false);
      return;
    }

    if (drawnCard.category === 'NUMBER') {
      const num = drawnCard.numberValue as number;
      const hasDuplicate = player.numberCards.some((c) => c.numberValue === num);

      if (hasDuplicate) {
        if (player.hasSecondChance) {
          const scCard = player.roundCards.find((c) => c.actionType === 'SECOND_CHANCE');
          player.roundCards = player.roundCards.filter((c) => c.actionType !== 'SECOND_CHANCE');
          player.hasSecondChance = false;
          this.syncPlayerCardBuckets(player);

          this.state.discardPile.push(drawnCard);
          if (scCard) this.state.discardPile.push(scCard);

          this.appendFeed({
            type: 'ACTION_TRIGGER',
            message: `${player.displayName} drew duplicate ${num}, but Second Chance saved them! Duplicate discarded.`,
            actorId: player.id,
            card: drawnCard,
          });

          this.advanceToNextActivePlayer(activeIdx);
          return;
        } else {
          // BUST! Keep cards in front of player until round ends per official Flip 7 rules
          player.roundCards.push(drawnCard);
          player.status = 'BUSTED';
          this.syncPlayerCardBuckets(player);

          this.appendFeed({
            type: 'BUST',
            message: `${player.displayName} BUSTED on duplicate ${num}! Lost all round points.`,
            actorId: player.id,
            card: drawnCard,
          });

          if (this.isRoundFinished()) {
            this.finishRound('ALL_DONE');
            return;
          }

          this.advanceToNextActivePlayer(activeIdx);
          return;
        }
      } else {
        // Safe Number Card
        player.roundCards.push(drawnCard);
        this.syncPlayerCardBuckets(player);

        if (checkFlipSevenCondition(player.roundCards)) {
          this.triggerFlipSevenJackpot(player, activeIdx, drawnCard);
          return;
        }

        this.appendFeed({
          type: 'HIT',
          message: `${player.displayName} flipped ${drawnCard.label} (Round potential: ${player.roundScore} pts).`,
          actorId: player.id,
          card: drawnCard,
        });

        this.advanceToNextActivePlayer(activeIdx);
        return;
      }
    }

    if (drawnCard.category === 'MODIFIER') {
      player.roundCards.push(drawnCard);
      this.syncPlayerCardBuckets(player);

      this.appendFeed({
        type: 'HIT',
        message: `${player.displayName} flipped modifier ${drawnCard.label}! Round potential: ${player.roundScore} pts.`,
        actorId: player.id,
        card: drawnCard,
      });

      this.advanceToNextActivePlayer(activeIdx);
    }
  }

  private triggerFlipSevenJackpot(player: PlayerState, playerIdx: number, winningCard: Card): void {
    player.hasFlipSevenBonus = true;
    player.status = 'FLIP_7_WINNER';
    this.syncPlayerCardBuckets(player);
    player.totalScore += player.roundScore;

    // All other active players immediately bank their current hands
    this.state.players.forEach((p, idx) => {
      if (idx !== playerIdx && p.status === 'ACTIVE') {
        const pts = calculateRoundPoints(p.roundCards).totalPoints;
        p.status = 'BANKED';
        p.roundScore = pts;
        p.totalScore += pts;
      }
    });

    this.state.pendingInterrupt = null;
    this.state.flipThreeQueue = null;

    this.appendFeed({
      type: 'ROUND_END',
      message: `JACKPOT! ${player.displayName} achieved FLIP 7 with 7 unique numbers! +15 Bonus points awarded!`,
      actorId: player.id,
      card: winningCard,
    });

    this.finishRound('FLIP_7_ACHIEVED');
  }

  private handleActionCardDraw(
    player: PlayerState,
    playerIdx: number,
    drawnCard: Card,
    isInitialDeal: boolean
  ): void {
    const resumeContext: InternalResumeContext = {
      stage: isInitialDeal ? 'DEALING' : 'IN_PROGRESS',
      returnPlayerIndex: playerIdx,
      initialDealQueue: isInitialDeal ? this.state.initialDealQueue.slice(1) : [],
    };

    if (drawnCard.actionType === 'SECOND_CHANCE') {
      if (!player.hasSecondChance) {
        player.hasSecondChance = true;
        player.roundCards.push(drawnCard);
        this.syncPlayerCardBuckets(player);

        this.appendFeed({
          type: 'ACTION_TRIGGER',
          message: `${player.displayName} gained a Second Chance shield!`,
          actorId: player.id,
          card: drawnCard,
        });

        if (isInitialDeal) {
          this.state.initialDealQueue = resumeContext.initialDealQueue;
        } else {
          this.advanceToNextActivePlayer(playerIdx);
        }
        return;
      } else {
        // Player already has Second Chance: pass to another active player without one, or discard
        const eligibleOthers = this.state.players.filter(
          (p) => p.status === 'ACTIVE' && !p.hasSecondChance && p.id !== player.id
        );

        if (eligibleOthers.length === 0) {
          this.state.discardPile.push(drawnCard);
          this.appendFeed({
            type: 'ACTION_TRIGGER',
            message: `${player.displayName} drew an extra Second Chance, but all active players already have one. Discarded.`,
            actorId: player.id,
            card: drawnCard,
          });

          if (isInitialDeal) {
            this.state.initialDealQueue = resumeContext.initialDealQueue;
          } else {
            this.advanceToNextActivePlayer(playerIdx);
          }
          return;
        }

        this.state.status = 'AWAITING_ACTION_TARGET';
        this.state.resumeContext = resumeContext;
        this.state.pendingInterrupt = {
          sourcePlayerId: player.id,
          actionCard: drawnCard,
          actionType: 'SECOND_CHANCE',
          eligibleTargetIds: eligibleOthers.map((p) => p.id),
        };

        this.appendFeed({
          type: 'ACTION_TRIGGER',
          message: `${player.displayName} drew an extra Second Chance! Select an active player to receive it.`,
          actorId: player.id,
          card: drawnCard,
        });
        this.refreshTurnDeadline();
        return;
      }
    }

    const activePlayers = this.state.players.filter((p) => p.status === 'ACTIVE');
    const actionType: ActionType = drawnCard.actionType === 'FREEZE' ? 'FREEZE' : 'FLIP_THREE';

    this.state.status = 'AWAITING_ACTION_TARGET';
    this.state.resumeContext = resumeContext;
    this.state.pendingInterrupt = {
      sourcePlayerId: player.id,
      actionCard: drawnCard,
      actionType,
      eligibleTargetIds: activePlayers.map((p) => p.id),
    };

    this.appendFeed({
      type: 'ACTION_TRIGGER',
      message:
        actionType === 'FREEZE'
          ? `${player.displayName} drew FREEZE! Choose any active player to freeze.`
          : `${player.displayName} drew FLIP THREE! Choose an active player to flip 3 cards.`,
      actorId: player.id,
      card: drawnCard,
    });
    this.refreshTurnDeadline();
  }

  /**
   * Resolves target selection for FREEZE, FLIP_THREE, or duplicate SECOND_CHANCE
   */
  public selectActionTarget(targetPlayerId: string, actorPlayerId?: string): PublicRoomState {
    const interrupt = this.state.pendingInterrupt;
    if (this.state.status !== 'AWAITING_ACTION_TARGET' || !interrupt) {
      return this.getPublicState();
    }

    if (actorPlayerId && interrupt.sourcePlayerId !== actorPlayerId) {
      return this.getPublicState();
    }

    if (!interrupt.eligibleTargetIds.includes(targetPlayerId)) {
      return this.getPublicState();
    }

    const sourcePlayer = this.state.players.find((p) => p.id === interrupt.sourcePlayerId);
    const targetPlayer = this.state.players.find((p) => p.id === targetPlayerId);
    if (!targetPlayer) return this.getPublicState();

    const resumeContext = this.state.resumeContext;
    const remainingQueued = interrupt.remainingQueuedActions || [];

    if (interrupt.actionType === 'SECOND_CHANCE') {
      targetPlayer.hasSecondChance = true;
      targetPlayer.roundCards.push(interrupt.actionCard);
      this.syncPlayerCardBuckets(targetPlayer);

      this.state.pendingInterrupt = null;
      this.state.resumeContext = null;

      this.appendFeed({
        type: 'ACTION_TRIGGER',
        message: `${sourcePlayer?.displayName || 'Player'} passed Second Chance shield to ${targetPlayer.displayName}!`,
        actorId: sourcePlayer?.id,
        targetId: targetPlayer.id,
        card: interrupt.actionCard,
      });

      if (interrupt.resumeFlipThree && this.state.flipThreeQueue) {
        this.state.status = 'IN_PROGRESS';
        if (this.state.flipThreeQueue.cardsLeft <= 0) this.completeFlipThreeSequence();
        this.refreshTurnDeadline();
        return this.getPublicState();
      }
      this.resumeFromContext(resumeContext, remainingQueued);
      return this.getPublicState();
    }

    if (interrupt.actionType === 'FREEZE') {
      targetPlayer.roundCards.push(interrupt.actionCard);
      const points = calculateRoundPoints(targetPlayer.roundCards).totalPoints;
      targetPlayer.status = 'FROZEN';
      targetPlayer.roundScore = points;
      targetPlayer.totalScore += points;

      this.state.pendingInterrupt = null;
      this.state.resumeContext = null;

      this.appendFeed({
        type: 'ACTION_TRIGGER',
        message: `${targetPlayer.displayName} was FROZEN by ${sourcePlayer?.displayName || 'Player'}! Banked ${points} pts and is out of the round.`,
        actorId: sourcePlayer?.id,
        targetId: targetPlayer.id,
        card: interrupt.actionCard,
      });

      if (this.isRoundFinished()) {
        this.state.discardPile.push(...remainingQueued.map(action => action.card));
        this.finishRound('ALL_DONE');
        return this.getPublicState();
      }

      this.resumeFromContext(resumeContext, remainingQueued);
      return this.getPublicState();
    }

    if (interrupt.actionType === 'FLIP_THREE') {
      const targetIdx = this.state.players.findIndex((p) => p.id === targetPlayerId);
      targetPlayer.roundCards.push(interrupt.actionCard);
      this.syncPlayerCardBuckets(targetPlayer);

      const fallbackContext: InternalResumeContext = resumeContext || {
        stage: 'IN_PROGRESS',
        returnPlayerIndex: this.state.activePlayerIndex,
        initialDealQueue: this.state.initialDealQueue,
      };

      this.state.pendingInterrupt = null;
      this.state.resumeContext = null;
      this.state.status = 'IN_PROGRESS';
      if (targetIdx !== -1) {
        this.state.activePlayerIndex = targetIdx;
      }

      this.state.flipThreeQueue = {
        targetPlayerId,
        cardsLeft: 3,
        queuedActions: [],
        remainingQueuedActions: [...remainingQueued],
        returnContext: fallbackContext,
      };

      this.appendFeed({
        type: 'ACTION_TRIGGER',
        message: `${targetPlayer.displayName} is forced to FLIP THREE CARDS by ${sourcePlayer?.displayName || 'Player'}!`,
        actorId: sourcePlayer?.id,
        targetId: targetPlayer.id,
        card: interrupt.actionCard,
      });

      this.refreshTurnDeadline();
      return this.getPublicState();
    }

    return this.getPublicState();
  }

  private executeFlipThreeStep(): void {
    const f3 = this.state.flipThreeQueue;
    if (!f3) return;

    const targetIdx = this.state.players.findIndex((p) => p.id === f3.targetPlayerId);
    const player = this.state.players[targetIdx];
    if (!player || player.status !== 'ACTIVE') {
      this.completeFlipThreeSequence();
      return;
    }

    this.state.activePlayerIndex = targetIdx;

    const drawnCard = this.drawNextCard();
    if (!drawnCard) {
      this.completeFlipThreeSequence();
      return;
    }
    this.state.activeCard = drawnCard;
    f3.cardsLeft -= 1;
    const stepNumber = 3 - f3.cardsLeft;

    // 1. Nested FREEZE or FLIP_THREE during Flip Three: queue for resolution after 3 cards finish
    if (
      drawnCard.category === 'ACTION' &&
      (drawnCard.actionType === 'FREEZE' || drawnCard.actionType === 'FLIP_THREE')
    ) {
      f3.queuedActions.push({ card: drawnCard, drawerId: player.id });
      this.appendFeed({
        type: 'ACTION_TRIGGER',
        message: `${player.displayName} drew ${drawnCard.label} during Flip Three (${stepNumber}/3)! Queued until Flip Three finishes.`,
        actorId: player.id,
        card: drawnCard,
      });

      if (f3.cardsLeft <= 0) {
        this.completeFlipThreeSequence();
      }
      return;
    }

    // 2. SECOND_CHANCE drawn during Flip Three
    if (drawnCard.category === 'ACTION' && drawnCard.actionType === 'SECOND_CHANCE') {
      if (!player.hasSecondChance) {
        player.hasSecondChance = true;
        player.roundCards.push(drawnCard);
        this.syncPlayerCardBuckets(player);
        this.appendFeed({
          type: 'ACTION_TRIGGER',
          message: `${player.displayName} drew Second Chance during Flip Three (${stepNumber}/3)! Shield is now active.`,
          actorId: player.id,
          card: drawnCard,
        });
      } else {
        const eligibleOthers = this.state.players.filter(
          (p) => p.status === 'ACTIVE' && !p.hasSecondChance && p.id !== player.id
        );
        if (eligibleOthers.length > 0) {
          this.state.status = 'AWAITING_ACTION_TARGET';
          this.state.pendingInterrupt = {
            sourcePlayerId: player.id,
            actionCard: drawnCard,
            actionType: 'SECOND_CHANCE',
            eligibleTargetIds: eligibleOthers.map(p => p.id),
            resumeFlipThree: true,
          };
          this.appendFeed({
            type: 'ACTION_TRIGGER',
            message: `${player.displayName} drew extra Second Chance during Flip Three (${stepNumber}/3)! Choose an active player to receive it.`,
            actorId: player.id,
            card: drawnCard,
          });
          this.refreshTurnDeadline();
          return;
        } else {
          this.state.discardPile.push(drawnCard);
          this.appendFeed({
            type: 'ACTION_TRIGGER',
            message: `${player.displayName} drew extra Second Chance during Flip Three (${stepNumber}/3)! Discarded.`,
            actorId: player.id,
            card: drawnCard,
          });
        }
      }

      if (f3.cardsLeft <= 0) {
        this.completeFlipThreeSequence();
      }
      return;
    }

    // 3. MODIFIER drawn during Flip Three
    if (drawnCard.category === 'MODIFIER') {
      player.roundCards.push(drawnCard);
      this.syncPlayerCardBuckets(player);

      this.appendFeed({
        type: 'HIT',
        message: `${player.displayName} drew modifier ${drawnCard.label} on Flip Three (${stepNumber}/3)! Potential: ${player.roundScore} pts.`,
        actorId: player.id,
        card: drawnCard,
      });

      if (f3.cardsLeft <= 0) {
        this.completeFlipThreeSequence();
      }
      return;
    }

    // 4. NUMBER drawn during Flip Three
    if (drawnCard.category === 'NUMBER') {
      const num = drawnCard.numberValue as number;
      const hasDuplicate = player.numberCards.some((c) => c.numberValue === num);

      if (hasDuplicate) {
        if (player.hasSecondChance) {
          const scCard = player.roundCards.find((c) => c.actionType === 'SECOND_CHANCE');
          player.roundCards = player.roundCards.filter((c) => c.actionType !== 'SECOND_CHANCE');
          player.hasSecondChance = false;
          this.syncPlayerCardBuckets(player);

          this.state.discardPile.push(drawnCard);
          if (scCard) this.state.discardPile.push(scCard);

          this.appendFeed({
            type: 'ACTION_TRIGGER',
            message: `${player.displayName} drew duplicate ${num} on Flip Three (${stepNumber}/3), but Second Chance saved them!`,
            actorId: player.id,
            card: drawnCard,
          });

          if (f3.cardsLeft <= 0) {
            this.completeFlipThreeSequence();
          }
          return;
        } else {
          // Only actions drawn in this sequence are cancelled by this player's bust.
          for (const qa of f3.queuedActions) {
            player.roundCards.push(qa.card);
          }
          const returnCtx = f3.returnContext;
          this.state.flipThreeQueue = null;

          player.roundCards.push(drawnCard);
          player.status = 'BUSTED';
          this.syncPlayerCardBuckets(player);

          this.appendFeed({
            type: 'BUST',
            message: `${player.displayName} BUSTED on Flip Three (${stepNumber}/3) with duplicate ${num}! Flip Three stopped immediately.`,
            actorId: player.id,
            card: drawnCard,
          });

          if (this.isRoundFinished()) {
            this.state.discardPile.push(...f3.remainingQueuedActions.map(action => action.card));
            this.finishRound('ALL_DONE');
            return;
          }

          this.resumeFromContext(returnCtx, f3.remainingQueuedActions);
          return;
        }
      } else {
        // Safe number card on Flip Three
        player.roundCards.push(drawnCard);
        this.syncPlayerCardBuckets(player);

        if (checkFlipSevenCondition(player.roundCards)) {
          for (const qa of f3.queuedActions) {
            this.state.discardPile.push(qa.card);
          }
          this.state.discardPile.push(...f3.remainingQueuedActions.map(action => action.card));
          this.triggerFlipSevenJackpot(player, targetIdx, drawnCard);
          return;
        }

        this.appendFeed({
          type: 'HIT',
          message: `${player.displayName} drew ${drawnCard.label} on Flip Three (${stepNumber}/3). Potential: ${player.roundScore} pts.`,
          actorId: player.id,
          card: drawnCard,
        });

        if (f3.cardsLeft <= 0) {
          this.completeFlipThreeSequence();
        }
      }
    }
  }

  private completeFlipThreeSequence(): void {
    const f3 = this.state.flipThreeQueue;
    if (!f3) return;

    const returnCtx = f3.returnContext;
    const queued = [...f3.remainingQueuedActions, ...f3.queuedActions];
    this.state.flipThreeQueue = null;

    this.resumeFromContext(returnCtx, queued);
  }

  private resumeFromContext(
    returnContext: InternalResumeContext | null,
    queuedActions: { card: Card; drawerId: string }[]
  ): void {
    if (this.isRoundFinished()) {
      this.state.discardPile.push(...queuedActions.map(action => action.card));
      this.finishRound('ALL_DONE');
      return;
    }

    if (queuedActions.length > 0) {
      const nextAction = queuedActions[0];
      const remainingQueued = queuedActions.slice(1);
      const drawer = this.state.players.find((p) => p.id === nextAction.drawerId);
      if (drawer?.status === 'BUSTED') {
        // A later nested sequence may have busted the original drawer.
        drawer.roundCards.splice(Math.max(0, drawer.roundCards.length - 1), 0, nextAction.card);
        this.resumeFromContext(returnContext, remainingQueued);
        return;
      }
      const activePlayers = this.state.players.filter((p) => p.status === 'ACTIVE');

      if (activePlayers.length > 0) {
        const actionType: ActionType =
          nextAction.card.actionType === 'FREEZE' ? 'FREEZE' : 'FLIP_THREE';

        this.state.status = 'AWAITING_ACTION_TARGET';
        this.state.activeCard = nextAction.card;
        this.state.resumeContext = returnContext;
        this.state.pendingInterrupt = {
          sourcePlayerId: nextAction.drawerId,
          actionCard: nextAction.card,
          actionType,
          eligibleTargetIds: activePlayers.map((p) => p.id),
          remainingQueuedActions: remainingQueued,
        };

        this.appendFeed({
          type: 'ACTION_TRIGGER',
          message: `Resolving queued ${nextAction.card.label} drawn by ${drawer?.displayName || 'Player'} during Flip Three!`,
          actorId: nextAction.drawerId,
          card: nextAction.card,
        });
        this.refreshTurnDeadline();
        return;
      }
    }

    if (returnContext?.stage === 'DEALING') {
      this.state.initialDealQueue = returnContext.initialDealQueue;
      this.advanceInitialDealQueue();
    } else {
      const returnIdx = returnContext?.returnPlayerIndex ?? this.state.activePlayerIndex;
      this.state.status = 'IN_PROGRESS';
      this.advanceToNextActivePlayer(returnIdx);
    }
  }

  private getNextActivePlayerIndex(currentIndex: number): number {
    const count = this.state.players.length;
    for (let i = 1; i <= count; i++) {
      const nextIdx = (currentIndex + i) % count;
      if (this.state.players[nextIdx].status === 'ACTIVE') {
        return nextIdx;
      }
    }
    return -1;
  }

  private advanceToNextActivePlayer(fromIndex: number): void {
    const nextIdx = this.getNextActivePlayerIndex(fromIndex);
    if (nextIdx !== -1) {
      this.state.activePlayerIndex = nextIdx;
    }
    this.refreshTurnDeadline();
  }

  private isRoundFinished(): boolean {
    return this.state.players.every((p) => p.status !== 'ACTIVE');
  }

  private finishRound(reason: 'ALL_DONE' | 'FLIP_7_ACHIEVED'): void {
    const roundWinners = [...this.state.players].sort((a, b) => b.roundScore - a.roundScore);
    const highestRoundScorer = roundWinners[0];
    const flip7Winner = this.state.players.find((p) => p.hasFlipSevenBonus);

    const historyEntry: RoundHistoryEntry = {
      roundNumber: this.state.roundNumber,
      endedAt: Date.now(),
      reason,
      flipSevenTriggeredBy: flip7Winner?.displayName,
      winnerName: highestRoundScorer?.displayName,
      playerResults: this.state.players.map((p) => ({
        playerId: p.id,
        displayName: p.displayName,
        roundPoints: p.roundScore,
        totalScoreAfterRound: p.totalScore,
        status: p.status === 'ACTIVE' ? 'BANKED' : p.status,
        cardsHeld: [...p.roundCards],
      })),
    };

    // Move all cards currently in front of players to discardPile
    for (const p of this.state.players) {
      this.state.discardPile.push(...p.roundCards);
    }

    this.state.roundHistory = [historyEntry, ...this.state.roundHistory];

    // Check if any player reached targetPoints
    const playersOverTarget = this.state.players.filter(
      (p) => p.totalScore >= this.state.config.targetPoints
    );

    if (playersOverTarget.length > 0) {
      const sorted = [...playersOverTarget].sort((a, b) => b.totalScore - a.totalScore);
      const champion = sorted[0];
      this.state.winnerId = champion.id;
      this.state.status = 'GAME_OVER';

      this.appendFeed({
        type: 'ROUND_END',
        message: `MATCH OVER! ${champion.displayName} won the match with ${champion.totalScore} points!`,
        actorId: champion.id,
      });
    } else {
      this.state.status = 'ROUND_SUMMARY';
      this.appendFeed({
        type: 'ROUND_END',
        message: `Round ${this.state.roundNumber} concluded. Top round score: ${highestRoundScorer?.displayName} (+${highestRoundScorer?.roundScore || 0} pts).`,
        actorId: highestRoundScorer?.id,
      });
    }
    this.state.turnDeadlineAt = null;
  }

  /**
   * Default timeout action in Online mode (30s timer):
   * - If waiting on a normal turn in IN_PROGRESS, defaults to BANK (Stay).
   * - If waiting on AWAITING_ACTION_TARGET, picks the first eligible target.
   */
  public handleTurnTimeout(): PublicRoomState {
    if (this.state.status === 'IN_PROGRESS' && !this.state.flipThreeQueue) {
      if (this.canActivePlayerBank()) {
        return this.bank();
      }
    } else if (
      this.state.status === 'AWAITING_ACTION_TARGET' &&
      this.state.pendingInterrupt &&
      this.state.pendingInterrupt.eligibleTargetIds.length > 0
    ) {
      return this.selectActionTarget(this.state.pendingInterrupt.eligibleTargetIds[0]);
    }
    return this.getPublicState();
  }

  public restartMatch(): PublicRoomState {
    this.deckCount = deckCountForPlayers(this.state.players.length);
    const initialDeck = shuffleDeck(createOfficialDeck(this.deckCount), this.randomIndexFn);
    this.state.drawPile = initialDeck;
    this.state.discardPile = [];
    this.state.lastReshuffleRound = undefined;
    this.state.roundNumber = 1;
    this.state.dealerIndex = 0;
    this.state.activePlayerIndex = 0;
    this.state.winnerId = null;
    this.state.roundHistory = [];
    this.state.activeCard = null;
    this.state.pendingInterrupt = null;
    this.state.flipThreeQueue = null;
    this.state.turnDeadlineAt = null;

    for (const p of this.state.players) {
      p.totalScore = 0;
      p.roundScore = 0;
      p.roundCards = [];
      p.numberCards = [];
      p.modifierCards = [];
      p.hasSecondChance = false;
      p.hasFlipSevenBonus = false;
      p.status = 'ACTIVE';
    }

    return this.startRound(false);
  }
}
