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
  order: number;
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
  drawsLeft: number;
  discardsLeft: number;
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
  return state.players.map((player, order) => ({
    id: player.id,
    order,
    active: player.status === 'ACTIVE',
    total: player.totalScore,
    points: player.roundScore,
    size: player.numberCards.length,
    shield: player.hasSecondChance,
    hand: inspectAllHands || player.id === actorId ? readHand(player) : undefined,
  }));
}

function recallSample(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  }
  return (hash >>> 0) / 2 ** 32;
}

function publicPiles(state: PublicRoomState, rememberFor?: string): Piles {
  const decks = deckCountForPlayers(state.players.length);
  const draw = { counts: freshDeck.counts.map(count => count * decks), size: freshDeck.size * decks };
  const discard = emptyBag();
  const seen = new Set<string>();
  const remove = (card: Card): number | undefined => {
    const index = cardIndex.get(card.key);
    if (index === undefined || draw.counts[index] === 0 || seen.has(card.id)) return;
    seen.add(card.id);
    changeCount(draw, index, -1);
    return index;
  };

  for (const player of state.players) {
    for (const card of player.roundCards) remove(card);
  }
  if (state.pendingInterrupt) remove(state.pendingInterrupt.actionCard);

  if (rememberFor && state.discardPileCount > 0) {
    let remaining = state.discardPileCount;
    const observedDiscards = new Set<string>();
    const firstRound = state.lastReshuffleRound ?? 1;
    // The engine stores round history newest first.
    history: for (const round of state.roundHistory) {
      if (round.roundNumber < firstRound) break;
      if (round.roundNumber >= state.roundNumber) continue;
      const recall = Math.max(0.30, 0.70 * 0.82 ** (state.roundNumber - round.roundNumber - 1));
      for (const result of round.playerResults) {
        for (const card of result.cardsHeld) {
          if (seen.has(card.id) || observedDiscards.has(card.id)) continue;
          observedDiscards.add(card.id);
          if (recallSample(`${state.roomId}:${rememberFor}:${card.id}:${round.roundNumber}`) < recall) {
            const index = remove(card);
            if (index !== undefined) changeCount(discard, index, 1);
          }
          if (--remaining === 0) break history;
        }
      }
    }
  }

  // Unremembered discards remain in the pool of unknown cards. Pile sizes tell
  // us when that pool must be combined with known discards for a reshuffle.
  return { draw, discard, drawsLeft: state.drawPileCount, discardsLeft: state.discardPileCount };
}

function exactPiles(engine: Flip7GameEngine): Piles {
  const { drawPile, discardPile } = engine.getInternalState();
  return {
    draw: countCards(drawPile), discard: countCards(discardPile),
    drawsLeft: drawPile.length, discardsLeft: discardPile.length,
  };
}

function nextDrawPiles(piles: Piles): Piles {
  if (piles.drawsLeft > 0 || piles.discardsLeft === 0) return piles;
  const { draw, discard } = piles;
  return {
    draw: draw.size === 0 ? discard : {
      counts: draw.counts.map((count, index) => count + discard.counts[index]),
      size: draw.size + discard.size,
    },
    discard: emptyBag(),
    drawsLeft: piles.discardsLeft,
    discardsLeft: 0,
  };
}

function duplicateChance(hand: Hand, { draw }: Piles): number {
  if (draw.size === 0) return 0;
  let duplicates = 0;
  for (const [index, card] of cardTypes.entries()) {
    if (card.numberValue !== undefined && containsNumber(hand, card.numberValue)) {
      duplicates += draw.counts[index];
    }
  }
  return duplicates / draw.size;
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
  tacticalAction?: (action: 'FREEZE' | 'FLIP_THREE', nextPiles: Piles) => number,
): number {
  const nextPiles = nextDrawPiles(piles);
  const { draw, discard } = nextPiles;
  const total = draw.size;
  if (nextPiles.drawsLeft === 0 || total === 0 || hand.size === 7) return currentValue(hand);

  const afterDraw = { ...nextPiles, drawsLeft: nextPiles.drawsLeft - 1 };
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
        }, afterDraw);
      } else if (hand.shield) {
        changeCount(discard, index, 1);
        changeCount(discard, secondChanceIndex, 1);
        value = evaluate({ ...hand, shield: false }, { ...afterDraw, discardsLeft: afterDraw.discardsLeft + 2 });
        changeCount(discard, secondChanceIndex, -1);
        changeCount(discard, index, -1);
      } else {
        value = 0;
      }
    } else if (card.modifierType === 'x2') {
      value = evaluate({ ...hand, doubled: true }, afterDraw);
    } else if (card.modifierType) {
      value = evaluate({ ...hand, bonusPoints: hand.bonusPoints + Number(card.modifierType) }, afterDraw);
    } else if (card.actionType === 'SECOND_CHANCE') {
      const recycleShield = hand.shield && !canPassShield;
      if (recycleShield) changeCount(discard, index, 1);
      value = evaluate({ ...hand, shield: true }, recycleShield
        ? { ...afterDraw, discardsLeft: afterDraw.discardsLeft + 1 }
        : afterDraw);
      if (recycleShield) changeCount(discard, index, -1);
    } else if (tacticalAction && card.actionType) {
      value = tacticalAction(card.actionType, afterDraw);
    } else {
      value = evaluate(hand, afterDraw);
    }
    changeCount(draw, index, 1);
    weightedValue += count * value;
  }
  return weightedValue / total;
}

function optionalFlip(hand: Hand, piles: Piles, canPassShield: boolean, value: Evaluation, depth: number, alone: boolean): number {
  const resolveSelfAction = (action: 'FREEZE' | 'FLIP_THREE', nextPiles: Piles) => {
    if (action === 'FREEZE') return value({ ...hand, shield: false });
    return forcedFlips(hand, nextPiles, false, value, 3);
  };
  return expectedDraw(hand, piles, canPassShield, (next, nextPiles) => {
    const bank = value(next);
    return depth > 1 && next.size < 7
      ? Math.max(bank, optionalFlip(next, nextPiles, canPassShield, value, depth - 1, alone))
      : bank;
  }, value, alone ? resolveSelfAction : undefined);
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

function scoreToBeat(actor: Seat, rival: Seat): number {
  // At the same total, the engine awards the match to the earlier seat.
  return projected(rival) + Number(rival.order < actor.order);
}

function winningScore(actor: Seat, opponents: Seat[], target: number): number {
  return Math.max(target, ...opponents.map(rival => scoreToBeat(actor, rival)));
}

function shouldSecureBank(actor: Seat, opponents: Seat[], target: number): boolean {
  const bank = actor.total + actor.points;
  return bank >= target && opponents.every(rival =>
    bank >= scoreToBeat(actor, rival) + (rival.active ? upside(rival) : 0));
}

function standingValue(seat: Seat, winAt: number): Evaluation {
  return hand => {
    const points = handPoints(hand);
    const total = seat.total + points;
    const winBonus = total >= winAt ? 22 : 0;
    return points + winBonus + (hand.shield && hand.size < 7 ? 2 : 0);
  };
}

function chooseTurn(
  actor: Seat,
  opponents: Seat[],
  state: PublicRoomState,
  difficulty: BotDifficulty,
  piles: Piles,
  random: () => number,
): BotMove {
  const target = state.config.targetPoints;
  if (shouldSecureBank(actor, opponents, target)) return { type: 'BANK' };
  const lead = Math.max(0, ...opponents.map(projected));
  const gap = lead - projected(actor);
  const activeOpponents = opponents.filter(rival => rival.active);
  const alone = activeOpponents.length === 0;
  const hand = actor.hand!;
  const rawDuplicateRisk = duplicateChance(hand, nextDrawPiles(piles));

  if (difficulty === 'low') {
    if (actor.points === 0 || (actor.shield && !alone)) return { type: 'HIT' };
    if (actor.shield) {
      const flip = optionalFlip(hand, piles, false, handPoints, 1, true);
      return { type: flip > actor.points ? 'HIT' : 'BANK' };
    }
    const catchUp = Math.min(4, Math.floor(Math.max(0, gap) / 20));
    const pointsToBank = 16 + catchUp + Math.floor(random() * 4);
    const shouldBank = actor.points >= pointsToBank || actor.size >= 4
      || (actor.size >= 3 && rawDuplicateRisk >= 0.19);
    return { type: shouldBank ? 'BANK' : 'HIT' };
  }

  const high = difficulty === 'high';
  if (high && !hand.shield && rawDuplicateRisk === 1) {
    return { type: 'BANK' };
  }

  const depth = high || actor.size >= 5 ? 2 : 1;
  const value = standingValue(actor, winningScore(actor, opponents, target));
  const flip = optionalFlip(hand, piles, canPassShield(actor, activeOpponents), value, depth, alone);
  const bankWouldLose = opponents.some(rival =>
    !rival.active && rival.total >= target && projected(actor) < scoreToBeat(actor, rival));
  if (high && flip > 0 && bankWouldLose) {
    return { type: 'HIT' };
  }

  const pressure = Math.min(high ? 5 : 2, Math.max(0, gap) / 14);
  const contention = Math.min(activeOpponents.length, 4) * (high ? 0.5 : 0.3);
  const margin = flip - value(hand) + pressure + contention - (high ? 0 : 0.75);
  if (flip === 0 && actor.points > 0) return { type: 'BANK' };
  if (margin > 0 || (actor.points === 0 && flip >= value(hand))) return { type: 'HIT' };

  const effectiveRisk = hand.shield ? 0 : rawDuplicateRisk;
  const enoughCards = piles.drawsLeft > freshDeck.size * deckCountForPlayers(state.players.length) * 0.20;
  const borderline = !alone && margin > -1 && effectiveRisk < (high ? 0.42 : 0.33)
    && (high ? gap > 0 || activeOpponents.length > 1 : enoughCards);
  return { type: borderline && random() < (high ? 0.28 : 0.20) ? 'HIT' : 'BANK' };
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
  const value = standingValue(actor, winningScore(actor, rivals, target));
  if (action === 'FREEZE' && candidates.includes(actor) && shouldSecureBank(actor, rivals, target)) {
    return { type: 'SELECT_TARGET', targetPlayerId: actor.id };
  }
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
        score = actor.points / 3 + 2 * actor.size - (actor.shield ? 10 : 0) - 15;
      } else {
        // Freeze preserves a rival's current score. Forcing a winning bank is costly.
        const winsIfFrozen = finish && scoreToBeat(actor, candidate) > projected(actor);
        const setup = candidate.hand?.doubled ? 4 : 0;
        score = winsIfFrozen ? -100 : (upside(candidate) + setup - candidate.points * 0.16) * threat;
      }
    } else if (piles) {
      const rivalValue = standingValue(candidate, winningScore(candidate, seats.filter(seat => seat !== candidate), target));
      const evaluate = self ? value : rivalValue;
      const after = forcedFlips(candidate.hand!, piles, canPassShield(candidate, seats), evaluate, 3);
      const change = after - evaluate(candidate.hand!);
      score = self ? change : -change * threat;
    } else {
      const risk = candidate.size * (candidate.shield ? 0.55 : 1);
      score = self ? 10 - 4 * risk : (risk - 2.5) * 4;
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
  const seats = observeSeats(state, playerId, difficulty !== 'low' && interrupt !== null);
  const actor = seats.find(seat => seat.id === playerId);
  if (!actor) return null;

  if (interrupt) {
    const candidates = interrupt.eligibleTargetIds.flatMap(id => seats.find(seat => seat.id === id) ?? []);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return { type: 'SELECT_TARGET', targetPlayerId: candidates[0].id };
    const piles = interrupt.actionType === 'FLIP_THREE' && difficulty !== 'low'
      ? high ? exactPiles(engine) : publicPiles(state, playerId)
      : undefined;
    return chooseTarget(interrupt.actionType, actor, candidates, seats, state.config.targetPoints, difficulty, piles, random);
  }

  if (!actor.active) return null;
  if (state.drawPileCount + state.discardPileCount === 0) return { type: 'BANK' };
  const piles = high ? exactPiles(engine) : publicPiles(state, difficulty === 'medium' ? playerId : undefined);
  return chooseTurn(actor, seats.filter(seat => seat.id !== playerId), state, difficulty, piles, random);
}
