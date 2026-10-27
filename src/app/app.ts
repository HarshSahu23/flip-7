import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnInit,
  viewChild,
  signal,
  computed,
} from '@angular/core';
import {
  GameState,
  createInitialState,
  startNewRound,
  executeHit,
  executeStay,
  resolveActionTarget,
  canPlayerStay,
} from './game/rules';
import { Player } from './game/deck';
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
import { MatIconModule } from '@angular/material/icon';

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
    MatIconModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  confettiCanvas = viewChild<ElementRef<HTMLCanvasElement>>('confettiCanvas');
  private confetti = new ConfettiEngine();

  // Primary Game State Signal
  gameState = signal<GameState>(
    createInitialState([
      { name: 'Ace Hunter', color: '#ef4444', avatarSeed: 'ace' },
      { name: 'Lucky Lady', color: '#3b82f6', avatarSeed: 'lucky' },
      { name: 'Card Shark', color: '#10b981', avatarSeed: 'shark' },
    ])
  );

  // UI Drawers & Overlays State
  activeDrawer = signal<'matrix' | 'feed' | 'history' | null>(null);
  showRulesModal = signal(false);
  isMuted = signal(sounds.getMuted());

  // Animation States
  isScreenShaking = signal(false);
  isRedFlashing = signal(false);
  isFlippingCard = signal(false);
  floatingScore = signal<{ text: string; x: number; y: number } | null>(null);

  // Derived Computed Signals
  activePlayer = computed(() => {
    const s = this.gameState();
    return s.players[s.activePlayerIndex] || null;
  });

  canFlip = computed(() => {
    const s = this.gameState();
    const p = this.activePlayer();
    return (
      s.phase === 'playing' &&
      p !== null &&
      p.status === 'active' &&
      !s.pendingAction &&
      !this.isFlippingCard()
    );
  });

  canStay = computed(() => {
    return canPlayerStay(this.gameState()) && !this.isFlippingCard();
  });

  playerGridClass = computed(() => {
    const count = this.gameState().players.length;
    if (count <= 2) return 'grid-cols-2';
    if (count === 3) return 'grid-cols-3';
    if (count === 4) return 'grid-cols-2 lg:grid-cols-4';
    if (count <= 6) return 'grid-cols-3';
    return 'grid-cols-4';
  });

  ngOnInit(): void {
    // Check if ?autostart=1 query param was passed (e.g. for testing / rapid dev)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        this.onStartMatch({
          players: [
            { name: 'Ace Hunter', color: '#ef4444', avatarSeed: 'ace' },
            { name: 'Lucky Lady', color: '#3b82f6', avatarSeed: 'lucky' },
            { name: 'Card Shark', color: '#10b981', avatarSeed: 'shark' },
          ],
          targetScore: 200,
        });
      }

      setTimeout(() => {
        const c = this.confettiCanvas();
        if (c?.nativeElement) {
          this.confetti.init(c.nativeElement);
        }
      }, 50);
    }
  }

  // Keyboard controls: Space to Flip, Enter or S to Stay, Esc to close drawers
  @HostListener('window:keydown', ['$event'])
  handleKeyboard(event: KeyboardEvent): void {
    // Ignore keyboard events if user is typing into an input
    const tag = (event.target as HTMLElement)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;

    if (event.code === 'Space') {
      event.preventDefault();
      if (this.canFlip()) {
        this.onHit();
      }
    } else if (event.code === 'Enter' || event.code === 'KeyS') {
      event.preventDefault();
      if (this.canStay()) {
        this.onStay();
      }
    } else if (event.code === 'Escape') {
      this.closeDrawers();
      this.showRulesModal.set(false);
    }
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

  onStartMatch(result: SetupResult): void {
    sounds.playClick();
    const initial = createInitialState(result.players, result.targetScore);
    const roundStarted = startNewRound(initial);
    this.gameState.set(roundStarted);
  }

  onHit(): void {
    if (!this.canFlip()) return;

    sounds.playCardFlip();
    this.isFlippingCard.set(true);

    // Realistic card flip micro-pause for animation
    setTimeout(() => {
      const prevActive = this.activePlayer();
      const nextState = executeHit(this.gameState());
      this.gameState.set(nextState);
      this.isFlippingCard.set(false);

      // Check results for SFX & VFX
      const updatedActive = nextState.players.find((p) => p.id === prevActive?.id);

      // 1. Check Bust
      if (updatedActive?.status === 'busted' && prevActive?.status !== 'busted') {
        sounds.playBustBuzzer();
        this.triggerBustVFX();
      }

      // 2. Check Second Chance Saved
      if (
        prevActive?.hasSecondChance &&
        !updatedActive?.hasSecondChance &&
        updatedActive?.status === 'active'
      ) {
        sounds.playShieldSaved();
      }

      // 3. Check Flip 7 Jackpot
      if (updatedActive?.hasFlipSevenBonus) {
        sounds.playFlip7Fanfare();
        this.confetti.triggerFlipSevenBurst();
      }

      // 4. Action Card sounds
      if (nextState.pendingAction?.kind === 'freeze') {
        sounds.playFreezeEffect();
      }

      // 5. Game Over celebration
      if (nextState.phase === 'game-over') {
        sounds.playFlip7Fanfare();
        this.confetti.triggerWinnerCelebration();
      }
    }, 180);
  }

  onStay(): void {
    if (!this.canStay()) return;

    const player = this.activePlayer();
    if (!player) return;

    sounds.playBankChime();
    const pts = player.roundScore;

    // Trigger floating score animation
    this.floatingScore.set({
      text: `+${pts}`,
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.45,
    });
    setTimeout(() => this.floatingScore.set(null), 1200);

    const nextState = executeStay(this.gameState());
    this.gameState.set(nextState);

    if (nextState.phase === 'game-over') {
      sounds.playFlip7Fanfare();
      this.confetti.triggerWinnerCelebration();
    }
  }

  onSelectActionTarget(targetPlayerId: string): void {
    sounds.playClick();
    const nextState = resolveActionTarget(this.gameState(), targetPlayerId);
    this.gameState.set(nextState);

    if (nextState.phase === 'game-over') {
      sounds.playFlip7Fanfare();
      this.confetti.triggerWinnerCelebration();
    }
  }

  onNextRound(): void {
    sounds.playClick();
    const nextState = startNewRound(this.gameState());
    this.gameState.set(nextState);
  }

  onRestartMatch(): void {
    sounds.playClick();
    this.confetti.clear();
    const current = this.gameState();
    const configs = current.players.map((p) => ({
      name: p.name,
      color: p.color,
      avatarSeed: p.avatarSeed,
    }));
    const initial = createInitialState(configs, current.targetScore);
    this.gameState.set(initial);
  }

  uniqueCardCount(player: Player): number {
    if (!player || player.status === 'busted') return 0;
    const nums = new Set(
      player.roundCards
        .filter((c) => c.type === 'number' && typeof c.numberValue === 'number')
        .map((c) => c.numberValue as number)
    );
    return nums.size;
  }

  private triggerBustVFX(): void {
    this.isScreenShaking.set(true);
    this.isRedFlashing.set(true);
    setTimeout(() => this.isScreenShaking.set(false), 500);
    setTimeout(() => this.isRedFlashing.set(false), 500);
  }
}
