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
  untracked,
  afterRenderEffect,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActionFeedEntry, MAX_ONLINE_PLAYERS, deckCountForPlayers } from '@flip7/shared';
import { GameSessionAdapter } from './core/sessions/game-session.adapter';
import { ActiveSessionCoordinatorService } from './core/sessions/active-session-coordinator.service';
import type { OfflineBotsConfig } from './core/sessions/offline-game-session.service';
import { RuntimeConfigService } from './core/config/runtime-config.service';
import { AuthService } from './core/auth/auth.service';
import { sounds } from './game/audio';
import { ConfettiEngine } from './game/confetti';
import { CardPreloaderService } from './game/card-preloader.service';
import { TablePresentation, TABLE_TIMING } from './game/table-presentation';
import { MotionPreferencesService } from './game/motion-preferences.service';
import { CardView } from './components/card-view';
import { PlayerTile } from './components/player-tile';
import { PressTooltip } from './components/press-tooltip';
import { OddsMatrixDrawer } from './components/odds-matrix-drawer';
import { ActionFeedDrawer } from './components/action-feed-drawer';
import { HistoryDrawer } from './components/history-drawer';
import { SetupModal, SetupResult } from './components/setup-modal';
import { OfflineBotsSetup } from './components/offline-bots-setup';
import { OfflineModePicker } from './components/offline-mode-picker';
import { LeaderboardDrawer } from './components/leaderboard-drawer';
import { RoundSummaryModal } from './components/round-summary-modal';
import { GameOverModal } from './components/game-over-modal';
import { RulesGuideModal } from './components/rules-guide-modal';
import { OnlineLobby } from './components/online-lobby';
import { LifetimeStatsModal } from './components/lifetime-stats-modal';
import { SettingsDrawer } from './components/settings-drawer';
import { TablePreferencesService } from './game/table-preferences.service';
import { HapticsService } from './game/haptics.service';
import { orderTablePlayers, tableColumns, tableSpan } from './game/table-layout';
import { I18nService } from './core/i18n/i18n.service';

export type ScreenView = 'HOME' | 'OFFLINE_MODES' | 'OFFLINE_SETUP' | 'BOTS_SETUP' | 'ONLINE_LOBBY' | 'BOARD';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardView,
    PlayerTile,
    PressTooltip,
    OddsMatrixDrawer,
    ActionFeedDrawer,
    HistoryDrawer,
    SetupModal,
    OfflineModePicker,
    OfflineBotsSetup,
    LeaderboardDrawer,
    RoundSummaryModal,
    GameOverModal,
    RulesGuideModal,
    OnlineLobby,
    LifetimeStatsModal,
    SettingsDrawer,
    MatIconModule,
  ],
  host: {
    '(window:keydown)': 'handleKeyboard($event)',
  },
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit, OnDestroy {
  readonly deckCountForPlayers = deckCountForPlayers;
  readonly maxOnlinePlayers = MAX_ONLINE_PLAYERS;
  public session = inject(GameSessionAdapter);
  private coordinator = inject(ActiveSessionCoordinatorService);
  readonly botDifficulty = this.coordinator.botDifficulty;
  public runtimeConfig = inject(RuntimeConfigService);
  public authService = inject(AuthService);
  private cardPreloader = inject(CardPreloaderService);
  readonly motion = inject(MotionPreferencesService);
  readonly preferences = inject(TablePreferencesService);
  readonly i18n = inject(I18nService);
  private readonly haptics = inject(HapticsService);

  confettiCanvas = viewChild<ElementRef<HTMLCanvasElement>>('confettiCanvas');
  private confetti = new ConfettiEngine();

  // Navigation & Modal States
  screenView = signal<ScreenView>('HOME');
  activeDrawer = signal<'matrix' | 'feed' | 'history' | 'leaderboard' | 'settings' | null>(null);
  selectedTargetId = signal<string | null>(null);
  showRulesModal = signal(false);
  showLifetimeStatsModal = signal(false);
  isMuted = signal(sounds.getMuted());
  copiedBoardRoomInvite = signal(false);

  // VFX & Micro-animation States
  isScreenShaking = signal(false);
  isRedFlashing = signal(false);
  isFlippingCard = signal(false);
  floatingScore = signal<{ text: string; x: number; y: number } | null>(null);

  readonly timing = TABLE_TIMING;
  private readonly presentation = new TablePresentation(() => this.motion.reduced(),
    (card) => this.cardPreloader.prepareForDraw(card),
    (event) => this.playPresentationEvent(event));
  readonly roomState = this.presentation.state;
  readonly centerReveal = this.presentation.reveal;
  readonly secondChanceExit = this.presentation.secondChanceExit;
  readonly dealTimingScale = this.presentation.timingScale;
  readonly isAnimating = this.presentation.busy;
  readonly dealingSpotlightPlayerId = this.presentation.dealingPlayerId;
  readonly isInitialDealChoreographyActive = computed(() => this.dealingSpotlightPlayerId() !== null);
  deckPile = viewChild<ElementRef<HTMLElement>>('deckPile');
  openCardSlot = viewChild<ElementRef<HTMLElement>>('openCardSlot');
  tableBoard = viewChild<ElementRef<HTMLElement>>('tableBoard');
  playerGrid = viewChild<ElementRef<HTMLElement>>('playerGrid');
  private readonly gridAvailableHeight = signal(0);
  readonly displayedPlayers = computed(() => {
    const state = this.roomState();
    return state ? orderTablePlayers(state.players, this.session.myPlayerId(), state.mode !== 'OFFLINE' && this.preferences.ownHandFirst()) : [];
  });
  readonly gridColumns = computed(() => tableColumns(this.preferences.device(), this.preferences.effectiveDensity(), this.displayedPlayers().length, this.gridAvailableHeight()));
  readonly playerSpan = (index: number) => tableSpan(index, this.displayedPlayers().length, this.gridColumns());
  private previousTurnCue = '';
  private previousRoundCue = '';
  private readonly fxTimers = new Set<ReturnType<typeof setTimeout>>();
  private pendingInputTimer: ReturnType<typeof setTimeout> | null = null;

  nowMs = signal<number>(Date.now());
  private clockInterval: ReturnType<typeof setInterval> | null = null;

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
    const playerId = s.pendingInterrupt?.sourcePlayerId ?? s.currentTurnPlayerId;
    return s.players.find((p) => p.id === playerId) || null;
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
    if (this.isFlippingCard() || this.isAnimating() || this.activeDrawer() || this.showRulesModal() || this.showLifetimeStatsModal()) return false;
    if (s.status !== 'IN_PROGRESS') return false;
    if (s.pendingInterrupt || s.flipThreeActive) return false;
    return this.isMyTurn() && ap.status === 'ACTIVE' && (s.drawPileCount > 0 || s.discardPileCount > 0);
  });

  canStay = computed(() => {
    const s = this.roomState();
    const ap = this.activePlayer();
    if (!s || !ap) return false;
    if (this.isFlippingCard() || this.isAnimating() || this.activeDrawer() || this.showRulesModal() || this.showLifetimeStatsModal()) return false;
    if (s.status !== 'IN_PROGRESS') return false;
    if (s.flipThreeActive || s.pendingInterrupt) return false;
    return this.isMyTurn() && ap.status === 'ACTIVE';
  });

  targetInterrupt = computed(() => {
    const state = this.roomState();
    return state?.status === 'AWAITING_ACTION_TARGET' && !this.isAnimating() && !this.isFlippingCard()
      ? state.pendingInterrupt : null;
  });
  canChooseTarget = computed(() => {
    const interrupt = this.targetInterrupt();
    return !!interrupt && interrupt.sourcePlayerId === this.session.myPlayerId() &&
      !this.activeDrawer() && !this.showRulesModal() && !this.showLifetimeStatsModal();
  });
  targetActionLabel = computed(() => {
    const type = this.targetInterrupt()?.actionType;
    return type === 'FREEZE' ? 'Freeze' : type === 'FLIP_THREE' ? 'Flip Three' : 'Second Chance';
  });
  targetSourceName = computed(() => this.roomState()?.players.find((p) => p.id === this.targetInterrupt()?.sourcePlayerId)?.displayName ?? 'Player');

  deckBackImageSrc = computed(() => {
    return this.cardPreloader.resolveUrl('cards/card_back.png');
  });

  constructor() {
    effect(() => {
      const state = this.roomState();
      if (!state) { this.previousTurnCue = ''; this.previousRoundCue = ''; return; }
      if (state.status === 'IN_PROGRESS' && !this.isAnimating() && !state.flipThreeActive) {
        const key = `${state.roomId}:${state.roundNumber}:${state.currentTurnPlayerId}`;
        if (key !== this.previousTurnCue) {
          this.previousTurnCue = key;
          if (state.currentTurnPlayerId === this.session.myPlayerId()) untracked(() => this.haptics.cue('turn'));
        }
      }
      if (state.status === 'ROUND_SUMMARY' || state.status === 'GAME_OVER') {
        const key = `${state.roomId}:${state.roundNumber}`;
        if (key !== this.previousRoundCue) {
          this.previousRoundCue = key;
          untracked(() => this.haptics.cue('round'));
        }
      }
    });
    effect(() => {
      const interrupt = this.targetInterrupt();
      untracked(() => {
        this.selectedTargetId.set(null);
        if (interrupt?.sourcePlayerId === this.session.myPlayerId()) this.closeDrawers();
      });
    });
    effect(() => {
      const state = this.session.roomState();
      untracked(() => {
        this.isFlippingCard.set(false);
        if (this.pendingInputTimer) clearTimeout(this.pendingInputTimer);
        this.pendingInputTimer = null;
        this.presentation.update(state);
      });
    });
    effect(() => {
      if (!this.botDifficulty()) return;
      const state = this.session.roomState();
      const ready = !this.isAnimating() && !!state && this.roomState() === state;
      untracked(() => this.coordinator.setOfflineBotsPresentationReady(ready));
    });

    // Sound follows the visible card instead of the incoming server packet.
    effect(() => {
      if (this.centerReveal() && typeof window !== 'undefined') sounds.playCardFlip();
    });
    // Measure the real deck/slot positions, including responsive and landscape layouts.
    afterRenderEffect(() => {
      if (!this.centerReveal()) return;
      const deck = this.deckPile()?.nativeElement.getBoundingClientRect();
      const slot = this.openCardSlot()?.nativeElement;
      if (!deck || !slot) return;
      const target = slot.getBoundingClientRect();
      slot.style.setProperty('--deal-x', `${deck.x + deck.width / 2 - target.x - target.width / 2}px`);
      slot.style.setProperty('--deal-y', `${deck.y + deck.height / 2 - target.y - target.height / 2}px`);
      slot.style.setProperty('--deal-scale', `${deck.width / target.width}`);
    });
    afterRenderEffect((cleanup) => {
      this.preferences.width();
      const board = this.tableBoard()?.nativeElement;
      const grid = this.playerGrid()?.nativeElement;
      if (!board || !grid) return;
      const measure = () => {
        const top = grid.getBoundingClientRect().top - board.getBoundingClientRect().top + board.scrollTop;
        this.gridAvailableHeight.set(Math.max(0, board.clientHeight - top - parseFloat(getComputedStyle(board).paddingBottom || '0')));
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(board);
      const stage = board.querySelector('.table-stage');
      if (stage) observer.observe(stage);
      cleanup(() => observer.disconnect());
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

      this.scheduleEffect(() => {
        const c = this.confettiCanvas();
        if (c?.nativeElement) {
          this.confetti.init(c.nativeElement);
        }
      }, 50);
    }
  }

  ngOnDestroy(): void {
    if (this.botDifficulty()) this.coordinator.leaveSession();
    this.presentation.dispose();
    this.clearTransientEffects();
    if (this.clockInterval) clearInterval(this.clockInterval);
  }

  private scheduleEffect(callback: () => void, delay: number): void {
    const timer = setTimeout(() => { this.fxTimers.delete(timer); callback(); }, delay);
    this.fxTimers.add(timer);
  }

  private clearTransientEffects(): void {
    for (const timer of this.fxTimers) clearTimeout(timer);
    this.fxTimers.clear();
    if (this.pendingInputTimer) clearTimeout(this.pendingInputTimer);
    this.pendingInputTimer = null;
    this.isFlippingCard.set(false);
    this.isScreenShaking.set(false);
    this.isRedFlashing.set(false);
    this.floatingScore.set(null);
  }

  private lockPendingInput(): void {
    this.isFlippingCard.set(true);
    // Release on the response; allow retry if the connection never replies.
    this.pendingInputTimer = setTimeout(() => {
      this.isFlippingCard.set(false);
      this.pendingInputTimer = null;
    }, 5000);
  }

  handleKeyboard(event: KeyboardEvent): void {
    if (event.code === 'Escape') {
      this.selectedTargetId.set(null);
      this.closeDrawers();
      this.showRulesModal.set(false);
      this.showLifetimeStatsModal.set(false);
      return;
    }
    const tag = (event.target as HTMLElement)?.tagName?.toLowerCase();
    if (event.repeat || (event.target as HTMLElement)?.isContentEditable ||
      ['input', 'textarea', 'select', 'button', 'a'].includes(tag)) return;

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
    }
  }

  openOfflineModes(): void {
    sounds.playClick();
    this.coordinator.leaveSession();
    this.closeDrawers();
    this.screenView.set('OFFLINE_MODES');
  }

  openOfflineSetup(): void {
    sounds.playClick();
    this.screenView.set('OFFLINE_SETUP');
  }

  openBotsSetup(): void {
    sounds.playClick();
    this.screenView.set('BOTS_SETUP');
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
    this.presentation.dispose();
    this.clearTransientEffects();
    this.coordinator.leaveSession();
    this.screenView.set('HOME');
  }

  onStartOfflineMatch(result: SetupResult): void {
    sounds.playClick();
    this.presentation.dispose();
    this.clearTransientEffects();
    this.coordinator.activateOfflineMode(result);
    this.screenView.set('BOARD');
  }

  onStartBotsMatch(result: OfflineBotsConfig): void {
    sounds.playClick();
    this.closeDrawers();
    this.presentation.dispose();
    this.clearTransientEffects();
    this.coordinator.activateOfflineBots(result);
    this.screenView.set('BOARD');
  }

  toggleSound(): void {
    const muted = sounds.toggleMute();
    this.isMuted.set(muted);
    if (!muted) {
      sounds.playClick();
    }
  }

  toggleDrawer(drawer: 'matrix' | 'feed' | 'history' | 'leaderboard' | 'settings'): void {
    sounds.playClick();
    this.activeDrawer.update((cur) => (cur === drawer ? null : drawer));
  }

  closeDrawers(): void {
    this.activeDrawer.set(null);
  }

  onHit(): void {
    if (!this.canFlip()) return;

    this.lockPendingInput();
    this.session.hit();
  }

  onStay(): void {
    if (!this.canStay()) return;

    const player = this.activePlayer();
    if (!player) return;

    this.lockPendingInput();
    this.session.bank();
  }

  onSelectActionTarget(targetPlayerId: string): void {
    if (!this.canChooseTarget() || !this.targetInterrupt()?.eligibleTargetIds.includes(targetPlayerId)) return;
    sounds.playClick();
    this.selectedTargetId.set(null);
    this.lockPendingInput();
    this.session.selectActionTarget(targetPlayerId);
  }

  onChooseTableTarget(targetPlayerId: string, event: MouseEvent): void {
    if (!this.canChooseTarget() || !this.targetInterrupt()?.eligibleTargetIds.includes(targetPlayerId)) return;
    const touch = (event as PointerEvent).pointerType === 'touch' || window.innerWidth < 768 ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (touch) {
      sounds.playClick();
      this.selectedTargetId.set(targetPlayerId);
    } else {
      this.onSelectActionTarget(targetPlayerId);
    }
  }

  onNextRound(): void {
    sounds.playClick();
    this.session.startNextRound();
  }

  onRestartMatch(): void {
    sounds.playClick();
    this.confetti.clear();
    this.presentation.dispose();
    this.clearTransientEffects();
    this.session.restartMatch();
  }

  copyRoomInvite(roomId: string): void {
    const link = this.runtimeConfig.buildInviteLink(roomId);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(link);
      this.copiedBoardRoomInvite.set(true);
      this.scheduleEffect(() => this.copiedBoardRoomInvite.set(false), 2000);
    }
  }

  private playPresentationEvent(event: ActionFeedEntry): void {
    if (event.draw && event.card?.category !== 'ACTION') sounds.playCardSlide();
    if (event.type === 'BUST') {
      sounds.playBustBuzzer();
      if (!this.isOnlineMode() || event.actorId === this.session.myPlayerId()) this.haptics.cue('bust');
      this.triggerBustVFX();
    } else if (event.type === 'BANK') {
      sounds.playBankChime();
      const player = this.roomState()?.players.find((p) => p.id === event.actorId);
      if (player && typeof window !== 'undefined') {
        this.floatingScore.set({ text: `+${player.roundScore}`, x: window.innerWidth / 2, y: window.innerHeight * 0.45 });
        this.scheduleEffect(() => this.floatingScore.set(null), 1200);
      }
    } else if (event.type === 'ROUND_END') {
      if (event.message.includes('JACKPOT')) {
        sounds.playFlip7Fanfare();
        if (!this.motion.reduced()) this.confetti.triggerFlipSevenBurst();
      } else if (event.message.includes('MATCH OVER')) {
        sounds.playFlip7Fanfare();
        if (!this.motion.reduced()) this.confetti.triggerWinnerCelebration();
      }
    } else if (event.type === 'ACTION_TRIGGER') {
      if (event.message.includes('saved')) sounds.playShieldSaved();
      else if (event.targetId && event.card?.actionType === 'FREEZE') sounds.playFreezeEffect();
    }
  }

  private triggerBustVFX(): void {
    if (this.motion.reduced()) return;
    this.isScreenShaking.set(true);
    this.isRedFlashing.set(true);
    this.scheduleEffect(() => this.isScreenShaking.set(false), 450);
    this.scheduleEffect(() => this.isRedFlashing.set(false), 450);
  }
}
