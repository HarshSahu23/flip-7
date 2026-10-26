import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOfficialDeck,
  calculateRoundPoints,
  Card,
} from './deck';
import {
  createInitialState,
  startNewRound,
  executeHit,
  resolveActionTarget,
  finishRound,
  canPlayerStay,
} from './rules';

test('createOfficialDeck generates exactly 94 cards with correct Edition 3.1 distribution', () => {
  const deck = createOfficialDeck();
  assert.equal(deck.length, 94);

  // 79 number cards (0 to 12)
  const numbers = deck.filter((c) => c.type === 'number');
  assert.equal(numbers.length, 79);
  assert.equal(deck.filter((c) => c.numberValue === 0).length, 1);
  assert.equal(deck.filter((c) => c.numberValue === 1).length, 1);
  assert.equal(deck.filter((c) => c.numberValue === 7).length, 7);
  assert.equal(deck.filter((c) => c.numberValue === 12).length, 12);

  // 9 action cards
  const actions = deck.filter((c) => c.type === 'action');
  assert.equal(actions.length, 9);
  assert.equal(deck.filter((c) => c.actionKind === 'second-chance').length, 3);
  assert.equal(deck.filter((c) => c.actionKind === 'freeze').length, 3);
  assert.equal(deck.filter((c) => c.actionKind === 'flip-three').length, 3);

  // 6 modifier cards: +2, +4, +6, +8, +10 (1 each) and x2 (1)
  const modifiers = deck.filter((c) => c.type === 'modifier');
  assert.equal(modifiers.length, 6);
  assert.equal(deck.filter((c) => c.modifierKind === 'multiplier').length, 1);
  assert.equal(deck.filter((c) => c.modifierKind === 'bonus' && c.modifierValue === 2).length, 1);
  assert.equal(deck.filter((c) => c.modifierKind === 'bonus' && c.modifierValue === 4).length, 1);
  assert.equal(deck.filter((c) => c.modifierKind === 'bonus' && c.modifierValue === 6).length, 1);
  assert.equal(deck.filter((c) => c.modifierKind === 'bonus' && c.modifierValue === 8).length, 1);
  assert.equal(deck.filter((c) => c.modifierKind === 'bonus' && c.modifierValue === 10).length, 1);
});

test('calculateRoundPoints strictly adheres to official formula: (numberSum * x2) + bonusPoints + flip7Bonus', () => {
  // Test 1: Number cards (3, 7, 10 = 20) + Modifier (+6) + Multiplier (x2)
  // Formula: (20 * 2) + 6 = 46. (NOT (20 + 6) * 2 = 52!)
  const testCards: Card[] = [
    { id: '1', type: 'number', numberValue: 3, label: '3', colorTheme: 'emerald' },
    { id: '2', type: 'number', numberValue: 7, label: '7', colorTheme: 'gold' },
    { id: '3', type: 'number', numberValue: 10, label: '10', colorTheme: 'purple' },
    { id: '4', type: 'modifier', modifierKind: 'bonus', modifierValue: 6, label: '+6', colorTheme: 'emerald' },
    { id: '5', type: 'modifier', modifierKind: 'multiplier', modifierValue: 2, label: 'x2', colorTheme: 'gold' },
  ];

  const points = calculateRoundPoints(testCards);
  assert.equal(points.numberPoints, 20);
  assert.equal(points.bonusPoints, 6);
  assert.equal(points.multiplier, 2);
  assert.equal(points.totalPoints, 46);

  // Test 2: Player with only a bonus card (e.g. +8) and no number cards scores 8
  const bonusOnly: Card[] = [
    { id: 'b1', type: 'modifier', modifierKind: 'bonus', modifierValue: 8, label: '+8', colorTheme: 'emerald' },
  ];
  assert.equal(calculateRoundPoints(bonusOnly).totalPoints, 8);

  // Test 3: Player with only x2 and no number cards scores 0 (0 * 2 = 0)
  const x2Only: Card[] = [
    { id: 'x1', type: 'modifier', modifierKind: 'multiplier', modifierValue: 2, label: 'x2', colorTheme: 'gold' },
  ];
  assert.equal(calculateRoundPoints(x2Only).totalPoints, 0);

  // Test 4: Flip 7 adds 15 points
  const pointsWithFlip7 = calculateRoundPoints(testCards, { hasFlipSevenBonus: true });
  assert.equal(pointsWithFlip7.totalPoints, 46 + 15);
});

test('Initial deal gives 1 card to each player in turn order', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
    { name: 'Charlie', color: '#f59e0b', avatarSeed: 'charlie' },
  ]);

  let state = startNewRound(initial);
  assert.equal(state.stage, 'initial-deal');
  assert.equal(state.initialDealQueue.length, 3);
  assert.equal(state.initialDealQueue[0], state.players[0].id);

  // Controlled deck: Card 4, Card 7, Card 10
  state.deck = [
    { id: 'c1', type: 'number', numberValue: 4, label: '4', colorTheme: 'purple' },
    { id: 'c2', type: 'number', numberValue: 7, label: '7', colorTheme: 'gold' },
    { id: 'c3', type: 'number', numberValue: 10, label: '10', colorTheme: 'purple' },
    { id: 'c4', type: 'number', numberValue: 2, label: '2', colorTheme: 'cyan' },
  ];

  // Deal 1 to Alice
  state = executeHit(state);
  assert.equal(state.players[0].roundCards.length, 1);
  assert.equal(state.players[0].roundCards[0].numberValue, 4);
  assert.equal(state.stage, 'initial-deal');
  assert.equal(state.initialDealQueue.length, 2);

  // Deal 1 to Bob
  state = executeHit(state);
  assert.equal(state.players[1].roundCards.length, 1);
  assert.equal(state.players[1].roundCards[0].numberValue, 7);
  assert.equal(state.stage, 'initial-deal');
  assert.equal(state.initialDealQueue.length, 1);

  // Deal 1 to Charlie
  state = executeHit(state);
  assert.equal(state.players[2].roundCards.length, 1);
  assert.equal(state.players[2].roundCards[0].numberValue, 10);

  // Initial deal is now complete -> Stage transitions to 'turns'!
  assert.equal(state.stage, 'turns');
  // First turn starts with player to the left of dealer (Bob, index 1)
  assert.equal(state.activePlayerIndex, 1);
});

test('Voluntary executeHit deals 1 card to Player A and advances activePlayerIndex to Player B', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ]);
  let state = startNewRound(initial);

  // Bypass initial deal for testing turn loop
  state.stage = 'turns';
  state.activePlayerIndex = 0;
  state.players[0].roundCards = [
    { id: 'a1', type: 'number', numberValue: 3, label: '3', colorTheme: 'emerald' },
  ];
  state.players[1].roundCards = [
    { id: 'b1', type: 'number', numberValue: 5, label: '5', colorTheme: 'amber' },
  ];

  // Next card in deck is safe Number 8
  state.deck = [
    { id: 'c-8', type: 'number', numberValue: 8, label: '8', colorTheme: 'cyan' },
    { id: 'c-9', type: 'number', numberValue: 9, label: '9', colorTheme: 'emerald' },
  ];

  // Alice Hits!
  state = executeHit(state);

  // Alice now has 2 cards (3 and 8)
  assert.equal(state.players[0].roundCards.length, 2);
  assert.equal(state.players[0].roundScore, 11);

  // CRITICAL FIX: Turn advances to Bob (index 1)
  assert.equal(state.activePlayerIndex, 1);

  // Bob Hits!
  state = executeHit(state);
  assert.equal(state.players[1].roundCards.length, 2);
  assert.equal(state.players[1].roundScore, 14);

  // Turn advances back to Alice (index 0)
  assert.equal(state.activePlayerIndex, 0);
});

test('canPlayerStay requires at least 1 card in front of player', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ]);
  const state = startNewRound(initial);
  state.stage = 'turns';
  state.activePlayerIndex = 0;

  // Alice has 0 cards in front of her -> CANNOT STAY
  state.players[0].roundCards = [];
  assert.equal(canPlayerStay(state), false);

  // Alice draws 1 card -> CAN STAY
  state.players[0].roundCards = [
    { id: 'c1', type: 'number', numberValue: 5, label: '5', colorTheme: 'amber' },
  ];
  assert.equal(canPlayerStay(state), true);
});

test('Nested Freeze / Flip Three drawn during Flip Three resolves AFTER the 3rd card', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
    { name: 'Charlie', color: '#f59e0b', avatarSeed: 'charlie' },
  ]);
  let state = startNewRound(initial);
  state.stage = 'turns';
  state.activePlayerIndex = 0; // Alice's turn

  // Alice draws Flip Three targeting Bob
  state.pendingAction = {
    kind: 'flip-three',
    sourcePlayerId: state.players[0].id,
    card: { id: 'f3', type: 'action', actionKind: 'flip-three', label: 'Flip Three', colorTheme: 'purple' },
    validTargetIds: [state.players[1].id],
  };

  state = resolveActionTarget(state, state.players[1].id);
  assert.ok(state.flipThreeQueue);
  assert.equal(state.flipThreeQueue.targetPlayerId, state.players[1].id);
  assert.equal(state.flipThreeQueue.cardsLeft, 3);

  // Bob's 3 cards from deck:
  // Card 1: Number 4
  // Card 2: Freeze Action card! (Must be queued, NOT resolved immediately!)
  // Card 3: Number 9
  state.deck = [
    { id: 'c1', type: 'number', numberValue: 4, label: '4', colorTheme: 'purple' },
    { id: 'c2-freeze', type: 'action', actionKind: 'freeze', label: 'Freeze', colorTheme: 'blue' },
    { id: 'c3', type: 'number', numberValue: 9, label: '9', colorTheme: 'emerald' },
  ];

  // Flip 1
  state = executeHit(state);
  assert.equal(state.flipThreeQueue?.cardsLeft, 2);
  assert.equal(state.players[1].roundCards.length, 1);

  // Flip 2 (Freeze drawn)
  state = executeHit(state);
  assert.equal(state.flipThreeQueue?.cardsLeft, 1);
  assert.equal(state.flipThreeQueue?.queuedActions.length, 1);
  assert.equal(state.phase, 'playing'); // Did NOT interrupt into action-target yet!

  // Flip 3 (Number 9)
  state = executeHit(state);
  // All 3 cards drawn! Now queued Freeze triggers action-target prompt!
  assert.equal(state.phase, 'action-target');
  assert.equal(state.pendingAction?.kind, 'freeze');
  assert.equal(state.pendingAction?.sourcePlayerId, state.players[1].id);

  // Bob freezes Charlie
  state = resolveActionTarget(state, state.players[2].id);
  assert.equal(state.players[2].status, 'frozen');

  // Turn resumes from Alice (the original drawer), advancing to Bob (or next active)
  assert.equal(state.stage, 'turns');
  assert.equal(state.activePlayerIndex, 1);
});

test('Cards move to discardPile at end of round and deck is only reshuffled when empty', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ]);
  let state = startNewRound(initial);

  // Give Alice and Bob some round cards
  state.players[0].roundCards = [
    { id: 'a1', type: 'number', numberValue: 5, label: '5', colorTheme: 'amber' },
    { id: 'a2', type: 'action', actionKind: 'second-chance', label: 'Second Chance', colorTheme: 'cyan' },
  ];
  state.players[1].roundCards = [
    { id: 'b1', type: 'number', numberValue: 12, label: '12', colorTheme: 'rose' },
  ];
  state.discardPile = [
    { id: 'd1', type: 'action', actionKind: 'freeze', label: 'Freeze', colorTheme: 'blue' },
  ];

  // Finish round
  state = finishRound(state);

  // All 3 cards from players + 1 discard = 4 cards in discardPile
  assert.equal(state.discardPile.length, 4);

  // Start round 2
  const deckCardsCountBefore = state.deck.length;
  state.round = 2;
  state = startNewRound(state);

  // Deck was NOT empty, so discardPile was NOT reshuffled!
  assert.equal(state.discardPile.length, 4);
  assert.equal(state.deck.length, deckCardsCountBefore);
  // Dealer rotated to Bob (index 1)
  assert.equal(state.dealerIndex, 1);
});

test('Queued actions during Flip Three are canceled without resolving if player busts', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ]);
  let state = startNewRound(initial);
  state.stage = 'turns';
  state.activePlayerIndex = 0;

  // Alice targets Bob with Flip Three
  state.pendingAction = {
    kind: 'flip-three',
    sourcePlayerId: state.players[0].id,
    card: { id: 'f3', type: 'action', actionKind: 'flip-three', label: 'Flip Three', colorTheme: 'purple' },
    validTargetIds: [state.players[1].id],
  };
  state = resolveActionTarget(state, state.players[1].id);

  // Bob's deck:
  // Card 1: Number 8
  // Card 2: Freeze (Queued)
  // Card 3: Duplicate Number 8 -> BUST!
  state.deck = [
    { id: 'c1', type: 'number', numberValue: 8, label: '8', colorTheme: 'cyan' },
    { id: 'c2', type: 'action', actionKind: 'freeze', label: 'Freeze', colorTheme: 'blue' },
    { id: 'c3', type: 'number', numberValue: 8, label: '8', colorTheme: 'cyan' },
  ];

  // Card 1: 8
  state = executeHit(state);
  // Card 2: Freeze queued
  state = executeHit(state);
  assert.equal(state.flipThreeQueue?.queuedActions.length, 1);

  // Card 3: Duplicate 8 -> BUST!
  state = executeHit(state);

  // Bob busted!
  assert.equal(state.players[1].status, 'busted');
  // Flip Three aborted immediately, queued Freeze was discarded and NOT prompted!
  assert.equal(state.flipThreeQueue, null);
  assert.notEqual(state.phase, 'action-target');
});

