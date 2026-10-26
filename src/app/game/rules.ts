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
  // If this action was queued from a Flip Three or during initial deal
  isFromQueuedAction?: boolean;
  remainingQueuedActions?: { card: Card; drawerId: string }[];
}

export interface ResumeContext {
  stage: 'initial-deal' | 'turns';
  returnPlayerIndex: number;
  initialDealQueue: string[]; // remaining player IDs waiting for initial card
}

export interface FlipThreeState {
  targetPlayerId: string;
  cardsLeft: number;
  queuedActions: { card: Card; drawerId: string }[];
  returnContext: ResumeContext;
}

export interface GameState {
  phase: 'setup' | 'playing' | 'action-target' | 'round-summary' | 'game-over';
  stage: 'initial-deal' | 'turns';
  round: number;
  targetScore: number;
  players: Player[];
  dealerIndex: number;
  activePlayerIndex: number;
  deck: Card[];
  discardPile: Card[];
  activeCard: Card | null;
  // Initial deal tracking:
  initialDealQueue: string[]; // player IDs waiting for their 1st card in turn order
  currentDealingPlayerId: string | null;
  // Action targeting and Flip 3 queue:
  pendingAction: ActionTargetPrompt | null;
  resumeContext: ResumeContext | null;
  flipThreeQueue: FlipThreeState | null;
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
    stage: 'initial-deal',
    round: 1,
    targetScore,
    players,
    dealerIndex: 0,
    activePlayerIndex: 0,
    deck: [],
    discardPile: [],
    activeCard: null,
    initialDealQueue: [],
    currentDealingPlayerId: null,
    pendingAction: null,
    resumeContext: null,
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
 * Ensures deck has enough cards to draw. If deck is completely empty (deck.length === 0),
 * reshuffles ONLY the discardPile to form the new draw deck.
 * Does NOT touch cards in front of players (active, banked, frozen, or busted).
 */
export function ensureDeckAvailability(deck: Card[], discardPile: Card[]): { deck: Card[]; discardPile: Card[] } {
  if (deck.length > 0) {
    return { deck, discardPile };
  }

  if (discardPile.length === 0) {
    // Both deck and discard empty: emergency fallback to new deck
    const newDeck = shuffleDeck(createOfficialDeck());
    return { deck: newDeck, discardPile: [] };
  }

  // Reshuffle discard pile into new deck
  const reshuffled = shuffleDeck([...discardPile]);
  return {
    deck: reshuffled,
    discardPile: [],
  };
}

/**
 * Starts a brand new round:
 * 1. Collects all cards in front of all players from previous round into discardPile.
 * 2. Resets player hands, second chance, status to active.
 * 3. Rotates dealerIndex one seat to left (for Round > 1).
 * 4. Carries remaining deck and discardPile into next round (does NOT reshuffle unless deck.length === 0).
 * 5. Sets up Initial Deal starting from dealerIndex clockwise.
 */
export function startNewRound(state: GameState): GameState {
  // Collect all cards currently in front of all players into discardPile
  const allCardsInFrontOfPlayers = state.players.flatMap((p) => p.roundCards);
  let discardPile = [...state.discardPile, ...allCardsInFrontOfPlayers];

  // Rotate dealer for Round > 1
  const dealerIndex = state.round === 1 ? 0 : (state.dealerIndex + 1) % state.players.length;

  let deck = state.deck;
  // If deck is completely empty, reshuffle discard pile now
  if (deck.length === 0) {
    if (discardPile.length > 0) {
      deck = shuffleDeck(discardPile);
      discardPile = [];
    } else {
      deck = shuffleDeck(createOfficialDeck());
      discardPile = [];
    }
  }

  const resetPlayers: Player[] = state.players.map((p) => ({
    ...p,
    roundCards: [],
    hasSecondChance: false,
    status: 'active',
    roundScore: 0,
    hasFlipSevenBonus: false,
  }));

  // Setup Initial Deal queue: starting with Dealer, clockwise around the table
  const count = resetPlayers.length;
  const initialDealQueue: string[] = [];
  for (let i = 0; i < count; i++) {
    const idx = (dealerIndex + i) % count;
    initialDealQueue.push(resetPlayers[idx].id);
  }

  const firstDealingPlayerId = initialDealQueue[0];
  const firstDealingIndex = resetPlayers.findIndex((p) => p.id === firstDealingPlayerId);

  const startLog: GameEventLog = {
    id: `evt-${Date.now()}-r${state.round}`,
    timestamp: Date.now(),
    text: `Round ${state.round} started. Dealer: ${resetPlayers[dealerIndex].name}. Initial deal begun.`,
    type: 'info',
  };

  return {
    ...state,
    phase: 'playing',
    stage: 'initial-deal',
    players: resetPlayers,
    dealerIndex,
    activePlayerIndex: firstDealingIndex !== -1 ? firstDealingIndex : 0,
    deck,
    discardPile,
    activeCard: null,
    initialDealQueue,
    currentDealingPlayerId: firstDealingPlayerId,
    pendingAction: null,
    resumeContext: null,
    flipThreeQueue: null,
    eventFeed: [startLog, ...state.eventFeed.slice(0, 49)],
  };
}

/**
 * Finds the next player whose status is 'active' in clockwise order
 */
export function getNextActivePlayerIndex(players: Player[], currentIndex: number): number {
  const count = players.length;
  for (let i = 1; i <= count; i++) {
    const nextIdx = (currentIndex + i) % count;
    if (players[nextIdx].status === 'active') {
      return nextIdx;
    }
  }
  return -1;
}

/**
 * Checks if the round is finished (no active players remaining)
 */
export function isRoundFinished(players: Player[]): boolean {
  return players.every((p) => p.status !== 'active');
}

/**
 * Checks if active player can Stay:
 * Per Official Flip 7 rules (page 4): "You may 'Stay' as long as you have a card in front of you."
 * Cannot stay if currently in initial deal, forced in Flip Three, or currently have 0 cards!
 */
export function canPlayerStay(state: GameState): boolean {
  if (state.phase !== 'playing') return false;
  if (state.stage === 'initial-deal') return false;
  if (state.flipThreeQueue) return false;
  if (state.pendingAction) return false;

  const player = state.players[state.activePlayerIndex];
  if (!player || player.status !== 'active') return false;

  // Must have at least 1 card in front of them
  return player.roundCards.length > 0;
}

/**
 * Bank / Stay action for active player
 */
export function executeStay(state: GameState): GameState {
  if (!canPlayerStay(state)) {
    return state;
  }

  const activePlayer = state.players[state.activePlayerIndex];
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
 * Execute Flip / Hit action:
 * - If in stage 'initial-deal': deals 1 initial card to current dealing player, resolving actions or advancing queue.
 * - If in stage 'turns': active player takes 1 voluntary hit.
 * - If in flipThreeQueue: executes 1 forced flip for the flip-three target.
 */
export function executeHit(state: GameState): GameState {
  if (state.phase !== 'playing' || state.pendingAction) {
    return state;
  }

  // 1. Check if we are currently executing a forced Flip Three
  if (state.flipThreeQueue) {
    return executeFlipThreeCard(state);
  }

  // 2. Check if we are in Initial Deal
  if (state.stage === 'initial-deal') {
    return executeInitialDealStep(state);
  }

  // 3. Voluntary Hit during Turn Loop
  return executeVoluntaryHit(state);
}

/**
 * Executes one step of the Initial Deal
 */
function executeInitialDealStep(state: GameState): GameState {
  if (state.initialDealQueue.length === 0) {
    // Initial deal already finished, switch to turns
    return transitionToTurnsStage(state);
  }

  const targetPlayerId = state.initialDealQueue[0];
  const targetIndex = state.players.findIndex((p) => p.id === targetPlayerId);
  const targetPlayer = state.players[targetIndex];

  if (!targetPlayer) {
    const remainingQueue = state.initialDealQueue.slice(1);
    return advanceInitialDealQueue({ ...state, initialDealQueue: remainingQueue });
  }

  // If player was already eliminated (e.g. busted or frozen by prior action in initial deal)
  if (targetPlayer.status !== 'active') {
    const remainingQueue = state.initialDealQueue.slice(1);
    return advanceInitialDealQueue({ ...state, initialDealQueue: remainingQueue });
  }

  // Ensure deck has cards
  const { deck, discardPile } = ensureDeckAvailability(state.deck, state.discardPile);
  const drawnCard = deck[0];
  const remainingDeck = deck.slice(1);

  // 1. ACTION CARD IN INITIAL DEAL
  if (drawnCard.type === 'action') {
    return handleActionCardDraw(
      state,
      targetPlayer,
      targetIndex,
      drawnCard,
      remainingDeck,
      discardPile,
      true // isInitialDeal
    );
  }

  // 2. NUMBER OR MODIFIER CARD IN INITIAL DEAL
  let updatedPlayer: Player;
  if (drawnCard.type === 'number') {
    const newRoundCards = [...targetPlayer.roundCards, drawnCard];
    updatedPlayer = {
      ...targetPlayer,
      roundCards: newRoundCards,
      roundScore: calculateRoundPoints(newRoundCards).totalPoints,
    };
  } else {
    // Modifier
    const newRoundCards = [...targetPlayer.roundCards, drawnCard];
    updatedPlayer = {
      ...targetPlayer,
      roundCards: newRoundCards,
      roundScore: calculateRoundPoints(newRoundCards).totalPoints,
    };
  }

  const updatedPlayers = state.players.map((p, idx) => (idx === targetIndex ? updatedPlayer : p));
  const remainingQueue = state.initialDealQueue.slice(1);

  const dealLog: GameEventLog = {
    id: `evt-${Date.now()}-deal`,
    timestamp: Date.now(),
    text: `${targetPlayer.name} dealt initial card ${drawnCard.label}.`,
    type: 'flip',
    playerId: targetPlayer.id,
    playerName: targetPlayer.name,
    card: drawnCard,
  };

  const nextState: GameState = {
    ...state,
    deck: remainingDeck,
    discardPile,
    activeCard: drawnCard,
    players: updatedPlayers,
    initialDealQueue: remainingQueue,
    eventFeed: [dealLog, ...state.eventFeed.slice(0, 49)],
  };

  return advanceInitialDealQueue(nextState);
}

/**
 * Advances the initial deal queue to the next player, or transitions to turns if done
 */
function advanceInitialDealQueue(state: GameState): GameState {
  if (state.initialDealQueue.length === 0) {
    return transitionToTurnsStage(state);
  }

  const nextPlayerId = state.initialDealQueue[0];
  const nextIdx = state.players.findIndex((p) => p.id === nextPlayerId);

  return {
    ...state,
    currentDealingPlayerId: nextPlayerId,
    activePlayerIndex: nextIdx !== -1 ? nextIdx : state.activePlayerIndex,
  };
}

/**
 * Transitions from Stage A (Initial Deal) to Stage B (Turns).
 * Turn starts with the player to the left of the dealer (dealerIndex + 1), or first active player.
 */
function transitionToTurnsStage(state: GameState): GameState {
  // If round ended during initial deal (e.g. all busted or Flip 7)
  if (isRoundFinished(state.players)) {
    return finishRound(state);
  }

  const count = state.players.length;
  let firstTurnIdx = (state.dealerIndex + 1) % count;
  if (state.players[firstTurnIdx].status !== 'active') {
    firstTurnIdx = getNextActivePlayerIndex(state.players, state.dealerIndex);
  }

  const turnLog: GameEventLog = {
    id: `evt-${Date.now()}-turnstart`,
    timestamp: Date.now(),
    text: `Initial deal complete! Turn loop begins with ${state.players[firstTurnIdx].name}.`,
    type: 'info',
  };

  return {
    ...state,
    stage: 'turns',
    activePlayerIndex: firstTurnIdx,
    initialDealQueue: [],
    currentDealingPlayerId: null,
    eventFeed: [turnLog, ...state.eventFeed.slice(0, 49)],
  };
}

/**
 * Executes a voluntary Hit on an active player's turn (Stage B)
 */
function executeVoluntaryHit(state: GameState): GameState {
  const activeIndex = state.activePlayerIndex;
  const player = state.players[activeIndex];
  if (!player || player.status !== 'active') {
    return state;
  }

  const { deck, discardPile } = ensureDeckAvailability(state.deck, state.discardPile);
  const drawnCard = deck[0];
  const remainingDeck = deck.slice(1);

  // 1. ACTION CARD
  if (drawnCard.type === 'action') {
    return handleActionCardDraw(
      state,
      player,
      activeIndex,
      drawnCard,
      remainingDeck,
      discardPile,
      false // isInitialDeal
    );
  }

  // 2. NUMBER CARD
  if (drawnCard.type === 'number') {
    const num = drawnCard.numberValue as number;
    const hasDuplicate = player.roundCards.some(
      (c) => c.type === 'number' && c.numberValue === num
    );

    if (hasDuplicate) {
      // DUPLICATE NUMBER DRAWN!
      if (player.hasSecondChance) {
        // SECOND CHANCE SAVES THE PLAYER!
        // Discard Second Chance and duplicate card to discardPile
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

        const saveLog: GameEventLog = {
          id: `evt-${Date.now()}-save`,
          timestamp: Date.now(),
          text: `${player.name} drew duplicate ${num}, but Second Chance shield saved them! Duplicate discarded.`,
          type: 'saved',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        // Advance to next active player
        const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, activeIndex);

        return {
          ...state,
          deck: remainingDeck,
          discardPile: newDiscard,
          activeCard: drawnCard,
          players: updatedPlayers,
          activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : activeIndex,
          eventFeed: [saveLog, ...state.eventFeed.slice(0, 49)],
        };
      } else {
        // BUST!
        // Per Page 12 / Spec Section 4: Keep player's cards in front of them until round ends!
        const updatedPlayer: Player = {
          ...player,
          status: 'busted',
          roundCards: [...player.roundCards, drawnCard], // retain cards in front of player
          roundScore: 0,
        };

        const updatedPlayers = state.players.map((p, idx) =>
          idx === activeIndex ? updatedPlayer : p
        );

        const bustLog: GameEventLog = {
          id: `evt-${Date.now()}-bust`,
          timestamp: Date.now(),
          text: `${player.name} BUSTED on duplicate ${num}! Lost all round points.`,
          type: 'bust',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        if (isRoundFinished(updatedPlayers)) {
          return finishRound({
            ...state,
            deck: remainingDeck,
            discardPile,
            activeCard: drawnCard,
            players: updatedPlayers,
            eventFeed: [bustLog, ...state.eventFeed.slice(0, 49)],
          });
        }

        const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, activeIndex);

        return {
          ...state,
          deck: remainingDeck,
          discardPile,
          activeCard: drawnCard,
          players: updatedPlayers,
          activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : activeIndex,
          eventFeed: [bustLog, ...state.eventFeed.slice(0, 49)],
        };
      }
    } else {
      // Safe Number Card!
      const newRoundCards = [...player.roundCards, drawnCard];
      const hasFlip7 = checkFlipSevenCondition(newRoundCards);

      if (hasFlip7) {
        // FLIP 7 JACKPOT WIN CONDITION!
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

        // All other currently active players immediately bank their current hands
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

        const flip7Log: GameEventLog = {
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
          pendingAction: null,
          flipThreeQueue: null,
          eventFeed: [flip7Log, ...state.eventFeed.slice(0, 49)],
        });
      }

      const updatedPlayer: Player = {
        ...player,
        roundCards: newRoundCards,
        roundScore: calculateRoundPoints(newRoundCards).totalPoints,
      };

      const updatedPlayers = state.players.map((p, idx) =>
        idx === activeIndex ? updatedPlayer : p
      );

      const numLog: GameEventLog = {
        id: `evt-${Date.now()}-num`,
        timestamp: Date.now(),
        text: `${player.name} drew ${drawnCard.label} (Round potential: ${updatedPlayer.roundScore} pts).`,
        type: 'flip',
        playerId: player.id,
        playerName: player.name,
        card: drawnCard,
      };

      // Turn advances to next active player!
      const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, activeIndex);

      return {
        ...state,
        deck: remainingDeck,
        discardPile,
        activeCard: drawnCard,
        players: updatedPlayers,
        activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : activeIndex,
        eventFeed: [numLog, ...state.eventFeed.slice(0, 49)],
      };
    }
  }

  // 3. MODIFIER CARD (+2..+10, x2)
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

    const modLog: GameEventLog = {
      id: `evt-${Date.now()}-mod`,
      timestamp: Date.now(),
      text: `${player.name} drew modifier ${drawnCard.label}! Round potential: ${newScore} pts.`,
      type: 'flip',
      playerId: player.id,
      playerName: player.name,
      card: drawnCard,
    };

    // Turn advances to next active player!
    const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, activeIndex);

    return {
      ...state,
      deck: remainingDeck,
      discardPile,
      activeCard: drawnCard,
      players: updatedPlayers,
      activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : activeIndex,
      eventFeed: [modLog, ...state.eventFeed.slice(0, 49)],
    };
  }

  return state;
}

/**
 * Handles drawing an Action Card (Second Chance, Freeze, Flip Three)
 * for either Initial Deal or Turn loop.
 */
function handleActionCardDraw(
  state: GameState,
  player: Player,
  playerIndex: number,
  drawnCard: Card,
  remainingDeck: Card[],
  discardPile: Card[],
  isInitialDeal: boolean
): GameState {
  const resumeContext: ResumeContext = {
    stage: isInitialDeal ? 'initial-deal' : 'turns',
    returnPlayerIndex: playerIndex,
    initialDealQueue: isInitialDeal ? state.initialDealQueue.slice(1) : [],
  };

  if (drawnCard.actionKind === 'second-chance') {
    if (!player.hasSecondChance) {
      // Player gains Second Chance shield
      const newRoundCards = [...player.roundCards, drawnCard];
      const updatedPlayer: Player = {
        ...player,
        hasSecondChance: true,
        roundCards: newRoundCards,
      };

      const updatedPlayers = state.players.map((p, idx) =>
        idx === playerIndex ? updatedPlayer : p
      );

      const scLog: GameEventLog = {
        id: `evt-${Date.now()}-sc`,
        timestamp: Date.now(),
        text: `${player.name} gained a Second Chance shield!`,
        type: 'saved',
        playerId: player.id,
        playerName: player.name,
        card: drawnCard,
      };

      if (isInitialDeal) {
        const nextState = {
          ...state,
          deck: remainingDeck,
          discardPile,
          activeCard: drawnCard,
          players: updatedPlayers,
          initialDealQueue: resumeContext.initialDealQueue,
          eventFeed: [scLog, ...state.eventFeed.slice(0, 49)],
        };
        return advanceInitialDealQueue(nextState);
      } else {
        const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, playerIndex);
        return {
          ...state,
          deck: remainingDeck,
          discardPile,
          activeCard: drawnCard,
          players: updatedPlayers,
          activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : playerIndex,
          eventFeed: [scLog, ...state.eventFeed.slice(0, 49)],
        };
      }
    } else {
      // Player already has Second Chance!
      // Must give to another active player without one, or discard if all have one
      const otherActiveWithoutSC = state.players.filter(
        (p) => p.status === 'active' && !p.hasSecondChance && p.id !== player.id
      );

      if (otherActiveWithoutSC.length === 0) {
        // Discard
        const discLog: GameEventLog = {
          id: `evt-${Date.now()}-sc-disc`,
          timestamp: Date.now(),
          text: `${player.name} drew extra Second Chance, but all active players already have one. Discarded.`,
          type: 'info',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        if (isInitialDeal) {
          const nextState = {
            ...state,
            deck: remainingDeck,
            discardPile: [...discardPile, drawnCard],
            activeCard: drawnCard,
            initialDealQueue: resumeContext.initialDealQueue,
            eventFeed: [discLog, ...state.eventFeed.slice(0, 49)],
          };
          return advanceInitialDealQueue(nextState);
        } else {
          const nextActiveIdx = getNextActivePlayerIndex(state.players, playerIndex);
          return {
            ...state,
            deck: remainingDeck,
            discardPile: [...discardPile, drawnCard],
            activeCard: drawnCard,
            activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : playerIndex,
            eventFeed: [discLog, ...state.eventFeed.slice(0, 49)],
          };
        }
      } else {
        // Prompt player to choose recipient
        return {
          ...state,
          phase: 'action-target',
          deck: remainingDeck,
          activeCard: drawnCard,
          resumeContext,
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
              text: `${player.name} drew an extra Second Chance! Choose an active player to receive it.`,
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
      resumeContext,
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
      resumeContext,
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

  return state;
}

/**
 * Resolves Action Card targeting (Freeze, Flip Three, Pass Second Chance)
 */
export function resolveActionTarget(state: GameState, targetPlayerId: string): GameState {
  if (!state.pendingAction) return state;

  const { kind, sourcePlayerId, card } = state.pendingAction;
  const sourcePlayer = state.players.find((p) => p.id === sourcePlayerId);
  const targetPlayer = state.players.find((p) => p.id === targetPlayerId);

  if (!targetPlayer) return state;

  const resumeContext = state.resumeContext;

  // 1. PASS SECOND CHANCE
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
      text: `${sourcePlayer?.name || 'Player'} passed Second Chance shield to ${targetPlayer.name}!`,
      type: 'saved',
      playerId: targetPlayer.id,
      playerName: targetPlayer.name,
      card,
    };

    const nextState: GameState = {
      ...state,
      phase: 'playing',
      pendingAction: null,
      resumeContext: null,
      players: updatedPlayers,
      eventFeed: [passLog, ...state.eventFeed.slice(0, 49)],
    };

    if (resumeContext?.stage === 'initial-deal') {
      return advanceInitialDealQueue({
        ...nextState,
        initialDealQueue: resumeContext.initialDealQueue,
      });
    } else {
      const returnIdx = resumeContext?.returnPlayerIndex ?? state.activePlayerIndex;
      const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, returnIdx);
      return {
        ...nextState,
        activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : returnIdx,
      };
    }
  }

  // 2. FREEZE
  if (kind === 'freeze') {
    const points = calculateRoundPoints(targetPlayer.roundCards).totalPoints;
    const frozenPlayer: Player = {
      ...targetPlayer,
      status: 'frozen',
      roundScore: points,
      totalScore: targetPlayer.totalScore + points,
    };

    const updatedPlayers = state.players.map((p) => (p.id === targetPlayerId ? frozenPlayer : p));
    const discardWithAction = [...state.discardPile, card];

    const freezeLog: GameEventLog = {
      id: `evt-${Date.now()}-frozen`,
      timestamp: Date.now(),
      text: `${targetPlayer.name} was FROZEN by ${sourcePlayer?.name || 'Player'}! Banked ${points} pts and is out of the round.`,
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
        resumeContext: null,
        discardPile: discardWithAction,
        players: updatedPlayers,
        eventFeed: [freezeLog, ...state.eventFeed.slice(0, 49)],
      });
    }

    const nextState: GameState = {
      ...state,
      phase: 'playing',
      pendingAction: null,
      resumeContext: null,
      discardPile: discardWithAction,
      players: updatedPlayers,
      eventFeed: [freezeLog, ...state.eventFeed.slice(0, 49)],
    };

    const nextQueued = state.pendingAction.remainingQueuedActions;
    if (nextQueued && nextQueued.length > 0) {
      const nextAction = nextQueued[0];
      const remainingQueued = nextQueued.slice(1);
      const activeAfterFreeze = updatedPlayers.filter((p) => p.status === 'active');
      if (activeAfterFreeze.length > 0) {
        return {
          ...nextState,
          phase: 'action-target',
          activeCard: nextAction.card,
          resumeContext,
          pendingAction: {
            kind: nextAction.card.actionKind === 'freeze' ? 'freeze' : 'flip-three',
            sourcePlayerId: nextAction.drawerId,
            card: nextAction.card,
            validTargetIds: activeAfterFreeze.map((p) => p.id),
            isFromQueuedAction: true,
            remainingQueuedActions: remainingQueued,
          },
        };
      }
    }

    if (resumeContext?.stage === 'initial-deal') {
      return advanceInitialDealQueue({
        ...nextState,
        initialDealQueue: resumeContext.initialDealQueue,
      });
    } else {
      const returnIdx = resumeContext?.returnPlayerIndex ?? state.activePlayerIndex;
      const nextActiveIdx = getNextActivePlayerIndex(updatedPlayers, returnIdx);
      return {
        ...nextState,
        activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : returnIdx,
      };
    }
  }

  // 3. FLIP THREE
  if (kind === 'flip-three') {
    const targetIdx = state.players.findIndex((p) => p.id === targetPlayerId);
    const discardWithAction = [...state.discardPile, card];

    const f3StartLog: GameEventLog = {
      id: `evt-${Date.now()}-f3-start`,
      timestamp: Date.now(),
      text: `${targetPlayer.name} is forced to FLIP THREE CARDS by ${sourcePlayer?.name || 'Player'}!`,
      type: 'flip3',
      playerId: targetPlayer.id,
      playerName: targetPlayer.name,
      card,
    };

    const context: ResumeContext = resumeContext || {
      stage: state.stage,
      returnPlayerIndex: state.activePlayerIndex,
      initialDealQueue: state.initialDealQueue,
    };

    return {
      ...state,
      phase: 'playing',
      pendingAction: null,
      resumeContext: null,
      discardPile: discardWithAction,
      activePlayerIndex: targetIdx !== -1 ? targetIdx : state.activePlayerIndex,
      flipThreeQueue: {
        targetPlayerId,
        cardsLeft: 3,
        queuedActions: [],
        returnContext: context,
      },
      eventFeed: [f3StartLog, ...state.eventFeed.slice(0, 49)],
    };
  }

  return state;
}

/**
 * Executes 1 card flip within a forced Flip Three sequence.
 * Per Official Flip 7 rules (Pages 6-7):
 * - Target player draws 3 cards one-by-one.
 * - ALL cards (Number, Modifier, Action) count toward the 3 cards.
 * - If target player busts or hits Flip 7, stops immediately!
 * - If Second Chance drawn: kept if doesn't have one; passed/discarded if already has one.
 * - If Freeze or Flip Three drawn during Flip Three: queued into queuedActions, resolved AFTER all 3 cards finish.
 *   (If player busts before finishing the 3 cards, queued actions are discarded without resolving).
 */
function executeFlipThreeCard(state: GameState): GameState {
  const f3 = state.flipThreeQueue;
  if (!f3) return state;

  const targetIdx = state.players.findIndex((p) => p.id === f3.targetPlayerId);
  const player = state.players[targetIdx];
  if (!player || player.status !== 'active') {
    // Player not active: abort Flip 3 and resume
    return resumeAfterFlipThree(state, f3.returnContext);
  }

  const { deck, discardPile } = ensureDeckAvailability(state.deck, state.discardPile);
  const drawnCard = deck[0];
  const remainingDeck = deck.slice(1);
  const cardsLeftAfterThis = f3.cardsLeft - 1;

  // 1. NESTED FREEZE OR FLIP THREE ACTION CARD DRAWN DURING FLIP THREE
  if (
    drawnCard.type === 'action' &&
    (drawnCard.actionKind === 'freeze' || drawnCard.actionKind === 'flip-three')
  ) {
    const nextQueuedActions = [
      ...f3.queuedActions,
      { card: drawnCard, drawerId: player.id },
    ];

    const f3ActionLog: GameEventLog = {
      id: `evt-${Date.now()}-f3-queued-act`,
      timestamp: Date.now(),
      text: `${player.name} drew ${drawnCard.label} during Flip Three (${3 - cardsLeftAfterThis}/3)! Queued for resolution after 3 cards.`,
      type: drawnCard.actionKind === 'freeze' ? 'freeze' : 'flip3',
      playerId: player.id,
      playerName: player.name,
      card: drawnCard,
    };

    const nextF3State: FlipThreeState = {
      ...f3,
      cardsLeft: cardsLeftAfterThis,
      queuedActions: nextQueuedActions,
    };

    const intermediateState: GameState = {
      ...state,
      deck: remainingDeck,
      discardPile,
      activeCard: drawnCard,
      flipThreeQueue: nextF3State,
      eventFeed: [f3ActionLog, ...state.eventFeed.slice(0, 49)],
    };

    if (cardsLeftAfterThis <= 0) {
      return completeFlipThreeSequence(intermediateState);
    }
    return intermediateState;
  }

  // 2. SECOND CHANCE DRAWN DURING FLIP THREE
  if (drawnCard.type === 'action' && drawnCard.actionKind === 'second-chance') {
    let updatedPlayer = player;
    let newDiscard = discardPile;
    let scLogText = '';

    if (!player.hasSecondChance) {
      updatedPlayer = {
        ...player,
        hasSecondChance: true,
        roundCards: [...player.roundCards, drawnCard],
      };
      scLogText = `${player.name} drew Second Chance during Flip Three (${3 - cardsLeftAfterThis}/3)! Shield is now active.`;
    } else {
      // Player already has Second Chance.
      // Pass to another active player if any, or discard
      const otherActiveWithoutSC = state.players.filter(
        (p) => p.status === 'active' && !p.hasSecondChance && p.id !== player.id
      );
      if (otherActiveWithoutSC.length > 0) {
        // Automatically pass to first available or pause? In Flip Three sequence, pass to first eligible teammate
        const recipient = otherActiveWithoutSC[0];
        const updatedRecipient: Player = {
          ...recipient,
          hasSecondChance: true,
          roundCards: [...recipient.roundCards, drawnCard],
        };
        const updatedPlayers = state.players.map((p) =>
          p.id === recipient.id ? updatedRecipient : p
        );
        scLogText = `${player.name} drew extra Second Chance during Flip Three (${3 - cardsLeftAfterThis}/3)! Passed to ${recipient.name}.`;
        const nextState: GameState = {
          ...state,
          deck: remainingDeck,
          discardPile,
          activeCard: drawnCard,
          players: updatedPlayers,
          flipThreeQueue: {
            ...f3,
            cardsLeft: cardsLeftAfterThis,
          },
          eventFeed: [
            {
              id: `evt-${Date.now()}-f3-sc-pass`,
              timestamp: Date.now(),
              text: scLogText,
              type: 'saved',
              playerId: player.id,
              card: drawnCard,
            },
            ...state.eventFeed.slice(0, 49),
          ],
        };

        if (cardsLeftAfterThis <= 0) {
          return completeFlipThreeSequence(nextState);
        }
        return nextState;
      } else {
        newDiscard = [...discardPile, drawnCard];
        scLogText = `${player.name} drew extra Second Chance during Flip Three (${3 - cardsLeftAfterThis}/3)! Discarded.`;
      }
    }

    const updatedPlayers = state.players.map((p, idx) => (idx === targetIdx ? updatedPlayer : p));
    const scLog: GameEventLog = {
      id: `evt-${Date.now()}-f3-sc`,
      timestamp: Date.now(),
      text: scLogText,
      type: 'saved',
      playerId: player.id,
      card: drawnCard,
    };

    const nextState: GameState = {
      ...state,
      deck: remainingDeck,
      discardPile: newDiscard,
      activeCard: drawnCard,
      players: updatedPlayers,
      flipThreeQueue: {
        ...f3,
        cardsLeft: cardsLeftAfterThis,
      },
      eventFeed: [scLog, ...state.eventFeed.slice(0, 49)],
    };

    if (cardsLeftAfterThis <= 0) {
      return completeFlipThreeSequence(nextState);
    }
    return nextState;
  }

  // 3. MODIFIER CARD DRAWN DURING FLIP THREE
  if (drawnCard.type === 'modifier') {
    const newRoundCards = [...player.roundCards, drawnCard];
    const newScore = calculateRoundPoints(newRoundCards).totalPoints;
    const updatedPlayer: Player = {
      ...player,
      roundCards: newRoundCards,
      roundScore: newScore,
    };

    const updatedPlayers = state.players.map((p, idx) => (idx === targetIdx ? updatedPlayer : p));
    const modLog: GameEventLog = {
      id: `evt-${Date.now()}-f3-mod`,
      timestamp: Date.now(),
      text: `${player.name} drew modifier ${drawnCard.label} on Flip Three (${3 - cardsLeftAfterThis}/3)! Round potential: ${newScore} pts.`,
      type: 'flip',
      playerId: player.id,
      playerName: player.name,
      card: drawnCard,
    };

    const nextState: GameState = {
      ...state,
      deck: remainingDeck,
      discardPile,
      activeCard: drawnCard,
      players: updatedPlayers,
      flipThreeQueue: {
        ...f3,
        cardsLeft: cardsLeftAfterThis,
      },
      eventFeed: [modLog, ...state.eventFeed.slice(0, 49)],
    };

    if (cardsLeftAfterThis <= 0) {
      return completeFlipThreeSequence(nextState);
    }
    return nextState;
  }

  // 4. NUMBER CARD DRAWN DURING FLIP THREE
  if (drawnCard.type === 'number') {
    const num = drawnCard.numberValue as number;
    const hasDuplicate = player.roundCards.some(
      (c) => c.type === 'number' && c.numberValue === num
    );

    if (hasDuplicate) {
      if (player.hasSecondChance) {
        // Saved by Second Chance shield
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

        const updatedPlayers = state.players.map((p, idx) => (idx === targetIdx ? updatedPlayer : p));

        const saveLog: GameEventLog = {
          id: `evt-${Date.now()}-f3-save`,
          timestamp: Date.now(),
          text: `${player.name} drew duplicate ${num} on Flip Three (${3 - cardsLeftAfterThis}/3), but Second Chance saved them! Duplicate discarded.`,
          type: 'saved',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        const nextState: GameState = {
          ...state,
          deck: remainingDeck,
          discardPile: newDiscard,
          activeCard: drawnCard,
          players: updatedPlayers,
          flipThreeQueue: {
            ...f3,
            cardsLeft: cardsLeftAfterThis,
          },
          eventFeed: [saveLog, ...state.eventFeed.slice(0, 49)],
        };

        if (cardsLeftAfterThis <= 0) {
          return completeFlipThreeSequence(nextState);
        }
        return nextState;
      } else {
        // BUST DURING FLIP THREE!
        // Stop immediately! Discard any queued actions without resolving them.
        const queuedActionCards = f3.queuedActions.map((qa) => qa.card);
        const bustDiscard = [...discardPile, ...queuedActionCards];

        const updatedPlayer: Player = {
          ...player,
          status: 'busted',
          roundCards: [...player.roundCards, drawnCard],
          roundScore: 0,
        };

        const updatedPlayers = state.players.map((p, idx) => (idx === targetIdx ? updatedPlayer : p));

        const bustLog: GameEventLog = {
          id: `evt-${Date.now()}-f3-bust`,
          timestamp: Date.now(),
          text: `${player.name} BUSTED on Flip Three (${3 - cardsLeftAfterThis}/3) with duplicate ${num}! Flip Three stopped immediately.`,
          type: 'bust',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        const stateAfterBust: GameState = {
          ...state,
          deck: remainingDeck,
          discardPile: bustDiscard,
          activeCard: drawnCard,
          players: updatedPlayers,
          flipThreeQueue: null,
          eventFeed: [bustLog, ...state.eventFeed.slice(0, 49)],
        };

        if (isRoundFinished(updatedPlayers)) {
          return finishRound(stateAfterBust);
        }

        // Resume turn order from the player whose turn triggered the Flip Three!
        return resumeAfterFlipThree(stateAfterBust, f3.returnContext);
      }
    } else {
      // Safe Number Card on Flip Three
      const newRoundCards = [...player.roundCards, drawnCard];
      const hasFlip7 = checkFlipSevenCondition(newRoundCards);

      if (hasFlip7) {
        // FLIP 7 JACKPOT DURING FLIP THREE!
        const queuedActionCards = f3.queuedActions.map((qa) => qa.card);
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

        const updatedPlayers = state.players.map((p, idx) => {
          if (idx === targetIdx) return flip7Player;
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

        const flip7Log: GameEventLog = {
          id: `evt-${Date.now()}-f3-flip7`,
          timestamp: Date.now(),
          text: `JACKPOT! ${player.name} achieved FLIP 7 during Flip Three! +15 Bonus points awarded!`,
          type: 'flip7',
          playerId: player.id,
          playerName: player.name,
          card: drawnCard,
        };

        return finishRound({
          ...state,
          deck: remainingDeck,
          discardPile: [...discardPile, ...queuedActionCards],
          activeCard: drawnCard,
          players: updatedPlayers,
          flipThreeQueue: null,
          pendingAction: null,
          eventFeed: [flip7Log, ...state.eventFeed.slice(0, 49)],
        });
      }

      const updatedPlayer: Player = {
        ...player,
        roundCards: newRoundCards,
        roundScore: calculateRoundPoints(newRoundCards).totalPoints,
      };

      const updatedPlayers = state.players.map((p, idx) => (idx === targetIdx ? updatedPlayer : p));
      const f3NumLog: GameEventLog = {
        id: `evt-${Date.now()}-f3-num`,
        timestamp: Date.now(),
        text: `${player.name} drew ${drawnCard.label} on Flip Three (${3 - cardsLeftAfterThis}/3). Round potential: ${updatedPlayer.roundScore} pts.`,
        type: 'flip',
        playerId: player.id,
        playerName: player.name,
        card: drawnCard,
      };

      const nextState: GameState = {
        ...state,
        deck: remainingDeck,
        discardPile,
        activeCard: drawnCard,
        players: updatedPlayers,
        flipThreeQueue: {
          ...f3,
          cardsLeft: cardsLeftAfterThis,
        },
        eventFeed: [f3NumLog, ...state.eventFeed.slice(0, 49)],
      };

      if (cardsLeftAfterThis <= 0) {
        return completeFlipThreeSequence(nextState);
      }
      return nextState;
    }
  }

  return state;
}

/**
 * Completes a 3-card Flip Three sequence.
 * If any actions were queued (Freeze or Flip Three drawn during the 3 cards),
 * resolves the first one now! Otherwise resumes turn order.
 */
function completeFlipThreeSequence(state: GameState): GameState {
  const f3 = state.flipThreeQueue;
  if (!f3) return state;

  const returnContext = f3.returnContext;

  // Check if there are queued actions
  if (f3.queuedActions.length > 0) {
    const nextAction = f3.queuedActions[0];
    const remainingQueued = f3.queuedActions.slice(1);
    const drawerPlayer = state.players.find((p) => p.id === nextAction.drawerId);
    const activePlayers = state.players.filter((p) => p.status === 'active');

    if (activePlayers.length === 0) {
      return finishRound(state);
    }

    // Set up pending action for this queued action
    return {
      ...state,
      phase: 'action-target',
      activeCard: nextAction.card,
      flipThreeQueue: null, // sequence complete
      resumeContext: returnContext,
      pendingAction: {
        kind: nextAction.card.actionKind === 'freeze' ? 'freeze' : 'flip-three',
        sourcePlayerId: nextAction.drawerId,
        card: nextAction.card,
        validTargetIds: activePlayers.map((p) => p.id),
        isFromQueuedAction: true,
        remainingQueuedActions: remainingQueued,
      },
      eventFeed: [
        {
          id: `evt-${Date.now()}-queued-resolve`,
          timestamp: Date.now(),
          text: `Resolving queued ${nextAction.card.label} drawn by ${drawerPlayer?.name || 'Player'} during Flip Three!`,
          type: nextAction.card.actionKind === 'freeze' ? 'freeze' : 'flip3',
          card: nextAction.card,
        },
        ...state.eventFeed.slice(0, 49),
      ],
    };
  }

  // No queued actions: resume normal play!
  return resumeAfterFlipThree(state, returnContext);
}

/**
 * Resumes gameplay after a Flip Three sequence finishes
 */
function resumeAfterFlipThree(
  state: GameState,
  returnContext: ResumeContext
): GameState {
  const nextState: GameState = {
    ...state,
    flipThreeQueue: null,
  };

  if (isRoundFinished(nextState.players)) {
    return finishRound(nextState);
  }

  if (returnContext.stage === 'initial-deal') {
    return advanceInitialDealQueue({
      ...nextState,
      stage: 'initial-deal',
      initialDealQueue: returnContext.initialDealQueue,
    });
  } else {
    // Normal turns: advance from the player whose turn originally triggered the Flip Three!
    const returnIdx = returnContext.returnPlayerIndex;
    const nextActiveIdx = getNextActivePlayerIndex(nextState.players, returnIdx);

    return {
      ...nextState,
      stage: 'turns',
      activePlayerIndex: nextActiveIdx !== -1 ? nextActiveIdx : returnIdx,
    };
  }
}

/**
 * Concludes a round, records history, and checks for match victory
 */
export function finishRound(state: GameState): GameState {
  // Collect all round cards from all players into discardPile
  const allCardsInFrontOfPlayers = state.players.flatMap((p) => p.roundCards);
  const discardPile = [...state.discardPile, ...allCardsInFrontOfPlayers];

  // Clear round cards from players so they are not double-collected
  const clearedPlayers = state.players.map((p) => ({
    ...p,
    roundCards: [],
  }));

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

  // Check if any player met or exceeded target score
  const playersOverTarget = state.players.filter((p) => p.totalScore >= state.targetScore);
  let overallWinner: Player | null = null;
  let isGameOver = false;

  if (playersOverTarget.length > 0) {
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
    discardPile,
    players: clearedPlayers,
    winner: overallWinner,
    roundHistory: [historyEntry, ...state.roundHistory],
    eventFeed: [endLog, ...state.eventFeed.slice(0, 49)],
  };
}
