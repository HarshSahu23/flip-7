import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
   OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PublicRoomState } from '@flip7/shared';
import { GameSessionAdapter } from './core/sessions/game-session.adapter';
import { ActiveSessionCoordinatorService } from './core/sessions/active-session-coordinator.service';
import { RuntimeConfigService } from './core/config/runtime-config.service';
import { AuthService } from './core/auth/auth.service';
import { sounds } from './game/audio';
import { ConfettiEngine } from './game/confetti';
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
export class App implements OnInit {
  public session = inject(GameSessionAdapter);
  private coordinator = inject(ActiveSessionCoordinatorService);
  public runtimeConfig = inject(RuntimeConfigService);
  public authService = inject(AuthService);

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
    if (!s || !s.currentTurnPlayerId) return null;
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

  canFlip = computed(() => {
    const s = this.roomState();
    const ap = this.activePlayer();
    if (!s || !ap) return false;
    if (this.isFlippingCard()) return false;
    if (s.status !== 'IN_PROGRESS') return false;
    if (s.pendingInterrupt) return false;
    return this.isMyTurn() && ap.status === 'ACTIVE';
  });

  canStay = computed(() => {
    const s = this.roomState();
    const ap = this.activePlayer();
    if (!s || !ap) return false;
    if (this.isFlippingCard()) return false;
    if (s.status !== 'IN_PROGRESS') return false;
    if (s.flipThreeActive || s.pendingInterrupt) return false;
    return this.isMyTurn() && ap.status === 'ACTIVE';
  });

  playerGridClass = computed(() => {
    const count = this.roomState()?.players.length || 3;
    if (count <= 2) return 'grid-cols-2';
    if (count === 3) return 'grid-cols-3';
    if (count === 4) return 'grid-cols-2 lg:grid-cols-4';
    if (count <= 6) return 'grid-cols-3';
    return 'grid-cols-4';
  });

  constructor() {
    // Reactively trigger audio & visual effects whenever roomState actionFeed updates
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
  }

  async ngOnInit(): Promise<void> {
    await this.runtimeConfig.loadConfig();
    this.authService.init();

    if (typeof window !== 'undefined') {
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
    this.coordinator.leaveSession();
    this.screenView.set('HOME');
  }

  onStartOfflineMatch(result: SetupResult): void {
    sounds.playClick();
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

    sounds.playCardFlip();
    this.isFlippingCard.set(true);

    setTimeout(() => {
      this.session.hit();
      this.isFlippingCard.set(false);
    }, 150);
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
