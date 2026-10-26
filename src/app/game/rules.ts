import {
  Card,
  Player,
  createOfficialDeck,
  shuffleDeck,
  calculateRoundPoints,
  checkFlipSevenCondition,
} from './deck';

export interface GameEventLog {
  id: string;
  timestamp: number;
  text: string;
  type: 'flip' | 'bust' | 'saved' | 'bank' | 'freeze' | 'flip3' | 'flip7' | 'win' | 'info';
  playerId?: string;
  playerName?: string;
  card?: Card;
}

export interface RoundHistoryEntry {
  roundNumber: number;
  winnerPlayerId?: string;
  winnerName?: string;
  flipSevenTriggeredBy?: string;
  scores: {
    playerId: string;
    playerName: string;
    roundPoints: number;
    totalAfterRound: number;
    status: 'banked' | 'busted' | 'frozen';
  }[];
}

export interface ActionTargetPrompt {
  kind: 'freeze' | 'flip-three' | 'pass-second-chance';
  sourcePlayerId: string;
  card: Card;
  validTargetIds: string[];
}

export interface GameState {
  phase: 'setup' | 'playing' | 'action-target' | 'round-summary' | 'game-over';
  round: number;
  targetScore: number;
  players: Player[];
  dealerIndex: number;
  activePlayerIndex: number;
  deck: Card[];
  discardPile: Card[];
  activeCard: Card | null;
  pendingAction: ActionTargetPrompt | null;
  flipThreeQueue: {
    targetPlayerId: string;
    cardsLeft: number;
  } | null;
  roundHistory: RoundHistoryEntry[];
  eventFeed: GameEventLog[];
  winner: Player | null;
}

export function createInitialState(
  playerConfigs: { name: string; color: string; avatarSeed: string }[],
  targetScore = 200
): GameState {
  const players: Player[] = playerConfigs.map((cfg, index) => ({
    id: `p-${index + 1}`,
    name: cfg.name || `Player ${index + 1}`,
    color: cfg.color,
    avatarSeed: cfg.avatarSeed,
    totalScore: 0,
    roundCards: [],
    hasSecondChance: false,
    status: 'active',
    roundScore: 0,
  }));

  return {
    phase: 'setup',
    round: 1,
    targetScore,
    players,
    dealerIndex: 0,
    activePlayerIndex: 0,
    deck: [],
    discardPile: [],
    activeCard: null,
    pendingAction: null,
    flipThreeQueue: null,
    roundHistory: [],
    eventFeed: [
      {
        id: `evt-${Date.now()}-init`,
        timestamp: Date.now(),
        text: 'Game initiated. Ready for Round 1.',
        type: 'info',
      },
    ],
    winner: null,
  };
}

/**
 * Ensures deck has enough cards to draw. If fewer than minCards remain,
 * reshuffles discard pile into deck.
 */
export function ensureDeckAvailability(deck: Card[], discardPile: Card[], minCards = 5): { deck: Card[]; discardPile: Card[] } {
  if (deck.length >= minCards) {
    return { deck, discardPile };
  }
  if (discardPile.length === 0) {
    // Both deck and discard empty or almost empty: create brand new official deck
    const newDeck = shuffleDeck(createOfficialDeck());
    return { deck: [...deck, ...newDeck], discardPile: [] };
  }
  const reshuffled = shuffleDeck([...discardPile]);
  return {
    deck: [...deck, ...reshuffled],
    discardPile: [],
  };
}

/**
 * Starts a brand new round: resets player round hands, recalculates deck,
 * rotates dealer, and sets the starting player (player left of dealer).
 */
export function startNewRound(state: GameState): GameState {
  // If deck is low, reshuffle
  let { deck, discardPile } = ensureDeckAvailability(state.deck, state.discardPile, 15);
  if (deck.length === 0) {
    deck = shuffleDeck(createOfficialDeck());
    discardPile = [];
  }

  // Rotate dealer from previous round (round 1 starts with 0)
  const dealerIndex = state.round === 1 ? 0 : (state.dealerIndex + 1) % state.players.length;
  // Starting player is dealer or first active player
  const startingPlayerIndex = dealerIndex;

  const resetPlayers: Player[] = state.players.map((p) => ({
    ...p,
    roundCards: [],
    hasSecondChance: false,
    status: 'active',
    roundScore: 0,
    hasFlipSevenBonus: false,
  }));

  const newLog: GameEventLog = {
    id: `evt-${Date.now()}-r${state.round}`,
    timestamp: Date.now(),
    text: `Round ${state.round} started. Dealer: ${resetPlayers[dealerIndex].name}`,
    type: 'info',
  };

  return {
    ...state,
    phase: 'playing',
    players: resetPlayers,
    dealerIndex,
    activePlayerIndex: startingPlayerIndex,
    deck,
    discardPile,
    activeCard: null,
    pendingAction: null,
    flipThreeQueue: null,
    eventFeed: [newLog, ...state.eventFeed.slice(0, 49)],
  };
}

/**
 * Advance turn to the next player whose status is still 'active'
 */
export function getNextActivePlayerIndex(players: Player[], currentIndex: number): number {
  const count = players.length;
  for (let i = 1; i <= count; i++) {
    const nextIdx = (currentIndex + i) % count;
    if (players[nextIdx].status === 'active') {
      return nextIdx;
    }
  }
  return -1; // No active players left
}

/**
 * Checks if the round is over (no active players left, or flip 7 triggered)
 */
export function isRoundFinished(players: Player[]): boolean {
  return players.every((p) => p.status !== 'active');
}

/**
 * Bank / Stay action for the active player
 */
export function executeStay(state: GameState): GameState {
  const activePlayer = state.players[state.activePlayerIndex];
  if (!activePlayer || activePlayer.status !== 'active') {
    return state;
  }

  const { totalPoints } = calculateRoundPoints(activePlayer.roundCards, {
    hasFlipSevenBonus: activePlayer.hasFlipSevenBonus,
  });

  const updatedPlayer: Player = {
    ...activePlayer,
    status: 'banked',
    roundScore: totalPoints,
    totalScore: activePlayer.totalScore + totalPoints,
  };

  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.activePlayerIndex ? updatedPlayer : p
  );

  const bankLog: GameEventLog = {
    id: `evt-${Date.now()}-stay`,
    timestamp: Date.now(),
    text: `${activePlayer.name} banked ${totalPoints} points!`,
    type: 'bank',
    playerId: activePlayer.id,
    playerName: activePlayer.name,
  };

  // Check if round is now complete
  if (isRoundFinished(updatedPlayers)) {
    return finishRound({
      ...state,
      players: updatedPlayers,
      eventFeed: [bankLog, ...state.eventFeed.slice(0, 49)],
    });
  }

  const nextIndex = getNextActivePlayerIndex(updatedPlayers, state.activePlayerIndex);

  return {
    ...state,
    players: updatedPlayers,
    activePlayerIndex: nextIndex !== -1 ? nextIndex : state.activePlayerIndex,
    eventFeed: [bankLog, ...state.eventFeed.slice(0, 49)],
  };
}

/**
 * Execute Flip / Hit action for the active player (or forced player in Flip Three)
 */
export function executeHit(state: GameState): GameState {
  let activeIndex = state.activePlayerIndex;
  // If we are currently resolving a Flip Three sequence, target might be specific
  if (state.flipThreeQueue) {
    const targetIdx = state.players.findIndex((p) => p.id === state.flipThreeQueue!.targetPlayerId);
    if (targetIdx !== -1) {
      activeIndex = targetIdx;
    }
  }

  const player = state.players[activeIndex];
  if (!player || player.status !== 'active') {
    return state;
  }

  // Ensure deck has cards
  let { deck, discardPile } = ensureDeckAvailability(state.deck, state.discardPile, 1);
  if (deck.length === 0) {
    deck = shuffleDeck(createOfficialDeck());
    discardPile = [];
  }

  const drawnCard = deck[0];
  const remainingDeck = deck.slice(1);

  let newEvent: GameEventLog;

  // 1. NUMBER CARD
  if (drawnCard.type === 'number') {
    const num = drawnCard.numberValue as number;
    const existingNumberIndex = player.roundCards.findIndex(
      (c) => c.type === 'number' && c.numberValue === num
    );

    // BUST CHECK
    if (existingNumberIndex !== -1) {
      // Player already has this number!
      if (player.hasSecondChance) {
        // SECOND CHANCE SAVES THEM!
        // Discard Second Chance card and the duplicate card
        const newRoundCards = player.roundCards.filter(
          (c) => !(c.type === 'action' && c.actionKind === 'second-chance')
        );
        const secondChanceCard = player.roundCards.find(
          (c) => c.type === 'action' && c.actionKind === 'second-chance'
        );
        const newDiscard = [
          ...discardPile,
          drawnCard,
          ...(secondChanceCard ? [secondChanceCard] : []),
        ];

        const updatedPlayer: Player = {
          ...player,
          hasSecondChance: false,
          roundCards: newRoundCards,
          roundScore: calculateRoundPoints(newRoundCards).totalPoints,
        };

        const updatedPlayers = state.players.map((p, idx) =>
          idx === activeIndex ? updatedPlayer : p
        );

        newEvent = {
          id: `evt-${Date.now()}-save`,
          timestamp: Date.now(),
          text: `${player.name} drew duplicate ${num}, but Second Chance saved them! Duplicate discarded.`,
          type: 'saved',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        // Decrement flipThree if active
        let nextFlipThree = state.flipThreeQueue;
        if (nextFlipThree && nextFlipThree.targetPlayerId === player.id) {
          const cardsLeft = nextFlipThree.cardsLeft - 1;
          nextFlipThree = cardsLeft > 0 ? { ...nextFlipThree, cardsLeft } : null;
        }

        return {
          ...state,
          deck: remainingDeck,
          discardPile: newDiscard,
          activeCard: drawnCard,
          players: updatedPlayers,
          flipThreeQueue: nextFlipThree,
          eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
        };
      } else {
        // BUST!
        const bustDiscard = [...discardPile, ...player.roundCards, drawnCard];
        const updatedPlayer: Player = {
          ...player,
          status: 'busted',
          roundCards: [],
          roundScore: 0,
        };

        const updatedPlayers = state.players.map((p, idx) =>
          idx === activeIndex ? updatedPlayer : p
        );

        newEvent = {
          id: `evt-${Date.now()}-bust`,
          timestamp: Date.now(),
          text: `${player.name} BUSTED on double ${num}! Lost all round points.`,
          type: 'bust',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        // Bust clears any pending flip three sequence
        const clearedFlipThree = null;

        // Check if round finished
        if (isRoundFinished(updatedPlayers)) {
          return finishRound({
            ...state,
            deck: remainingDeck,
            discardPile: bustDiscard,
            activeCard: drawnCard,
            players: updatedPlayers,
            flipThreeQueue: clearedFlipThree,
            eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
          });
        }

        const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, activeIndex);

        return {
          ...state,
          deck: remainingDeck,
          discardPile: bustDiscard,
          activeCard: drawnCard,
          players: updatedPlayers,
          activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : activeIndex,
          flipThreeQueue: clearedFlipThree,
          eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
        };
      }
    } else {
      // Safe Number Card!
      const newRoundCards = [...player.roundCards, drawnCard];
      const hasFlip7 = checkFlipSevenCondition(newRoundCards);

      if (hasFlip7) {
        // THE FLIP 7 JACKPOT WIN CONDITION!
        // Player gets +15 points bonus, round ends immediately, other active players bank current
        const flip7Player: Player = {
          ...player,
          roundCards: newRoundCards,
          hasFlipSevenBonus: true,
          status: 'banked',
          roundScore: calculateRoundPoints(newRoundCards, { hasFlipSevenBonus: true }).totalPoints,
          totalScore:
            player.totalScore +
            calculateRoundPoints(newRoundCards, { hasFlipSevenBonus: true }).totalPoints,
        };

        // All other currently active players bank their cards immediately
        const updatedPlayers = state.players.map((p, idx) => {
          if (idx === activeIndex) return flip7Player;
          if (p.status === 'active') {
            const pts = calculateRoundPoints(p.roundCards).totalPoints;
            return {
              ...p,
              status: 'banked' as const,
              roundScore: pts,
              totalScore: p.totalScore + pts,
            };
          }
          return p;
        });

        newEvent = {
          id: `evt-${Date.now()}-flip7`,
          timestamp: Date.now(),
          text: `JACKPOT! ${player.name} achieved FLIP 7 with 7 unique numbers! +15 Bonus points awarded!`,
          type: 'flip7',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        return finishRound({
          ...state,
          deck: remainingDeck,
          discardPile,
          activeCard: drawnCard,
          players: updatedPlayers,
          flipThreeQueue: null,
          pendingAction: null,
          eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
        });
      }

      // Normal safe number added
      const updatedPlayer: Player = {
        ...player,
        roundCards: newRoundCards,
        roundScore: calculateRoundPoints(newRoundCards).totalPoints,
      };

      const updatedPlayers = state.players.map((p, idx) =>
        idx === activeIndex ? updatedPlayer : p
      );

      newEvent = {
        id: `evt-${Date.now()}-num`,
        timestamp: Date.now(),
        text: `${player.name} drew ${drawnCard.label} (Current round potential: ${updatedPlayer.roundScore})`,
        type: 'flip',
        playerId: player.id,
        playerName: player.name,
        card: drawnCard,
      };

      let nextFlipThree = state.flipThreeQueue;
      if (nextFlipThree && nextFlipThree.targetPlayerId === player.id) {
        const cardsLeft = nextFlipThree.cardsLeft - 1;
        nextFlipThree = cardsLeft > 0 ? { ...nextFlipThree, cardsLeft } : null;
      }

      return {
        ...state,
        deck: remainingDeck,
        discardPile,
        activeCard: drawnCard,
        players: updatedPlayers,
        flipThreeQueue: nextFlipThree,
        eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
      };
    }
  }

  // 2. MODIFIER CARD (+1..+5, x2)
  if (drawnCard.type === 'modifier') {
    const newRoundCards = [...player.roundCards, drawnCard];
    const newScore = calculateRoundPoints(newRoundCards).totalPoints;
    const updatedPlayer: Player = {
      ...player,
      roundCards: newRoundCards,
      roundScore: newScore,
    };

    const updatedPlayers = state.players.map((p, idx) =>
      idx === activeIndex ? updatedPlayer : p
    );

    newEvent = {
      id: `evt-${Date.now()}-mod`,
      timestamp: Date.now(),
      text: `${player.name} drew modifier ${drawnCard.label}! Potential: ${newScore}`,
      type: 'flip',
      playerId: player.id,
      playerName: player.name,
      card: drawnCard,
    };

    let nextFlipThree = state.flipThreeQueue;
    if (nextFlipThree && nextFlipThree.targetPlayerId === player.id) {
      const cardsLeft = nextFlipThree.cardsLeft - 1;
      nextFlipThree = cardsLeft > 0 ? { ...nextFlipThree, cardsLeft } : null;
    }

    return {
      ...state,
      deck: remainingDeck,
      discardPile,
      activeCard: drawnCard,
      players: updatedPlayers,
      flipThreeQueue: nextFlipThree,
      eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
    };
  }

  // 3. ACTION CARDS (Second Chance, Freeze, Flip Three)
  if (drawnCard.type === 'action') {
    if (drawnCard.actionKind === 'second-chance') {
      if (!player.hasSecondChance) {
        // Player gains Second Chance shield!
        const newRoundCards = [...player.roundCards, drawnCard];
        const updatedPlayer: Player = {
          ...player,
          hasSecondChance: true,
          roundCards: newRoundCards,
        };

        const updatedPlayers = state.players.map((p, idx) =>
          idx === activeIndex ? updatedPlayer : p
        );

        newEvent = {
          id: `evt-${Date.now()}-sc`,
          timestamp: Date.now(),
          text: `${player.name} gained a Second Chance shield!`,
          type: 'flip',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        let nextFlipThree = state.flipThreeQueue;
        if (nextFlipThree && nextFlipThree.targetPlayerId === player.id) {
          const cardsLeft = nextFlipThree.cardsLeft - 1;
          nextFlipThree = cardsLeft > 0 ? { ...nextFlipThree, cardsLeft } : null;
        }

        return {
          ...state,
          deck: remainingDeck,
          discardPile,
          activeCard: drawnCard,
          players: updatedPlayers,
          flipThreeQueue: nextFlipThree,
          eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
        };
      } else {
        // Player already has Second Chance.
        // Rule: Must give to another active player without one, or discard if all have one.
        const otherActiveWithoutSC = state.players.filter(
          (p) => p.status === 'active' && !p.hasSecondChance && p.id !== player.id
        );

        if (otherActiveWithoutSC.length === 0) {
          // Discard
          newEvent = {
            id: `evt-${Date.now()}-sc-disc`,
            timestamp: Date.now(),
            text: `${player.name} drew another Second Chance, but all eligible players already have one. Discarded.`,
            type: 'info',
            playerId: player.id,
            playerName: player.name,
            card: drawnCard,
          };
          return {
            ...state,
            deck: remainingDeck,
            discardPile: [...discardPile, drawnCard],
            activeCard: drawnCard,
            eventFeed: [newEvent, ...state.eventFeed.slice(0, 49)],
          };
        } else {
          // Prompt active player to select target player to give Second Chance
          return {
            ...state,
            phase: 'action-target',
            deck: remainingDeck,
            activeCard: drawnCard,
            pendingAction: {
              kind: 'pass-second-chance',
              sourcePlayerId: player.id,
              card: drawnCard,
              validTargetIds: otherActiveWithoutSC.map((p) => p.id),
            },
            eventFeed: [
              {
                id: `evt-${Date.now()}-pass-sc`,
                timestamp: Date.now(),
                text: `${player.name} drew an extra Second Chance! Choose a player to give it to.`,
                type: 'info',
                playerId: player.id,
              },
              ...state.eventFeed.slice(0, 49),
            ],
          };
        }
      }
    }

    if (drawnCard.actionKind === 'freeze') {
      // Freeze can target ANY active player, including self
      const activePlayers = state.players.filter((p) => p.status === 'active');
      return {
        ...state,
        phase: 'action-target',
        deck: remainingDeck,
        activeCard: drawnCard,
        pendingAction: {
          kind: 'freeze',
          sourcePlayerId: player.id,
          card: drawnCard,
          validTargetIds: activePlayers.map((p) => p.id),
        },
        eventFeed: [
          {
            id: `evt-${Date.now()}-freeze-prompt`,
            timestamp: Date.now(),
            text: `${player.name} drew FREEZE! Choose any active player to freeze.`,
            type: 'freeze',
            playerId: player.id,
            card: drawnCard,
          },
          ...state.eventFeed.slice(0, 49),
        ],
      };
    }

    if (drawnCard.actionKind === 'flip-three') {
      // Flip Three targets ANY active player, including self
      const activePlayers = state.players.filter((p) => p.status === 'active');
      return {
        ...state,
        phase: 'action-target',
        deck: remainingDeck,
        activeCard: drawnCard,
        pendingAction: {
          kind: 'flip-three',
          sourcePlayerId: player.id,
          card: drawnCard,
          validTargetIds: activePlayers.map((p) => p.id),
        },
        eventFeed: [
          {
            id: `evt-${Date.now()}-f3-prompt`,
            timestamp: Date.now(),
            text: `${player.name} drew FLIP THREE! Choose a player who must flip 3 cards!`,
            type: 'flip3',
            playerId: player.id,
            card: drawnCard,
          },
          ...state.eventFeed.slice(0, 49),
        ],
      };
    }
  }

  return state;
}

/**
 * Resolves targeting for Action Cards (Freeze, Flip Three, Pass Second Chance)
 */
export function resolveActionTarget(state: GameState, targetPlayerId: string): GameState {
  if (!state.pendingAction) return state;

  const { kind, sourcePlayerId, card } = state.pendingAction;
  const sourcePlayer = state.players.find((p) => p.id === sourcePlayerId);
  const targetPlayer = state.players.find((p) => p.id === targetPlayerId);

  if (!targetPlayer) return state;

  const discardWithAction = [...state.discardPile, card];

  if (kind === 'pass-second-chance') {
    const updatedTarget: Player = {
      ...targetPlayer,
      hasSecondChance: true,
      roundCards: [...targetPlayer.roundCards, card],
    };
    const updatedPlayers = state.players.map((p) => (p.id === targetPlayerId ? updatedTarget : p));
    const passLog: GameEventLog = {
      id: `evt-${Date.now()}-passed-sc`,
      timestamp: Date.now(),
      text: `${sourcePlayer?.name || 'Player'} passed Second Chance to ${targetPlayer.name}!`,
      type: 'saved',
      playerId: targetPlayer.id,
      playerName: targetPlayer.name,
      card,
    };

    return {
      ...state,
      phase: 'playing',
      pendingAction: null,
      discardPile: state.discardPile, // card is held by player
      players: updatedPlayers,
      eventFeed: [passLog, ...state.eventFeed.slice(0, 49)],
    };
  }

  if (kind === 'freeze') {
    // Target player immediately banks and freezes
    const points = calculateRoundPoints(targetPlayer.roundCards).totalPoints;
    const frozenPlayer: Player = {
      ...targetPlayer,
      status: 'frozen',
      roundScore: points,
      totalScore: targetPlayer.totalScore + points,
    };

    const updatedPlayers = state.players.map((p) => (p.id === targetPlayerId ? frozenPlayer : p));

    const freezeLog: GameEventLog = {
      id: `evt-${Date.now()}-frozen`,
      timestamp: Date.now(),
      text: `${targetPlayer.name} was FROZEN by ${sourcePlayer?.name || 'Player'}! Banked ${points} pts.`,
      type: 'freeze',
      playerId: targetPlayer.id,
      playerName: targetPlayer.name,
      card,
    };

    if (isRoundFinished(updatedPlayers)) {
      return finishRound({
        ...state,
        phase: 'playing',
        pendingAction: null,
        discardPile: discardWithAction,
        players: updatedPlayers,
        eventFeed: [freezeLog, ...state.eventFeed.slice(0, 49)],
      });
    }

    const nextIndex = getNextActivePlayerIndex(updatedPlayers, state.activePlayerIndex);

    return {
      ...state,
      phase: 'playing',
      pendingAction: null,
      discardPile: discardWithAction,
      players: updatedPlayers,
      activePlayerIndex: nextIndex !== -1 ? nextIndex : state.activePlayerIndex,
      eventFeed: [freezeLog, ...state.eventFeed.slice(0, 49)],
    };
  }

  if (kind === 'flip-three') {
    const targetIdx = state.players.findIndex((p) => p.id === targetPlayerId);
    const flipLog: GameEventLog = {
      id: `evt-${Date.now()}-f3-start`,
      timestamp: Date.now(),
      text: `${targetPlayer.name} is forced to FLIP THREE CARDS by ${sourcePlayer?.name || 'Player'}!`,
      type: 'flip3',
      playerId: targetPlayer.id,
      playerName: targetPlayer.name,
      card,
    };

    return {
      ...state,
      phase: 'playing',
      pendingAction: null,
      discardPile: discardWithAction,
      activePlayerIndex: targetIdx !== -1 ? targetIdx : state.activePlayerIndex,
      flipThreeQueue: {
        targetPlayerId,
        cardsLeft: 3,
      },
      eventFeed: [flipLog, ...state.eventFeed.slice(0, 49)],
    };
  }

  return state;
}

/**
 * Concludes a round, records history, and checks for match victory
 */
export function finishRound(state: GameState): GameState {
  const roundWinners = [...state.players].sort((a, b) => b.roundScore - a.roundScore);
  const highestRoundScorer = roundWinners[0];

  const historyEntry: RoundHistoryEntry = {
    roundNumber: state.round,
    winnerPlayerId: highestRoundScorer?.id,
    winnerName: highestRoundScorer?.name,
    flipSevenTriggeredBy: state.players.find((p) => p.hasFlipSevenBonus)?.name,
    scores: state.players.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      roundPoints: p.roundScore,
      totalAfterRound: p.totalScore,
      status: p.status === 'active' ? 'banked' : p.status,
    })),
  };

  // Check if any player has met or exceeded the target score (default 200)
  const playersOverTarget = state.players.filter((p) => p.totalScore >= state.targetScore);
  let overallWinner: Player | null = null;
  let isGameOver = false;

  if (playersOverTarget.length > 0) {
    // Highest total score wins
    const sorted = [...playersOverTarget].sort((a, b) => b.totalScore - a.totalScore);
    overallWinner = sorted[0];
    isGameOver = true;
  }

  const endLog: GameEventLog = {
    id: `evt-${Date.now()}-endround`,
    timestamp: Date.now(),
    text: isGameOver
      ? `MATCH OVER! ${overallWinner?.name} won the match with ${overallWinner?.totalScore} points!`
      : `Round ${state.round} concluded. Highest scorer: ${highestRoundScorer?.name} (+${highestRoundScorer?.roundScore} pts).`,
    type: isGameOver ? 'win' : 'info',
  };

  return {
    ...state,
    phase: isGameOver ? 'game-over' : 'round-summary',
    winner: overallWinner,
    roundHistory: [historyEntry, ...state.roundHistory],
    eventFeed: [endLog, ...state.eventFeed.slice(0, 49)],
  };
}
