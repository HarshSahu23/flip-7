import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOfficialDeck,
  calculateRoundPoints,
  checkFlipSevenCondition,
  calculateOddsMatrix,
  Card,
} from './deck';
import {
  createInitialState,
  startNewRound,
  executeHit,
  executeStay,
  resolveActionTarget,
  finishRound,
} from './rules';

test('createOfficialDeck generates exactly 94 cards with correct distribution', () => {
  const deck = createOfficialDeck();
  assert.equal(deck.length, 94);

  // 79 numbers: 0 (1) + 1 (1) + 2(2) + 3(3) + 4(4) + 5(5) + 6(6) + 7(7) + 8(8) + 9(9) + 10(10) + 11(11) + 12(12) = 79
  const numbers = deck.filter((c) => c.type === 'number');
  assert.equal(numbers.length, 79);

  // Check count of 7s
  const sevens = deck.filter((c) => c.numberValue === 7);
  assert.equal(sevens.length, 7);

  // Check count of 0s and 1s
  assert.equal(deck.filter((c) => c.numberValue === 0).length, 1);
  assert.equal(deck.filter((c) => c.numberValue === 1).length, 1);

  // 9 actions: 3 second chance, 3 freeze, 3 flip 3
  const actions = deck.filter((c) => c.type === 'action');
  assert.equal(actions.length, 9);
  assert.equal(deck.filter((c) => c.actionKind === 'second-chance').length, 3);
  assert.equal(deck.filter((c) => c.actionKind === 'freeze').length, 3);
  assert.equal(deck.filter((c) => c.actionKind === 'flip-three').length, 3);

  // 6 modifiers: 5 bonus (+1..+5) and 1 multiplier (x2)
  const modifiers = deck.filter((c) => c.type === 'modifier');
  assert.equal(modifiers.length, 6);
  assert.equal(deck.filter((c) => c.modifierKind === 'multiplier').length, 1);
  assert.equal(deck.filter((c) => c.modifierKind === 'bonus').length, 5);
});

test('calculateRoundPoints handles number cards, bonus cards, and x2 multiplier', () => {
  const testCards: Card[] = [
    { id: '1', type: 'number', numberValue: 3, label: '3', colorTheme: 'emerald' },
    { id: '2', type: 'number', numberValue: 7, label: '7', colorTheme: 'gold' },
    { id: '3', type: 'number', numberValue: 10, label: '10', colorTheme: 'purple' },
    { id: '4', type: 'modifier', modifierKind: 'bonus', modifierValue: 4, label: '+4', colorTheme: 'emerald' },
    { id: '5', type: 'modifier', modifierKind: 'multiplier', modifierValue: 2, label: 'x2', colorTheme: 'gold' },
  ];

  // Number sum: 3 + 7 + 10 = 20
  // Bonus sum: 4
  // Base: 24
  // Multiplier: 2 -> Total = 48
  const points = calculateRoundPoints(testCards);
  assert.equal(points.numberPoints, 20);
  assert.equal(points.bonusPoints, 4);
  assert.equal(points.multiplier, 2);
  assert.equal(points.totalPoints, 48);
});

test('checkFlipSevenCondition accurately identifies 7 unique numbers', () => {
  const cardsSix: Card[] = [
    { id: '1', type: 'number', numberValue: 1, label: '1', colorTheme: 'blue' },
    { id: '2', type: 'number', numberValue: 2, label: '2', colorTheme: 'cyan' },
    { id: '3', type: 'number', numberValue: 3, label: '3', colorTheme: 'emerald' },
    { id: '4', type: 'number', numberValue: 4, label: '4', colorTheme: 'purple' },
    { id: '5', type: 'number', numberValue: 5, label: '5', colorTheme: 'amber' },
    { id: '6', type: 'number', numberValue: 6, label: '6', colorTheme: 'blue' },
  ];
  assert.equal(checkFlipSevenCondition(cardsSix), false);

  const cardsSeven: Card[] = [
    ...cardsSix,
    { id: '7', type: 'number', numberValue: 7, label: '7', colorTheme: 'gold' },
  ];
  assert.equal(checkFlipSevenCondition(cardsSeven), true);
});

test('calculateOddsMatrix computes exact duplicate hazards and bust probabilities', () => {
  const activeCards: Card[] = [
    { id: '1', type: 'number', numberValue: 5, label: '5', colorTheme: 'amber' },
    { id: '2', type: 'number', numberValue: 12, label: '12', colorTheme: 'rose' },
  ];

  // Deck of 10 cards: two 5s, one 12, seven 3s
  const deck: Card[] = [
    { id: 'd1', type: 'number', numberValue: 5, label: '5', colorTheme: 'amber' },
    { id: 'd2', type: 'number', numberValue: 5, label: '5', colorTheme: 'amber' },
    { id: 'd3', type: 'number', numberValue: 12, label: '12', colorTheme: 'rose' },
    ...Array.from({ length: 7 }, (_, i) => ({
      id: `safe-${i}`,
      type: 'number' as const,
      numberValue: 3,
      label: '3',
      colorTheme: 'emerald' as const,
    })),
  ];

  const odds = calculateOddsMatrix(deck, activeCards, false);
  assert.equal(odds.deckRemainingCount, 10);
  assert.equal(odds.duplicateCardCountInDeck, 3); // two 5s + one 12
  assert.equal(odds.bustProbabilityPercent, 30); // 3/10 = 30%
  assert.equal(odds.effectiveBustProbabilityPercent, 30);

  // If player has Second Chance shield: effective bust probability is 0%
  const shieldedOdds = calculateOddsMatrix(deck, activeCards, true);
  assert.equal(shieldedOdds.effectiveBustProbabilityPercent, 0);
});

test('Second Chance protects player from bust on duplicate number', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ]);

  let state = startNewRound(initial);
  // Give Alice a 7 and a Second Chance card
  state.players[0].roundCards = [
    { id: 'c1', type: 'number', numberValue: 7, label: '7', colorTheme: 'gold' },
    { id: 'sc', type: 'action', actionKind: 'second-chance', label: 'Second Chance', colorTheme: 'cyan' },
  ];
  state.players[0].hasSecondChance = true;

  // Next card in deck is another 7
  state.deck = [
    { id: 'dup-7', type: 'number', numberValue: 7, label: '7', colorTheme: 'gold' },
    { id: 'other', type: 'number', numberValue: 2, label: '2', colorTheme: 'cyan' },
  ];

  state = executeHit(state);

  // Alice should NOT be busted; Second Chance was consumed
  assert.equal(state.players[0].status, 'active');
  assert.equal(state.players[0].hasSecondChance, false);
  // Duplicate 7 and Second Chance were discarded
  assert.equal(
    state.players[0].roundCards.some((c) => c.actionKind === 'second-chance'),
    false
  );
  assert.equal(state.discardPile.length, 2);
});

test('Execute Stay banks current round score and passes turn', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ]);
  let state = startNewRound(initial);
  state.players[0].roundCards = [
    { id: 'c1', type: 'number', numberValue: 8, label: '8', colorTheme: 'cyan' },
    { id: 'c2', type: 'number', numberValue: 4, label: '4', colorTheme: 'purple' },
  ];

  state = executeStay(state);
  assert.equal(state.players[0].status, 'banked');
  assert.equal(state.players[0].totalScore, 12);
  assert.equal(state.activePlayerIndex, 1); // Turn advanced to Bob
});

test('resolveActionTarget freezes target player and banks their points', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ]);
  let state = startNewRound(initial);
  state.players[1].roundCards = [
    { id: 'b1', type: 'number', numberValue: 10, label: '10', colorTheme: 'purple' },
  ];
  state.pendingAction = {
    kind: 'freeze',
    sourcePlayerId: state.players[0].id,
    card: { id: 'fz', type: 'action', actionKind: 'freeze', label: 'Freeze', colorTheme: 'blue' },
    validTargetIds: [state.players[1].id],
  };

  state = resolveActionTarget(state, state.players[1].id);
  assert.equal(state.players[1].status, 'frozen');
  assert.equal(state.players[1].totalScore, 10);
  assert.equal(state.pendingAction, null);
});

test('finishRound ends match when player reaches target score', () => {
  const initial = createInitialState([
    { name: 'Alice', color: '#10b981', avatarSeed: 'alice' },
    { name: 'Bob', color: '#6366f1', avatarSeed: 'bob' },
  ], 100);

  let state = startNewRound(initial);
  state.players[0].totalScore = 110;
  state = finishRound(state);

  assert.equal(state.phase, 'game-over');
  assert.equal(state.winner?.id, state.players[0].id);
});

