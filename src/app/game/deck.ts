export type CardType = 'number' | 'action' | 'modifier';

export type ActionKind = 'second-chance' | 'freeze' | 'flip-three';
export type ModifierKind = 'bonus' | 'multiplier';

export interface Card {
  id: string;
  type: CardType;
  // For number cards: 0 to 12
  numberValue?: number;
  // For action cards
  actionKind?: ActionKind;
  // For modifier cards
  modifierKind?: ModifierKind;
  modifierValue?: number; // e.g. 2, 4, 6, 8, 10 for bonus, 2 for multiplier
  label: string;
  subLabel?: string;
  colorTheme: 'blue' | 'purple' | 'amber' | 'emerald' | 'rose' | 'cyan' | 'gold';
}

export interface Player {
  id: string;
  name: string;
  color: string;
  avatarSeed: string;
  totalScore: number;
  // Current round state
  roundCards: Card[];
  hasSecondChance: boolean;
  status: 'active' | 'banked' | 'busted' | 'frozen';
  roundScore: number; // calculated potential or final round score
  hasFlipSevenBonus?: boolean;
}

export interface CardCountStat {
  key: string;
  label: string;
  type: CardType;
  numberValue?: number;
  totalInDeck: number;
  inDeckRemaining: number;
  revealedCount: number;
  drawChancePercent: number;
  isBustHazardForActivePlayer: boolean;
}

// Triangular distribution for number cards (0 to 12) = 79 cards total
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

export const COLOR_THEMES_BY_NUMBER: Record<number, Card['colorTheme']> = {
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

/**
 * Creates the official 94-card Flip 7 deck (Edition 3.1):
 * - 79 Number Cards (0 to 12)
 * - 9 Action Cards (Second Chance x3, Freeze x3, Flip Three x3)
 * - 6 Modifier Cards (+2, +4, +6, +8, +10, x2)
 */
export function createOfficialDeck(): Card[] {
  const cards: Card[] = [];
  let seq = 1;

  // 1. Number Cards (0 to 12) -> 79 cards total
  for (let num = 0; num <= 12; num++) {
    const count = NUMBER_CARD_COUNTS[num];
    for (let i = 0; i < count; i++) {
      cards.push({
        id: `num-${num}-${i + 1}-${seq++}`,
        type: 'number',
        numberValue: num,
        label: num.toString(),
        subLabel: num === 7 ? '★ FLIP 7 KEY CARD ★' : `Number ${num}`,
        colorTheme: COLOR_THEMES_BY_NUMBER[num],
      });
    }
  }

  // 2. Action Cards -> 9 cards total
  // Second Chance (x3)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: `action-second-chance-${i + 1}-${seq++}`,
      type: 'action',
      actionKind: 'second-chance',
      label: 'Second Chance',
      subLabel: 'Shields from next duplicate bust',
      colorTheme: 'cyan',
    });
  }

  // Freeze (x3)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: `action-freeze-${i + 1}-${seq++}`,
      type: 'action',
      actionKind: 'freeze',
      label: 'Freeze',
      subLabel: 'Forces any player to bank and stay',
      colorTheme: 'blue',
    });
  }

  // Flip Three (x3)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: `action-flip-three-${i + 1}-${seq++}`,
      type: 'action',
      actionKind: 'flip-three',
      label: 'Flip Three',
      subLabel: 'Forces player to flip 3 cards in a row',
      colorTheme: 'purple',
    });
  }

  // 3. Modifier Cards -> 6 cards total: +2, +4, +6, +8, +10 (1 each) and x2 (1)
  const bonuses = [2, 4, 6, 8, 10];
  for (const bonus of bonuses) {
    cards.push({
      id: `mod-bonus-${bonus}-${seq++}`,
      type: 'modifier',
      modifierKind: 'bonus',
      modifierValue: bonus,
      label: `+${bonus}`,
      subLabel: `Adds ${bonus} bonus points`,
      colorTheme: 'emerald',
    });
  }

  // Multiplier Card: x2 (1 card)
  cards.push({
    id: `mod-x2-${seq++}`,
    type: 'modifier',
    modifierKind: 'multiplier',
    modifierValue: 2,
    label: 'x2',
    subLabel: 'Doubles sum of number cards',
    colorTheme: 'gold',
  });

  return cards;
}

/**
 * Modern Fisher-Yates shuffle
 */
export function shuffleDeck<T>(array: T[], randomFn = Math.random): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Calculates current potential or banked points for a set of round cards.
 * Official Flip 7 Formula:
 * First multiply the sum of your Number cards x2 (if x2 held), then add additional Modifier cards (+2..+10).
 * If Flip 7 achieved (7 unique numbers), add +15 points bonus.
 * If busted, total is 0.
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

  // Find unique numbers (only unique number values score)
  const numberCards = cards.filter((c) => c.type === 'number' && typeof c.numberValue === 'number');
  const uniqueNumbers = Array.from(new Set(numberCards.map((c) => c.numberValue as number))).sort((a, b) => a - b);
  const numberPoints = uniqueNumbers.reduce((sum, n) => sum + n, 0);

  // Modifier Bonus points (+2, +4, +6, +8, +10)
  const bonusCards = cards.filter((c) => c.type === 'modifier' && c.modifierKind === 'bonus');
  const bonusPoints = bonusCards.reduce((sum, c) => sum + (c.modifierValue || 0), 0);

  // Multiplier (x2)
  const hasMultiplier = cards.some((c) => c.type === 'modifier' && c.modifierKind === 'multiplier');
  const multiplier = hasMultiplier ? 2 : 1;

  // Flip 7 bonus
  const flipSevenBonus = options.hasFlipSevenBonus ? 15 : 0;

  // Official Flip 7 Rule: (Number cards sum * multiplier) + Modifier cards + Flip 7 bonus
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

/**
 * Check if the cards contain 7 unique number cards (The Flip 7 win condition)
 */
export function checkFlipSevenCondition(cards: Card[]): boolean {
  const numberCards = cards.filter((c) => c.type === 'number' && typeof c.numberValue === 'number');
  const unique = new Set(numberCards.map((c) => c.numberValue));
  return unique.size >= 7;
}

/**
 * Computes exact bust risk and strategic matrix for the active player
 */
export function calculateOddsMatrix(
  deckRemaining: Card[],
  activePlayerCards: Card[],
  hasSecondChance: boolean
): {
  deckRemainingCount: number;
  duplicateCardCountInDeck: number;
  bustProbabilityPercent: number;
  effectiveBustProbabilityPercent: number; // 0 if shielded by Second Chance
  stats: CardCountStat[];
} {
  const deckRemainingCount = deckRemaining.length;

  const activeNumbers = new Set(
    activePlayerCards
      .filter((c) => c.type === 'number' && typeof c.numberValue === 'number')
      .map((c) => c.numberValue as number)
  );

  // Count cards in remaining deck that would cause a duplicate
  let duplicateCount = 0;
  for (const card of deckRemaining) {
    if (card.type === 'number' && typeof card.numberValue === 'number' && activeNumbers.has(card.numberValue)) {
      duplicateCount++;
    }
  }

  const rawBustPercent = deckRemainingCount > 0 ? (duplicateCount / deckRemainingCount) * 100 : 0;
  const effectiveBustPercent = hasSecondChance ? 0 : rawBustPercent;

  // Build matrix stats
  const stats: CardCountStat[] = [];

  // Numbers 0-12
  for (let num = 0; num <= 12; num++) {
    const total = NUMBER_CARD_COUNTS[num];
    const inDeck = deckRemaining.filter((c) => c.type === 'number' && c.numberValue === num).length;
    const isHazard = activeNumbers.has(num);
    stats.push({
      key: `num-${num}`,
      label: num.toString(),
      type: 'number',
      numberValue: num,
      totalInDeck: total,
      inDeckRemaining: inDeck,
      revealedCount: total - inDeck,
      drawChancePercent: deckRemainingCount > 0 ? (inDeck / deckRemainingCount) * 100 : 0,
      isBustHazardForActivePlayer: isHazard,
    });
  }

  // Second Chance
  const scInDeck = deckRemaining.filter((c) => c.actionKind === 'second-chance').length;
  stats.push({
    key: 'action-second-chance',
    label: '2nd Chance',
    type: 'action',
    totalInDeck: 3,
    inDeckRemaining: scInDeck,
    revealedCount: 3 - scInDeck,
    drawChancePercent: deckRemainingCount > 0 ? (scInDeck / deckRemainingCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  // Freeze
  const freezeInDeck = deckRemaining.filter((c) => c.actionKind === 'freeze').length;
  stats.push({
    key: 'action-freeze',
    label: 'Freeze',
    type: 'action',
    totalInDeck: 3,
    inDeckRemaining: freezeInDeck,
    revealedCount: 3 - freezeInDeck,
    drawChancePercent: deckRemainingCount > 0 ? (freezeInDeck / deckRemainingCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  // Flip Three
  const flip3InDeck = deckRemaining.filter((c) => c.actionKind === 'flip-three').length;
  stats.push({
    key: 'action-flip-three',
    label: 'Flip 3',
    type: 'action',
    totalInDeck: 3,
    inDeckRemaining: flip3InDeck,
    revealedCount: 3 - flip3InDeck,
    drawChancePercent: deckRemainingCount > 0 ? (flip3InDeck / deckRemainingCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  // Modifiers (+2, +4, +6, +8, +10, x2)
  const modsInDeck = deckRemaining.filter((c) => c.type === 'modifier').length;
  stats.push({
    key: 'modifiers-all',
    label: 'Modifiers (+/x2)',
    type: 'modifier',
    totalInDeck: 6,
    inDeckRemaining: modsInDeck,
    revealedCount: 6 - modsInDeck,
    drawChancePercent: deckRemainingCount > 0 ? (modsInDeck / deckRemainingCount) * 100 : 0,
    isBustHazardForActivePlayer: false,
  });

  return {
    deckRemainingCount,
    duplicateCardCountInDeck: duplicateCount,
    bustProbabilityPercent: rawBustPercent,
    effectiveBustProbabilityPercent: effectiveBustPercent,
    stats,
  };
}
