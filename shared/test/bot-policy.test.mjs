import test from 'node:test';
import assert from 'node:assert/strict';
import { Flip7GameEngine, calculateRoundPoints, chooseBotMove, computeRemainingDeckCounts, createOfficialDeck } from '../dist/index.js';

const cardsByKey = new Map(createOfficialDeck().map(card => [card.key, card]));
const difficulties = ['low', 'medium', 'high'];
const fixedRandom = () => 0.5;
let nextCardId = 1;

function cards(keys) {
  return keys.map(key => ({ ...cardsByKey.get(key), id: `test_card_${nextCardId++}` }));
}

function drawKeysExcept(players, discard = []) {
  const keys = createOfficialDeck().map(card => card.key);
  for (const key of [...players.flatMap(seat => seat.roundCards.map(card => card.key)), ...discard]) {
    const index = keys.indexOf(key);
    assert.notEqual(index, -1, `No remaining copy of ${key} in the test deck`);
    keys.splice(index, 1);
  }
  return keys;
}

function player(id, { numbers = [], totalScore = 0, status = 'ACTIVE', hasSecondChance = false } = {}) {
  const numberCards = cards(numbers.map(number => `NUM_${number}`));
  const roundCards = hasSecondChance ? [...numberCards, ...cards(['ACT_SECOND_CHANCE'])] : numberCards;
  return {
    id,
    displayName: id,
    color: '#000',
    avatarSeed: id,
    isGuest: true,
    isConnected: true,
    status,
    totalScore,
    numberCards,
    modifierCards: [],
    roundCards,
    roundScore: calculateRoundPoints(roundCards).totalPoints,
    hasSecondChance,
  };
}

function scenario({
  players,
  draw = [],
  discard = [],
  action,
  forced,
  hiddenReadsAllowed = true,
  roundNumber = 2,
  roundHistory = [],
  lastReshuffleRound,
}) {
  const drawPile = cards(draw);
  const discardPile = cards(discard);
  let hiddenReads = 0;
  const pendingInterrupt = action ? {
    sourcePlayerId: 'bot',
    actionCard: cardsByKey.get(`ACT_${action.type}`),
    actionType: action.type,
    eligibleTargetIds: action.targets,
  } : null;
  const state = {
    roomId: 'policy',
    mode: 'OFFLINE',
    status: action ? 'AWAITING_ACTION_TARGET' : 'IN_PROGRESS',
    roundNumber,
    config: { targetPoints: 200, maxPlayers: players.length },
    hostPlayerId: 'rival',
    dealerIndex: 1,
    currentTurnPlayerId: pendingInterrupt?.sourcePlayerId ?? forced?.targetPlayerId ?? 'bot',
    pendingInterrupt,
    flipThreeActive: forced ?? null,
    activeCard: pendingInterrupt?.actionCard ?? null,
    players,
    drawPileCount: drawPile.length,
    discardPileCount: discardPile.length,
    get remainingDeckCounts() {
      assert.ok(hiddenReadsAllowed, 'Exact public pile counts are reserved for High');
      return computeRemainingDeckCounts(drawPile);
    },
    actionFeed: [],
    roundHistory,
    lastReshuffleRound,
    winnerId: null,
  };
  return {
    engine: {
      getPublicState: () => state,
      getInternalState: () => {
        assert.ok(hiddenReadsAllowed, 'Low and Medium must not read the internal deck');
        hiddenReads++;
        return { drawPile, discardPile };
      },
    },
    get hiddenReads() { return hiddenReads; },
  };
}

test('all difficulties bank when doing so secures the match', () => {
  const players = [
    player('bot', { numbers: [12], totalScore: 195 }),
    player('rival', { status: 'BANKED', totalScore: 202 }),
  ];
  const { engine } = scenario({ players, draw: ['NUM_11', 'NUM_10'] });
  for (const difficulty of difficulties) {
    assert.deepEqual(chooseBotMove(engine, 'bot', difficulty, fixedRandom), { type: 'BANK' }, difficulty);
  }
});

test('only the player who owns the current choice can move, and forced flips are automatic', () => {
  const players = [player('bot'), player('rival')];
  const ordinary = scenario({ players, draw: ['NUM_12'] }).engine;
  const forced = scenario({
    players,
    draw: ['NUM_12'],
    forced: { targetPlayerId: 'bot', remainingDraws: 2 },
  }).engine;
  for (const difficulty of difficulties) {
    assert.equal(chooseBotMove(ordinary, 'rival', difficulty, fixedRandom), null);
    assert.equal(chooseBotMove(forced, 'bot', difficulty, fixedRandom), null);
  }
});

test('only High uses exact counts and can distinguish safe and dangerous draw piles', () => {
  const players = [player('bot', { numbers: [10, 11, 12] }), player('rival')];
  const safe = ['NUM_9', 'NUM_8', 'NUM_7'];
  const dangerous = ['NUM_10', 'NUM_11', 'NUM_12'];
  for (const difficulty of ['low', 'medium']) {
    const first = scenario({ players, draw: safe, hiddenReadsAllowed: false });
    const second = scenario({ players, draw: dangerous, hiddenReadsAllowed: false });
    const firstMove = chooseBotMove(first.engine, 'bot', difficulty, fixedRandom);
    assert.ok(firstMove, difficulty);
    assert.deepEqual(firstMove, chooseBotMove(second.engine, 'bot', difficulty, fixedRandom), difficulty);
  }

  const first = scenario({ players, draw: safe });
  const second = scenario({ players, draw: dangerous });
  assert.deepEqual(chooseBotMove(first.engine, 'bot', 'high', fixedRandom), { type: 'HIT' });
  assert.deepEqual(chooseBotMove(second.engine, 'bot', 'high', fixedRandom), { type: 'BANK' });
  assert.ok(first.hiddenReads > 0 && second.hiddenReads > 0);
});

test('Low adjusts duplicate risk using cards visible on other players’ mats', () => {
  const bot = player('bot', { numbers: [3, 4, 6], totalScore: 50 });
  const commonNumbers = [7, 8, 9, 10, 11, 12];
  const rivals = Array.from({ length: 6 }, (_, index) =>
    player(`rival-${index}`, { numbers: commonNumbers, status: 'BANKED', totalScore: 70 }));

  function decide(lastRivalNumbers) {
    const lastRival = player('last', { numbers: lastRivalNumbers, status: 'BANKED', totalScore: 70 });
    const players = [bot, ...rivals, lastRival];
    const { engine } = scenario({ players, draw: drawKeysExcept(players), hiddenReadsAllowed: false });
    return chooseBotMove(engine, bot.id, 'low', fixedRandom);
  }

  assert.deepEqual(decide(commonNumbers), { type: 'BANK' });
  assert.deepEqual(decide([3, 4, 6, 10, 11, 12]), { type: 'HIT' });
});

test('Medium weighs visible duplicate counts when deciding whether to bank', () => {
  const bot = player('bot', { numbers: [5, 8, 11], totalScore: 50 });

  function decide(numbers) {
    const rivals = Array.from({ length: 3 }, (_, index) =>
      player(`rival-${index}`, { numbers, status: 'BANKED', totalScore: 70 }));
    const players = [bot, ...rivals];
    const { engine } = scenario({ players, draw: drawKeysExcept(players), hiddenReadsAllowed: false });
    return chooseBotMove(engine, bot.id, 'medium', fixedRandom);
  }

  assert.deepEqual(decide([7, 9, 10]), { type: 'BANK' });
  assert.deepEqual(decide([5, 8, 11]), { type: 'HIT' });
});

test('Medium remembers recent discards until they are shuffled back in', () => {
  const bot = player('bot', { numbers: [5, 8, 11], totalScore: 100 });
  const rival = player('rival', { numbers: [0], totalScore: 100 });
  const players = [bot, rival];
  const pastCards = ['NUM_5', 'NUM_8', 'NUM_11', 'NUM_5', 'NUM_8', 'NUM_11'];
  const roundHistory = [{
    roundNumber: 2,
    endedAt: 0,
    reason: 'ALL_DONE',
    playerResults: players.map((seat, index) => ({
      playerId: seat.id,
      displayName: seat.displayName,
      roundPoints: 24,
      totalScoreAfterRound: seat.totalScore,
      status: 'BANKED',
      cardsHeld: cards(pastCards.slice(index * 3, (index + 1) * 3)).map((card, cardIndex) =>
        ({ ...card, id: `memory-${index * 3 + cardIndex + 1}` })),
    })),
  }];
  const reshuffledDiscard = ['NUM_1', 'ACT_SECOND_CHANCE', 'NUM_2', 'ACT_SECOND_CHANCE', 'NUM_3', 'ACT_SECOND_CHANCE'];

  function makeScenario(lastReshuffleRound, discard) {
    return scenario({
      players, draw: drawKeysExcept(players, discard), discard,
      hiddenReadsAllowed: false, roundNumber: 3, roundHistory, lastReshuffleRound,
    }).engine;
  }

  const remembered = makeScenario(2, pastCards);
  for (const random of [() => 0, () => 0.99]) {
    assert.deepEqual(chooseBotMove(remembered, bot.id, 'medium', random), { type: 'HIT' });
  }
  const reshuffled = makeScenario(3, reshuffledDiscard);
  assert.deepEqual(chooseBotMove(reshuffled, bot.id, 'medium', fixedRandom), { type: 'BANK' });
});

test('High uses the discard pile when drawing requires a reshuffle and ignores its order', () => {
  const players = [player('bot', { numbers: [10, 11, 12] }), player('rival')];
  const dangerous = scenario({ players, discard: ['NUM_10', 'NUM_11', 'NUM_12'] });
  const safe = scenario({ players, discard: ['NUM_9', 'NUM_8', 'NUM_7'] });
  assert.deepEqual(chooseBotMove(dangerous.engine, 'bot', 'high', fixedRandom), { type: 'BANK' });
  assert.deepEqual(chooseBotMove(safe.engine, 'bot', 'high', fixedRandom), { type: 'HIT' });

  const mixed = ['NUM_12', 'NUM_11', 'NUM_10', 'NUM_9'];
  for (const zone of ['draw', 'discard']) {
    const first = scenario({ players, [zone]: mixed });
    const second = scenario({ players, [zone]: [...mixed].reverse() });
    assert.deepEqual(chooseBotMove(first.engine, 'bot', 'high', fixedRandom),
      chooseBotMove(second.engine, 'bot', 'high', fixedRandom), zone);
  }
});

test('High banks even a small hand when flipping is certain to bust', () => {
  const players = [player('bot', { numbers: [2] }), player('rival', { totalScore: 70 })];
  const { engine } = scenario({ players, draw: ['NUM_2'] });
  assert.deepEqual(chooseBotMove(engine, 'bot', 'high', fixedRandom), { type: 'BANK' });
});

test('High takes a risky hit against a settled match leader when banking would lose', () => {
  const bot = player('bot', { numbers: [10, 11, 12], totalScore: 170 });
  const draw = ['NUM_9', ...Array(9).fill('NUM_12')];
  for (const status of ['BANKED', 'FROZEN', 'ACTIVE']) {
    const leader = player('leader', { numbers: [12], totalScore: status === 'ACTIVE' ? 199 : 211, status });
    const { engine } = scenario({ players: [bot, leader], draw });
    assert.deepEqual(chooseBotMove(engine, bot.id, 'high', fixedRandom),
      { type: status === 'ACTIVE' ? 'BANK' : 'HIT' }, status);
  }
});

test('High uses seat order when a bank would finish the match on a tie', () => {
  const bot = player('bot', { numbers: [12], totalScore: 188 });
  const rival = player('rival', { status: 'BANKED', totalScore: 200 });
  const draw = ['NUM_11'];
  const winning = scenario({ players: [bot, rival], draw });
  const losing = scenario({ players: [rival, bot], draw });
  assert.deepEqual(chooseBotMove(winning.engine, bot.id, 'high', fixedRandom), { type: 'BANK' });
  assert.deepEqual(chooseBotMove(losing.engine, bot.id, 'high', fixedRandom), { type: 'HIT' });
});

test('High accounts for a mandatory self-targeted Flip Three before spending a shield', () => {
  const bot = player('bot', { numbers: [12], hasSecondChance: true });
  const rival = player('rival', { status: 'BANKED', totalScore: 15 });
  const players = [bot, rival];
  const draw = ['ACT_FLIP_THREE'];
  const dangerous = scenario({ players, draw, discard: ['NUM_12', 'NUM_12', 'NUM_12'] });
  const safe = scenario({ players, draw, discard: ['NUM_8', 'NUM_9', 'NUM_10'] });
  assert.deepEqual(chooseBotMove(dangerous.engine, bot.id, 'high', fixedRandom), { type: 'BANK' });
  assert.deepEqual(chooseBotMove(safe.engine, bot.id, 'high', fixedRandom), { type: 'HIT' });
});

test('High uses Flip Three against a rival likely to bust and respects the engine’s target list', () => {
  const players = [
    player('bot', { numbers: [12] }),
    player('leader', { numbers: [10, 11, 12], totalScore: 155 }),
    player('rival', { numbers: [1, 2], totalScore: 25 }),
  ];
  const draw = ['NUM_12', 'NUM_11', 'NUM_10'];
  const { engine } = scenario({ players, draw, action: { type: 'FLIP_THREE', targets: ['rival', 'leader', 'bot'] } });
  assert.deepEqual(chooseBotMove(engine, 'bot', 'high', fixedRandom), { type: 'SELECT_TARGET', targetPlayerId: 'leader' });

  const oneTarget = scenario({ players, draw, action: { type: 'FLIP_THREE', targets: ['rival'] } });
  for (const difficulty of difficulties) {
    assert.deepEqual(chooseBotMove(oneTarget.engine, 'bot', difficulty, fixedRandom),
      { type: 'SELECT_TARGET', targetPlayerId: 'rival' }, difficulty);
  }
});

test('High can Freeze a Flip 7 threat without banking a rival’s winning score', () => {
  const players = [
    player('bot', { numbers: [1] }),
    player('leader', { numbers: [10, 11, 12], totalScore: 175 }),
    player('rival', { numbers: [1, 2, 3, 4, 5, 6], totalScore: 168 }),
  ];
  const { engine } = scenario({
    players,
    draw: ['NUM_7', 'NUM_8', 'NUM_9'],
    action: { type: 'FREEZE', targets: ['leader', 'bot', 'rival'] },
  });
  assert.deepEqual(chooseBotMove(engine, 'bot', 'high', fixedRandom), { type: 'SELECT_TARGET', targetPlayerId: 'rival' });
});

test('High gives an extra shield to the less threatening eligible player during forced draws', () => {
  const players = [
    player('bot', { hasSecondChance: true }),
    player('leader', { numbers: [10, 11, 12], totalScore: 160 }),
    player('rival', { numbers: [1, 2], totalScore: 20 }),
  ];
  const { engine } = scenario({
    players,
    draw: ['NUM_12', 'NUM_11', 'NUM_10'],
    action: { type: 'SECOND_CHANCE', targets: ['leader', 'rival'] },
    forced: { targetPlayerId: 'bot', remainingDraws: 2 },
  });
  assert.deepEqual(chooseBotMove(engine, 'bot', 'high', fixedRandom), { type: 'SELECT_TARGET', targetPlayerId: 'rival' });
});

test('a seeded match with all three tiers completes multiple rounds using only legal moves', () => {
  function seededRandom(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
  }

  const deckRandom = seededRandom(72);
  const botRandom = seededRandom(142);
  const engine = new Flip7GameEngine({
    roomId: 'bot-test', mode: 'OFFLINE', targetPoints: 200, maxPlayers: difficulties.length,
    hostPlayerId: 'low', initialPlayers: difficulties.map(id => ({ id, displayName: id })),
  }, max => Math.floor(deckRandom() * max));

  let state = engine.startRound();
  for (let step = 0; step < 500; step++) {
    if (state.status === 'GAME_OVER') {
      assert.ok(state.roundNumber > 1);
      assert.ok(state.players.find(entry => entry.id === state.winnerId)?.totalScore >= 200);
      return;
    }
    if (state.status === 'ROUND_SUMMARY') {
      state = engine.startRound(true);
      continue;
    }
    if (state.flipThreeActive && !state.pendingInterrupt) {
      state = engine.advanceFlipThree();
      continue;
    }

    const actor = state.pendingInterrupt?.sourcePlayerId ?? state.currentTurnPlayerId;
    const move = chooseBotMove(engine, actor, actor, botRandom);
    assert.ok(move, `expected a move for ${actor} in ${state.status}`);
    if (state.pendingInterrupt) {
      assert.equal(move.type, 'SELECT_TARGET');
      assert.ok(state.pendingInterrupt.eligibleTargetIds.includes(move.targetPlayerId));
      state = engine.selectActionTarget(move.targetPlayerId, actor);
    } else if (move.type === 'HIT') {
      assert.ok(engine.canActivePlayerHit());
      state = engine.hit(actor);
    } else {
      assert.equal(move.type, 'BANK');
      assert.ok(engine.canActivePlayerBank());
      state = engine.bank(actor);
    }
  }
  assert.fail('The match did not finish in 500 steps');
});
