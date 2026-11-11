// /shared/src/models/game.models.ts

export type CardCategory = 'NUMBER' | 'MODIFIER' | 'ACTION';
export type ActionType = 'FREEZE' | 'FLIP_THREE' | 'SECOND_CHANCE';
export type ModifierType = '+2' | '+4' | '+6' | '+8' | '+10' | 'x2';

export type CardColorTheme = 'blue' | 'purple' | 'amber' | 'emerald' | 'rose' | 'cyan' | 'gold';

export interface Card {
  id: string;              // Unique instance ID (e.g., "card_42")
  key: string;             // Canonical type key for Odds & Matrix (e.g., "NUM_12", "MOD_X2", "ACT_FREEZE")
  category: CardCategory;
  numberValue?: number;    // 0 to 12 for NUMBER cards
  modifierType?: ModifierType;
  actionType?: ActionType;
  // Presentation metadata for tabletop rendering
  label: string;
  subLabel?: string;
  colorTheme: CardColorTheme;
}

export type PlayerRoundStatus = 'ACTIVE' | 'BANKED' | 'BUSTED' | 'FROZEN' | 'FLIP_7_WINNER';

export interface PlayerState {
  id: string;              // Firebase UID or local offline player ID
  displayName: string;
  color: string;           // Tabletop seal color
  avatarSeed: string;
  isGuest: boolean;
  isConnected: boolean;
  totalScore: number;      // Cumulative match score toward targetPoints (e.g., 200)
  roundScore: number;      // Current round calculated points
  status: PlayerRoundStatus;
  numberCards: Card[];     // Face-up number cards in front of player
  modifierCards: Card[];   // Face-up modifier cards (+2..+10, x2)
  roundCards: Card[];      // Ordered face-up cards in front of player this round
  hasSecondChance: boolean;// True if holding an active Second Chance card
  hasFlipSevenBonus?: boolean;
}

export interface ActionFeedEntry {
  id: string;
  timestamp: number;
  type: 'DEAL' | 'HIT' | 'BANK' | 'BUST' | 'ACTION_TRIGGER' | 'ROUND_END' | 'SYSTEM';
  message: string;
  actorId?: string;
  targetId?: string;
  card?: Card;
  // Face-up presentation data at the moment of a draw. Never contains deck order.
  draw?: {
    player: PlayerState;
    initialDeal: boolean;
    flipThreeRemaining: number | null;
  };
}

export interface RoundHistoryEntry {
  roundNumber: number;
  endedAt: number;
  reason: 'ALL_DONE' | 'FLIP_7_ACHIEVED';
  flipSevenTriggeredBy?: string;
  winnerName?: string;
  playerResults: {
    playerId: string;
    displayName: string;
    roundPoints: number;
    totalScoreAfterRound: number;
    status: PlayerRoundStatus;
    cardsHeld: Card[];
  }[];
}

export interface PendingActionInterrupt {
  sourcePlayerId: string;
  actionCard: Card;
  actionType: ActionType;
  eligibleTargetIds: string[];
  flipThreeRemainingDraws?: number; // Tracks remaining forced draws during Flip Three
}

export interface PublicRoomState {
  roomId: string;
  mode: 'OFFLINE' | 'ONLINE_PRIVATE' | 'ONLINE_MATCHMAKING';
  status:
    | 'WAITING_FOR_PLAYERS'
    | 'DEALING'
    | 'IN_PROGRESS'
    | 'AWAITING_ACTION_TARGET'
    | 'ROUND_SUMMARY'
    | 'GAME_OVER';
  roundNumber: number;
  config: {
    targetPoints: number;  // e.g., 100, 150, 200, 300
    maxPlayers: number;    // 2–255 offline; 2–63 online (see room-config.ts)
  };
  hostPlayerId: string;
  dealerIndex: number;
  currentTurnPlayerId: string | null;
  pendingInterrupt: PendingActionInterrupt | null;
  flipThreeActive: {
    targetPlayerId: string;
    remainingDraws: number;
  } | null;
  activeCard: Card | null;
  players: PlayerState[];
  // Deck telemetry for Odds & Matrix (NEVER include ordered drawPile here)
  drawPileCount: number;
  discardPileCount: number;
  // Earlier round history predates the current discard pile after a reshuffle.
  lastReshuffleRound?: number;
  remainingDeckCounts: Record<string, number>;
  // Room-scoped feeds & history
  actionFeed: ActionFeedEntry[];
  roundHistory: RoundHistoryEntry[];
  winnerId: string | null;
  turnDeadlineAt?: number | null;
}

export interface CardCountStat {
  key: string;
  label: string;
  category: CardCategory;
  numberValue?: number;
  totalInDeck: number;
  inDeckRemaining: number;
  revealedCount: number;
  drawChancePercent: number;
  isBustHazardForActivePlayer: boolean;
}

export interface OddsMatrixAnalysis {
  deckRemainingCount: number;
  duplicateCardCountInDeck: number;
  bustProbabilityPercent: number;
  effectiveBustProbabilityPercent: number;
  stats: CardCountStat[];
}

export interface UserProfileStats {
  uid: string;
  displayName: string;
  email: string | null;
  gamesPlayed: number;
  gamesWon: number;
  highestRoundScore: number;
  flip7BonusesAchieved: number;
}

export interface PastMatchRecord {
  id: string;
  roomCode: string;
  mode: string;
  targetPoints: number;
  winnerUid: string | null;
  roundsPlayed: number;
  finalStandings: {
    uid: string;
    displayName: string;
    totalScore: number;
    isGuest: boolean;
  }[];
  roundLog: RoundHistoryEntry[];
  completedAt: string;
}

export interface PlayerHistoryResponse {
  profile: UserProfileStats | null;
  recentMatches: PastMatchRecord[];
}
