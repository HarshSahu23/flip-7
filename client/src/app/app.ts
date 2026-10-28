import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Card, PublicRoomState } from '@flip7/shared';
import { GameSessionAdapter } from './core/sessions/game-session.adapter';
import { ActiveSessionCoordinatorService } from './core/sessions/active-session-coordinator.service';
import { RuntimeConfigService } from './core/config/runtime-config.service';
import { AuthService } from './core/auth/auth.service';
import { sounds } from './game/audio';
import { ConfettiEngine } from './game/confetti';
import { CardPreloaderService } from './game/card-preloader.service';
import { CardView } from './components/card-view';
import { PlayerTile } from './components/player-tile';
import { OddsMatrixDrawer } from './components/odds-matrix-drawer';
import { ActionFeedDrawer } from './components/action-feed-drawer';
import { HistoryDrawer } from './components/history-drawer';
import { SetupModal, SetupResult } from './components/setup-modal';
import { ActionTargetModal } from './components/action-target-modal';
import { RoundSummaryModal } from './components/round-summary-modal';
import { GameOverModal } from './components/game-over-modal';
import { RulesGuideModal } from './components/rules-guide-modal';
import { OnlineLobby } from './components/online-lobby';
import { LifetimeStatsModal } from './components/lifetime-stats-modal';

export type ScreenView = 'HOME' | 'OFFLINE_SETUP' | 'ONLINE_LOBBY' | 'BOARD';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardView,
    PlayerTile,
    OddsMatrixDrawer,
    ActionFeedDrawer,
    HistoryDrawer,
    SetupModal,
    ActionTargetModal,
    RoundSummaryModal,
    GameOverModal,
    RulesGuideModal,
    OnlineLobby,
    LifetimeStatsModal,
    MatIconModule,
  ],
  host: {
    '(window:keydown)': 'handleKeyboard($event)',
  },
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit, OnDestroy {
  public session = inject(GameSessionAdapter);
  private coordinator = inject(ActiveSessionCoordinatorService);
  public runtimeConfig = inject(RuntimeConfigService);
  public authService = inject(AuthService);
  private cardPreloader = inject(CardPreloaderService);

  confettiCanvas = viewChild<ElementRef<HTMLCanvasElement>>('confettiCanvas');
  private confetti = new ConfettiEngine();

  // Navigation & Modal States
  screenView = signal<ScreenView>('HOME');
  activeDrawer = signal<'matrix' | 'feed' | 'history' | null>(null);
  showRulesModal = signal(false);
  showLifetimeStatsModal = signal(false);
  isMuted = signal(sounds.getMuted());
  copiedBoardRoomInvite = signal(false);

  // VFX & Micro-animation States
  isScreenShaking = signal(false);
  isRedFlashing = signal(false);
  isFlippingCard = signal(false);
  floatingScore = signal<{ text: string; x: number; y: number } | null>(null);

  // Center Deck-to-Open-Stack 3D Flip Animation States
  displayedActiveCard = signal<Card | null>(null);
  isCenterCardFlipping = signal(false);
  private lastAnimatedActiveCardId: string | null = null;
  private centerFlipTimer: ReturnType<typeof setTimeout> | null = null;

  // Initial Deal Staggered Choreography States
  initialDealHiddenPlayerIds = signal<Set<string>>(new Set());
  dealingSpotlightPlayerId = signal<string | null>(null);
  isInitialDealChoreographyActive = signal(false);
  private lastChoreographedRoundKey: string | null = null;
  privatechoreographedPlayerIdsForRound = new Set<string>();
  private dealChoreographyTimers: ReturnType<typeof setTimeout>[] = [];

  // Delay Round Summary / Game Over modal slightly when final action is a Bust so busting card slide-up is visible
  holdEndModalForBustReveal = signal(false);
  private bustHoldTimer: ReturnType<typeof setTimeout> | null = null;

  // Online 30s Turn Timer Clock
  nowMs = signal<number>(Date.now());
  private clockInterval: ReturnType<typeof setInterval> | null = null;
  private lastTimeoutTriggeredDeadline: number | null = null;

  private lastProcessedEventId: string | null = null;

  // Derived Signals from GameSessionAdapter
  roomState = computed<PublicRoomState | null>(() => this.session.roomState());

  isOnlineMode = computed(() => {
    const s = this.roomState();
    return s !== null && s.mode !== 'OFFLINE';
  });

  isBoardActive = computed(() => {
    const s = this.roomState();
    if (!s) return false;
    return s.status !== 'WAITING_FOR_PLAYERS';
  });

  activePlayer = computed(() => {
    const s = this.roomState();
    if (!s) return null;
    if (this.isInitialDealChoreographyActive() && this.dealingSpotlightPlayerId()) {
      return s.players.find((p) => p.id === this.dealingSpotlightPlayerId()) || null;
    }
    if (!s.currentTurnPlayerId) return null;
    return s.players.find((p) => p.id === s.currentTurnPlayerId) || null;
  });

  winnerPlayer = computed(() => {
    const s = this.roomState();
    if (!s || !s.winnerId) return null;
    return s.players.find((p) => p.id === s.winnerId) || null;
  });

  isMyTurn = computed(() => {
    const s = this.roomState();
    const myId = this.session.myPlayerId();
    if (!s || !myId) return false;
    return s.currentTurnPlayerId === myId;
  });

  turnRemainingSeconds = computed<number | null>(() => {
    const s = this.roomState();
    if (!s || s.mode === 'OFFLINE' || !s.turnDeadlineAt) return null;
    if (s.status !== 'IN_PROGRESS' && s.status !== 'AWAITING_ACTION_TARGET') return null;
    if (s.flipThreeActive) return null;
    const diff = Math.ceil((s.turnDeadlineAt - this.nowMs()) / 1000);
    return Math.max(0, Math.min(30, diff));
  });

  canFlip = computed(() => {
    const s = this.roomState();
    const ap = this.activePlayer();
    if (!s || !ap) return false;
    if (this.isFlippingCard() || this.isInitialDealChoreographyActive()) return false;
    if (s.status !== 'IN_PROGRESS') return false;
    if (s.pendingInterrupt || s.flipThreeActive) return false;
    return this.isMyTurn() && ap.status === 'ACTIVE';
  });

  canStay = computed(() => {
    const s = this.roomState();
    const ap = this.activePlayer();
    if (!s || !ap) return false;
    if (this.isFlippingCard() || this.isInitialDealChoreographyActive()) return false;
    if (s.status !== 'IN_PROGRESS') return false;
    if (s.flipThreeActive || s.pendingInterrupt) return false;
    return this.isMyTurn() && ap.status === 'ACTIVE';
  });

  playerGridClass = computed(() => {
    const count = this.roomState()?.players.length || 3;
    if (count <= 2) return 'grid-cols-1 sm:grid-cols-2';
    if (count === 3) return 'grid-cols-1 sm:grid-cols-3';
    if (count === 4) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
    if (count <= 6) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
  });

  deckBackImageSrc = computed(() => {
    return this.cardPreloader.resolveUrl('cards/card_back.png');
  });

  constructor() {
    // 1. Reactively handle initial deal choreography & active card 3D flip animation
    effect(() => {
      const state = this.roomState();
      if (!state || state.status === 'WAITING_FOR_PLAYERS') {
        this.clearDealChoreography();
        this.displayedActiveCard.set(null);
        this.lastAnimatedActiveCardId = null;
        this.lastChoreographedRoundKey = null;
        return;
      }

      const roundKey = `${state.roomId}_r${state.roundNumber}_h${state.roundHistory.length}`;

      if (this.lastChoreographedRoundKey !== roundKey) {
        this.lastChoreographedRoundKey = roundKey;
        this.privatechoreographedPlayerIdsForRound.clear();
        this.startInitialDealChoreography(state);
        return;
      }

      // Check if additional players received their initial deal card after an opening Action interrupt resolved
      const newlyDealtInitialPlayers = this.getOrderedDealPlayers(state).filter(
        (p) =>
          p.roundCards.length === 1 &&
          !this.privatechoreographedPlayerIdsForRound.has(p.id) &&
          state.actionFeed.some(
            (e) => e.type === 'DEAL' && e.actorId === p.id && e.card?.id === p.roundCards[0]?.id
          )
      );

      if (newlyDealtInitialPlayers.length > 0 && !this.isInitialDealChoreographyActive()) {
        this.animateDealSequenceForPlayers(newlyDealtInitialPlayers, state.activeCard);
        return;
      }

      // Normal active card change (Hit / Flip Three / Action draw)
      if (!this.isInitialDealChoreographyActive()) {
        const nextCard = state.activeCard;
        if (nextCard && nextCard.id !== this.lastAnimatedActiveCardId) {
          this.lastAnimatedActiveCardId = nextCard.id;
          this.triggerCenterCardFlip(nextCard, true);
        } else if (!nextCard) {
          this.displayedActiveCard.set(null);
          this.lastAnimatedActiveCardId = null;
        }
      }
    });

    // 2. Reactively trigger audio & visual effects whenever roomState actionFeed updates
    effect(() => {
      const state = this.roomState();
      if (!state || state.actionFeed.length === 0) return;

      const latest = state.actionFeed[0];
      if (!latest || latest.id === this.lastProcessedEventId) return;
      this.lastProcessedEventId = latest.id;

      if (latest.type === 'BUST') {
        sounds.playBustBuzzer();
        this.triggerBustVFX();
      } else if (latest.type === 'BANK') {
        sounds.playBankChime();
      } else if (latest.type === 'ROUND_END') {
        // Check if the round ended because the last active player busted
        const secondLatest = state.actionFeed[1];
        if (secondLatest && secondLatest.type === 'BUST' && Math.abs(latest.timestamp - secondLatest.timestamp) < 500) {
          sounds.playBustBuzzer();
          this.triggerBustVFX();
          if (this.bustHoldTimer) clearTimeout(this.bustHoldTimer);
          this.holdEndModalForBustReveal.set(true);
          this.bustHoldTimer = setTimeout(() => {
            this.holdEndModalForBustReveal.set(false);
            this.bustHoldTimer = null;
          }, 1350);
        }

        if (latest.message.includes('JACKPOT') || state.status === 'GAME_OVER') {
          sounds.playFlip7Fanfare();
          if (state.status === 'GAME_OVER') {
            this.confetti.triggerWinnerCelebration();
          } else {
            this.confetti.triggerFlipSevenBurst();
          }
        }
      } else if (latest.type === 'ACTION_TRIGGER') {
        if (latest.message.includes('saved')) {
          sounds.playShieldSaved();
        } else if (latest.message.includes('FREEZE')) {
          sounds.playFreezeEffect();
        }
      }
    });

    // 3. Client-side fallback trigger when online 30s timer hits 0 on our turn
    effect(() => {
      const state = this.roomState();
      const rem = this.turnRemainingSeconds();
      if (
        state &&
        this.isOnlineMode() &&
        this.isMyTurn() &&
        rem === 0 &&
        state.turnDeadlineAt &&
        this.lastTimeoutTriggeredDeadline !== state.turnDeadlineAt
      ) {
        this.lastTimeoutTriggeredDeadline = state.turnDeadlineAt;
        if (state.status === 'IN_PROGRESS' && this.canStay()) {
          this.onStay();
        } else if (
          state.status === 'AWAITING_ACTION_TARGET' &&
          state.pendingInterrupt &&
          state.pendingInterrupt.eligibleTargetIds.length > 0
        ) {
          this.onSelectActionTarget(state.pendingInterrupt.eligibleTargetIds[0]);
        }
      }
    });
  }

  async ngOnInit(): Promise<void> {
    // Preload both mini-res and full-res card sets once on startup
    this.cardPreloader.preloadAllCardSets();

    await this.runtimeConfig.loadConfig();
    this.authService.init();

    if (typeof window !== 'undefined') {
      this.clockInterval = setInterval(() => {
        this.nowMs.set(Date.now());
      }, 250);

      const params = new URLSearchParams(window.location.search);

      // If ?autostart=1 was passed, start local Pass & Play immediately
      if (params.get('autostart') === '1') {
        this.onStartOfflineMatch({
          players: [
            { name: 'Ace Hunter', color: '#ae291b', avatarSeed: 'ace' },
            { name: 'Lucky Lady', color: '#1d3557', avatarSeed: 'lucky' },
            { name: 'Card Shark', color: '#2a9d8f', avatarSeed: 'shark' },
          ],
          targetScore: 200,
        });
      } else if (
        params.get('room') ||
        (params.get('server') && this.runtimeConfig.allowServerUrlOverride())
      ) {
        // Deep-link invite to Online Mode
        this.openOnlineMode();
      }

      setTimeout(() => {
        const c = this.confettiCanvas();
        if (c?.nativeElement) {
          this.confetti.init(c.nativeElement);
        }
      }, 50);
    }
  }

  ngOnDestroy(): void {
    this.clearDealChoreography();
    if (this.centerFlipTimer) clearTimeout(this.centerFlipTimer);
    if (this.bustHoldTimer) clearTimeout(this.bustHoldTimer);
    if (this.clockInterval) clearInterval(this.clockInterval);
  }

  private getOrderedDealPlayers(state: PublicRoomState): PublicRoomState['players'] {
    const count = state.players.length;
    if (count === 0) return [];
    const ordered: PublicRoomState['players'] = [];
    for (let i = 0; i < count; i++) {
      const idx = (state.dealerIndex + 1 + i) % count;
      ordered.push(state.players[idx]);
    }
    return ordered;
  }

  private startInitialDealChoreography(state: PublicRoomState): void {
    this.clearDealChoreography();
    const ordered = this.getOrderedDealPlayers(state).filter((p) => p.roundCards.length > 0);
    if (ordered.length === 0) {
      if (state.activeCard) {
        this.lastAnimatedActiveCardId = state.activeCard.id;
        this.triggerCenterCardFlip(state.activeCard, true);
      }
      return;
    }

    this.animateDealSequenceForPlayers(ordered, state.activeCard);
  }

  private animateDealSequenceForPlayers(
    playersToDeal: PublicRoomState['players'],
    finalActiveCard: Card | null
  ): void {
    this.clearDealChoreography();

    const hiddenSet = new Set<string>(playersToDeal.map((p) => p.id));
    for (const p of playersToDeal) {
      this.privatechoreographedPlayerIdsForRound.add(p.id);
    }

    this.initialDealHiddenPlayerIds.set(hiddenSet);
    this.isInitialDealChoreographyActive.set(true);

    const stepDelayMs = 370;

    playersToDeal.forEach((player, idx) => {
      const timer = setTimeout(() => {
        const firstCard = player.roundCards[0] || finalActiveCard;
        this.dealingSpotlightPlayerId.set(player.id);
        if (firstCard) {
          this.lastAnimatedActiveCardId = firstCard.id;
          this.triggerCenterCardFlip(firstCard, true);
        }
        this.initialDealHiddenPlayerIds.update((prev) => {
          const next = new Set(prev);
          next.delete(player.id);
          return next;
        });
      }, idx * stepDelayMs + 80);

      this.dealChoreographyTimers.push(timer);
    });

    const endTimer = setTimeout(() => {
      this.initialDealHiddenPlayerIds.set(new Set());
      this.dealingSpotlightPlayerId.set(null);
      this.isInitialDealChoreographyActive.set(false);
      if (finalActiveCard) {
        this.lastAnimatedActiveCardId = finalActiveCard.id;
        this.displayedActiveCard.set(finalActiveCard);
      }
    }, playersToDeal.length * stepDelayMs + 220);

    this.dealChoreographyTimers.push(endTimer);
  }

  private clearDealChoreography(): void {
    for (const t of this.dealChoreographyTimers) {
      clearTimeout(t);
    }
    this.dealChoreographyTimers = [];
    this.initialDealHiddenPlayerIds.set(new Set());
    this.dealingSpotlightPlayerId.set(null);
    this.isInitialDealChoreographyActive.set(false);
  }

  private triggerCenterCardFlip(card: Card, playSound = false): void {
    if (this.centerFlipTimer) {
      clearTimeout(this.centerFlipTimer);
      this.centerFlipTimer = null;
    }
    if (playSound && typeof window !== 'undefined') {
      sounds.playCardFlip();
    }
    this.displayedActiveCard.set(card);
    this.isCenterCardFlipping.set(false);

    // Trigger 3D deck-to-center flip on next frame
    setTimeout(() => {
      this.isCenterCardFlipping.set(true);
      this.centerFlipTimer = setTimeout(() => {
        this.isCenterCardFlipping.set(false);
        this.centerFlipTimer = null;
      }, 430);
    }, 10);
  }

  isPlayerHiddenDuringInitialDeal(playerId: string): boolean {
    return this.initialDealHiddenPlayerIds().has(playerId);
  }

  handleKeyboard(event: KeyboardEvent): void {
    const tag = (event.target as HTMLElement)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;

    if (event.code === 'Space') {
      if (this.isBoardActive() && this.canFlip()) {
        event.preventDefault();
        this.onHit();
      }
    } else if (event.code === 'Enter' || event.code === 'KeyS') {
      if (this.isBoardActive() && this.canStay()) {
        event.preventDefault();
        this.onStay();
      }
    } else if (event.code === 'Escape') {
      this.closeDrawers();
      this.showRulesModal.set(false);
      this.showLifetimeStatsModal.set(false);
    }
  }

  openOfflineSetup(): void {
    sounds.playClick();
    this.coordinator.leaveSession();
    this.screenView.set('OFFLINE_SETUP');
  }

  openOnlineMode(): void {
    sounds.playClick();
    this.coordinator.activateOnlineMode();
    this.screenView.set('ONLINE_LOBBY');
  }

  returnToHome(): void {
    sounds.playClick();
    this.confetti.clear();
    this.closeDrawers();
    this.clearDealChoreography();
    this.coordinator.leaveSession();
    this.screenView.set('HOME');
  }

  onStartOfflineMatch(result: SetupResult): void {
    sounds.playClick();
    this.lastChoreographedRoundKey = null;
    this.coordinator.activateOfflineMode(result);
    this.screenView.set('BOARD');
  }

  toggleSound(): void {
    const muted = sounds.toggleMute();
    this.isMuted.set(muted);
    if (!muted) {
      sounds.playClick();
    }
  }

  toggleDrawer(drawer: 'matrix' | 'feed' | 'history'): void {
    sounds.playClick();
    this.activeDrawer.update((cur) => (cur === drawer ? null : drawer));
  }

  closeDrawers(): void {
    this.activeDrawer.set(null);
  }

  onHit(): void {
    if (!this.canFlip()) return;

    this.isFlippingCard.set(true);
    this.session.hit();
    setTimeout(() => {
      this.isFlippingCard.set(false);
    }, 360);
  }

  onStay(): void {
    if (!this.canStay()) return;

    const player = this.activePlayer();
    if (!player) return;

    const pts = player.roundScore;
    if (typeof window !== 'undefined') {
      this.floatingScore.set({
        text: `+${pts}`,
        x: window.innerWidth / 2,
        y: window.innerHeight * 0.45,
      });
      setTimeout(() => this.floatingScore.set(null), 1200);
    }

    this.session.bank();
  }

  onSelectActionTarget(targetPlayerId: string): void {
    sounds.playClick();
    this.session.selectActionTarget(targetPlayerId);
  }

  onNextRound(): void {
    sounds.playClick();
    this.session.startNextRound();
  }

  onRestartMatch(): void {
    sounds.playClick();
    this.confetti.clear();
    this.lastChoreographedRoundKey = null;
    this.session.restartMatch();
  }

  copyRoomInvite(roomId: string): void {
    const link = this.runtimeConfig.buildInviteLink(roomId);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(link);
      this.copiedBoardRoomInvite.set(true);
      setTimeout(() => this.copiedBoardRoomInvite.set(false), 2000);
    }
  }

  private triggerBustVFX(): void {
    this.isScreenShaking.set(true);
    this.isRedFlashing.set(true);
    setTimeout(() => this.isScreenShaking.set(false), 500);
    setTimeout(() => this.isRedFlashing.set(false), 500);
  }
}
