import type { ActionType, Card, PlayerState, PublicRoomState } from '../models/game.models.js';
import { calculateRoundPoints, createOfficialDeck, deckCountForPlayers } from './flip7-engine.js';
import type { Flip7GameEngine } from './flip7-engine.js';

export type BotDifficulty = 'low' | 'medium' | 'high';
export type BotMove = { type: 'HIT' } | { type: 'BANK' } | { type: 'SELECT_TARGET'; targetPlayerId: string };

interface Hand {
  numbers: number;
  size: number;
  numberPoints: number;
  bonusPoints: number;
  doubled: boolean;
  shield: boolean;
}

interface Seat {
  id: string;
  active: boolean;
  total: number;
  points: number;
  size: number;
  shield: boolean;
  hand?: Hand;
}

interface Bag {
  counts: number[];
  size: number;
}

interface Piles {
  draw: Bag;
  discard: Bag;
}

type Evaluation = (hand: Hand) => number;

const officialDeck = createOfficialDeck();
const cardTypes = [...new Map(officialDeck.map(card => [card.key, card])).values()];
const cardIndex = new Map(cardTypes.map((card, index) => [card.key, index]));
const secondChanceIndex = cardIndex.get('ACT_SECOND_CHANCE')!;
const freshDeck = countCards(officialDeck);

function emptyBag(): Bag {
  return { counts: cardTypes.map(() => 0), size: 0 };
}

function changeCount(bag: Bag, index: number, amount: number): void {
  bag.counts[index] += amount;
  bag.size += amount;
}

function countCards(cards: readonly Card[]): Bag {
  const bag = emptyBag();
  for (const { key } of cards) {
    const index = cardIndex.get(key);
    if (index !== undefined) changeCount(bag, index, 1);
  }
  return bag;
}

function readHand(player: PlayerState): Hand {
  const score = calculateRoundPoints(player.roundCards);
  return {
    numbers: score.uniqueNumbers.reduce((mask, value) => mask | (1 << value), 0),
    size: score.uniqueNumbers.length,
    numberPoints: score.numberPoints,
    bonusPoints: score.bonusPoints,
    doubled: score.multiplier === 2,
    shield: player.hasSecondChance,
  };
}

function observeSeats(state: PublicRoomState, actorId: string, inspectAllHands: boolean): Seat[] {
  return state.players.map(player => ({
    id: player.id,
    active: player.status === 'ACTIVE',
    total: player.totalScore,
    points: player.roundScore,
    size: player.numberCards.length,
    shield: player.hasSecondChance,
    hand: inspectAllHands || player.id === actorId ? readHand(player) : undefined,
  }));
}

function mediumPrior(player: PlayerState, seatCount: number): Piles {
  const decks = deckCountForPlayers(seatCount);
  const draw = { counts: freshDeck.counts.map(count => count * decks), size: freshDeck.size * decks };
  for (const { key } of player.roundCards) {
    const index = cardIndex.get(key);
    if (index !== undefined && draw.counts[index] > 0) changeCount(draw, index, -1);
  }
  return { draw, discard: emptyBag() };
}

function exactPiles(engine: Flip7GameEngine): Piles {
  const { drawPile, discardPile } = engine.getInternalState();
  return { draw: countCards(drawPile), discard: countCards(discardPile) };
}

function handPoints(hand: Hand): number {
  return hand.numberPoints * (hand.doubled ? 2 : 1) + hand.bonusPoints + (hand.size === 7 ? 15 : 0);
}

function containsNumber(hand: Hand, number: number): boolean {
  return (hand.numbers & (1 << number)) !== 0;
}

/**
 * Enumerate by card type and restore each branch's counts before trying the next.
 * Freeze and Flip Three can create later target choices, outside this short hand forecast.
 */
function expectedDraw(
  hand: Hand,
  piles: Piles,
  canPassShield: boolean,
  evaluate: (next: Hand, nextPiles: Piles) => number,
  currentValue: Evaluation,
): number {
  const nextPiles = piles.draw.size > 0 ? piles : { draw: piles.discard, discard: emptyBag() };
  const { draw, discard } = nextPiles;
  const total = draw.size;
  if (total === 0 || hand.size === 7) return currentValue(hand);

  let weightedValue = 0;
  for (const [index, card] of cardTypes.entries()) {
    const count = draw.counts[index];
    if (count === 0) continue;

    changeCount(draw, index, -1);
    let value: number;
    if (card.numberValue !== undefined) {
      const bit = 1 << card.numberValue;
      if (!containsNumber(hand, card.numberValue)) {
        value = evaluate({
          ...hand, numbers: hand.numbers | bit, size: hand.size + 1,
          numberPoints: hand.numberPoints + card.numberValue,
        }, nextPiles);
      } else if (hand.shield) {
        changeCount(discard, index, 1);
        changeCount(discard, secondChanceIndex, 1);
        value = evaluate({ ...hand, shield: false }, nextPiles);
        changeCount(discard, secondChanceIndex, -1);
        changeCount(discard, index, -1);
      } else {
        value = 0;
      }
    } else if (card.modifierType === 'x2') {
      value = evaluate({ ...hand, doubled: true }, nextPiles);
    } else if (card.modifierType) {
      value = evaluate({ ...hand, bonusPoints: hand.bonusPoints + Number(card.modifierType) }, nextPiles);
    } else if (card.actionType === 'SECOND_CHANCE') {
      const recycleShield = hand.shield && !canPassShield;
      if (recycleShield) changeCount(discard, index, 1);
      value = evaluate({ ...hand, shield: true }, nextPiles);
      if (recycleShield) changeCount(discard, index, -1);
    } else {
      value = evaluate(hand, nextPiles);
    }
    changeCount(draw, index, 1);
    weightedValue += count * value;
  }
  return weightedValue / total;
}

function optionalFlip(hand: Hand, piles: Piles, canPassShield: boolean, value: Evaluation, depth: number): number {
  return expectedDraw(hand, piles, canPassShield, (next, nextPiles) => {
    const bank = value(next);
    return depth > 1 && next.size < 7
      ? Math.max(bank, optionalFlip(next, nextPiles, canPassShield, value, depth - 1))
      : bank;
  }, value);
}

function forcedFlips(hand: Hand, piles: Piles, canPassShield: boolean, value: Evaluation, draws: number): number {
  if (draws === 0 || hand.size === 7) return value(hand);
  return expectedDraw(hand, piles, canPassShield,
    (next, nextPiles) => forcedFlips(next, nextPiles, canPassShield, value, draws - 1), value);
}

function projected(seat: Seat): number {
  // Banked and frozen players have already had their round points added to the total.
  return seat.total + (seat.active ? seat.points : 0);
}

function upside(seat: Seat): number {
  return 7 + seat.size + (seat.shield ? 6 : 0) + (seat.size >= 5 ? 8 : 0);
}

function canPassShield(seat: Seat, seats: Seat[]): boolean {
  return seats.some(other => other.id !== seat.id && other.active && !other.shield);
}

function hasWinningBank(actor: Seat, opponents: Seat[], target: number): boolean {
  const bank = actor.total + actor.points;
  return bank >= target && opponents.every(rival => bank > projected(rival) + (rival.active ? upside(rival) : 0));
}

function standingValue(seat: Seat, winAt: number): Evaluation {
  return hand => {
    const points = handPoints(hand);
    const total = seat.total + points;
    const winBonus = total >= winAt ? 22 : 0;
    return points + winBonus + (hand.size === 7 ? 0 : hand.shield ? 2 : 0);
  };
}

function chooseTurn(
  actor: Seat,
  opponents: Seat[],
  target: number,
  difficulty: BotDifficulty,
  piles: Piles | undefined,
  random: () => number,
): BotMove {
  if (hasWinningBank(actor, opponents, target)) return { type: 'BANK' };
  const lead = Math.max(0, ...opponents.map(projected));
  const gap = lead - projected(actor);

  if (!piles) {
    const cushion = Number(actor.shield) + Number(gap >= 25);
    const pointsToBank = 20 + 5 * cushion + Math.floor(random() * 6);
    const shouldBank = actor.size >= 3 + cushion || actor.points >= pointsToBank;
    return { type: shouldBank ? 'BANK' : 'HIT' };
  }

  const high = difficulty === 'high';
  const hand = actor.hand!;
  const nextBag = piles.draw.size > 0 ? piles.draw : piles.discard;
  if (high && !hand.shield && nextBag.size > 0 && cardTypes.every((card, index) =>
    nextBag.counts[index] === 0 || (card.numberValue !== undefined && containsNumber(hand, card.numberValue)))) {
    return { type: 'BANK' };
  }

  const depth = high || actor.size >= 5 ? 2 : 1;
  const value = standingValue(actor, Math.max(target, lead + 1));
  const flip = optionalFlip(hand, piles, canPassShield(actor, opponents), value, depth);
  const pressure = Math.min(high ? 5 : 2, Math.max(0, gap) / 14);
  const aggression = high ? 2.25 : -0.75;
  return { type: flip + pressure + aggression > value(hand) ? 'HIT' : 'BANK' };
}

function chooseTarget(
  action: ActionType,
  actor: Seat,
  candidates: Seat[],
  seats: Seat[],
  target: number,
  difficulty: BotDifficulty,
  piles: Piles | undefined,
  random: () => number,
): BotMove {
  const rivals = seats.filter(seat => seat.id !== actor.id);
  const lead = Math.max(0, ...rivals.map(projected));
  const value = standingValue(actor, Math.max(target, lead + 1));
  let best = candidates[0];
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const self = candidate.id === actor.id;
    const finish = projected(candidate) >= target;
    // Shared incentives make independent bots converge on the same threatening rival.
    const threat = 1 + projected(candidate) / target + (finish ? 0.7 : 0);
    let score: number;
    if (action === 'SECOND_CHANCE') {
      score = -(projected(candidate) + candidate.points + 3 * candidate.size);
    } else if (action === 'FREEZE') {
      if (self) {
        const banksWin = hasWinningBank(actor, rivals, target);
        score = banksWin ? 100 : actor.points / 3 + 2 * actor.size - (actor.shield ? 10 : 0) - 15;
      } else {
        // Freeze preserves a rival's current score. Forcing a winning bank is costly.
        const winsIfFrozen = finish && projected(candidate) >= projected(actor);
        score = winsIfFrozen ? -100 : (upside(candidate) - candidate.points * 0.16) * threat;
      }
    } else if (piles) {
      const rivalValue = standingValue(candidate, Math.max(target, projected(actor) + 1));
      const evaluate = self ? value : rivalValue;
      const after = forcedFlips(candidate.hand!, piles, canPassShield(candidate, seats), evaluate, 3);
      const change = after - evaluate(candidate.hand!);
      score = self ? change : -change * threat;
    } else {
      const risk = candidate.size * (candidate.shield ? 0.55 : 1);
      score = self ? 10 - 4 * risk : (risk - 2.5) * (difficulty === 'medium' ? threat * 5 : 4);
    }

    // Low bots vary their picks. Stronger bots only use randomness to break close ties.
    score += random() * (difficulty === 'low' ? 14 : difficulty === 'medium' ? 1.5 : 0.01);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return { type: 'SELECT_TARGET', targetPlayerId: best.id };
}

/** Hosts provide an engine and actor. The policy never sees the order of future cards. */
export function chooseBotMove(
  engine: Flip7GameEngine,
  playerId: string,
  difficulty: BotDifficulty,
  random: () => number = Math.random,
): BotMove | null {
  const state = engine.getPublicState();
  const interrupt = state.status === 'AWAITING_ACTION_TARGET' ? state.pendingInterrupt : null;
  if (interrupt ? interrupt.sourcePlayerId !== playerId
    : state.status !== 'IN_PROGRESS' || state.currentTurnPlayerId !== playerId || state.flipThreeActive) return null;

  const high = difficulty === 'high';
  const seats = observeSeats(state, playerId, high);
  const actor = seats.find(seat => seat.id === playerId);
  if (!actor) return null;

  if (interrupt) {
    const candidates = interrupt.eligibleTargetIds.flatMap(id => seats.find(seat => seat.id === id) ?? []);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return { type: 'SELECT_TARGET', targetPlayerId: candidates[0].id };
    const piles = high && interrupt.actionType === 'FLIP_THREE' ? exactPiles(engine) : undefined;
    return chooseTarget(interrupt.actionType, actor, candidates, seats, state.config.targetPoints, difficulty, piles, random);
  }

  if (!actor.active) return null;
  if (state.drawPileCount + state.discardPileCount === 0) return { type: 'BANK' };
  const player = state.players.find(player => player.id === playerId)!;
  const piles = high ? exactPiles(engine) : difficulty === 'medium' ? mediumPrior(player, seats.length) : undefined;
  return chooseTurn(actor, seats.filter(seat => seat.id !== playerId), state.config.targetPoints, difficulty, piles, random);
}
