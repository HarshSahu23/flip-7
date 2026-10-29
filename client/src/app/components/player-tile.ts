import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  viewChild,
  inject,
  OnChanges,
  OnDestroy,
  computed,
  input,
  signal,
} from '@angular/core';
import { Card, PlayerState } from '@flip7/shared';
import { CardView } from './card-view';
import { TABLE_TIMING } from '../game/table-presentation';
import { MotionPreferencesService } from '../game/motion-preferences.service';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-player-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardView, MatIconModule],
  host: {
    class: 'block h-full min-w-0',
  },
  template: `
    @if (player(); as p) {
      <div class="relative pt-2.5 h-full min-h-0 flex flex-col select-none">
        <!-- =============================================================== -->
        <!-- TOP-RIGHT INTERSECTING HEARTS (1 base heart + 1 for 2nd Chance) -->
        <!-- =============================================================== -->
        <div
          class="absolute top-0 right-3.5 z-30 flex items-center gap-1 pointer-events-none"
          [title]="p.hasSecondChance ? '2 Lives (Second Chance Active)' : '1 Life'"
        >
          @if (p.status === 'BUSTED' && isBustSettled()) {
            <div
              class="w-6 h-6 rounded-full bg-[#fffdf8] border-2 border-[#e2bfb9] shadow-sm flex items-center justify-center text-[#8e706b]"
            >
              <mat-icon class="text-[15px] leading-none">heart_broken</mat-icon>
            </div>
          } @else {
            <!-- Base Heart (Always present for active/banked/frozen players) -->
            <div
              class="w-6 h-6 rounded-full bg-[#fffdf8] border-2 border-[#e2bfb9] shadow-[0_2px_6px_rgba(174,41,27,0.22)] flex items-center justify-center text-[#e04d3a]"
            >
              <mat-icon class="text-[15px] leading-none">favorite</mat-icon>
            </div>

            <!-- Second Chance Extra Heart -->
            @if (p.hasSecondChance) {
              <div
                class="w-6 h-6 rounded-full bg-[#fffdf8] border-2 border-[#e04d3a]/60 shadow-[0_2px_8px_rgba(224,77,58,0.35)] flex items-center justify-center text-[#ae291b] animate-heart-pop"
              >
                <mat-icon class="text-[15px] leading-none">favorite</mat-icon>
              </div>
            }
          }
        </div>

        <!-- =============================================================== -->
        <!-- PLAYER MAT BODY                                                 -->
        <!-- =============================================================== -->
        <div
          class="relative flex-1 min-h-0 flex flex-col justify-between player-mat rounded-xl transition-colors duration-200"
          [class]="containerClasses()"
          [style.borderColor]="activeBorderColor()"
          [style.boxShadow]="activeBoxShadow()"
        >
          <!-- FROZEN ICY TEXTURE OVERLAY -->
          @if (p.status === 'FROZEN') {
            <div class="absolute inset-0 pointer-events-none z-0 frozen-ice-overlay animate-freeze-in">
              <div class="absolute -top-3 -left-3 text-[#38bdf8]/25">
                <mat-icon class="text-4xl">ac_unit</mat-icon>
              </div>
              <div class="absolute -bottom-3 -right-2 text-[#0284c7]/20">
                <mat-icon class="text-5xl">ac_unit</mat-icon>
              </div>
            </div>
          }

          <!-- FLIP THREE POWERUP DYNAMIC TEXTURE OVERLAY -->
          @if (showFlipThreePowerup()) {
            <div class="absolute inset-0 pointer-events-none z-0 flip3-powerup-overlay"></div>
          }

          <!-- Top Row: Avatar (with Dealer Star/Serrated Seal), Name, & Top-Right Score -->
          <div class="flex items-center justify-between gap-2 relative z-10 shrink-0">
            <div class="flex items-center gap-2.5 min-w-0">
              <!-- Circle Avatar with Optional Dealer Serrated Seal & Star -->
              <div
                class="relative w-8 h-8 sm:w-9 sm:h-9 shrink-0 flex items-center justify-center"
                [title]="isDealer() ? p.displayName + ' (Current Round Dealer)' : p.displayName"
              >
                @if (isDealer()) {
                  <!-- Serrated Dealer Seal Ring -->
                  <svg
                    viewBox="0 0 44 44"
                    class="absolute -inset-1 w-[calc(100%+8px)] h-[calc(100%+8px)] text-[#f4a261] drop-shadow-[0_1px_2px_rgba(30,27,24,0.25)]"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      stroke="#8b4c11"
                      stroke-width="1.2"
                      d="M22 1 L25.2 4.4 L29.8 2.5 L31.5 7 L36.4 6.9 L36.3 11.8 L41 13.5 L39.1 18.1 L42.5 21.3 L39.1 24.5 L41 29.1 L36.3 30.8 L36.4 35.7 L31.5 35.6 L29.8 40.1 L25.2 38.2 L22 41.6 L18.8 38.2 L14.2 40.1 L12.5 35.6 L7.6 35.7 L7.7 30.8 L3 29.1 L4.9 24.5 L1.5 21.3 L4.9 18.1 L3 13.5 L7.7 11.8 L7.6 6.9 L12.5 7 L14.2 2.5 L18.8 4.4 Z"
                    />
                  </svg>
                }

                <div
                  class="w-full h-full rounded-full flex items-center justify-center font-bold text-white shadow-xs border-2 border-white relative z-10 transition-shadow"
                  [style.boxShadow]="isActiveTurn() ? '0 0 0 3px ' + p.color : null"
                  [style.backgroundColor]="p.color"
                >
                  <mat-icon class="text-sm">person</mat-icon>
                </div>

                @if (isDealer()) {
                  <div
                    class="absolute -bottom-1 -right-1 z-20 w-4 h-4 rounded-full bg-[#8b4c11] border border-[#fffdf8] text-[#ffdcc4] flex items-center justify-center shadow-xs"
                    title="Dealer"
                  >
                    <mat-icon class="text-[10px] leading-none">star</mat-icon>
                  </div>
                }
              </div>

              <!-- Player Name & Online Connection / Turn Timer -->
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h3 class="font-display font-bold text-xs sm:text-sm text-[#1e1b18] truncate tracking-tight">
                    {{ p.displayName }}
                  </h3>
                  @if (isMyPlayer()) {
                    <span class="text-[10px] font-stamp font-bold text-[#ae291b] shrink-0">
                      · YOU
                    </span>
                  }
                </div>

                <div class="flex items-center gap-1.5 text-[10px] text-[#5a413d] font-stamp">
                  @if (isOnline()) {
                    <span
                      class="inline-flex items-center gap-1 font-bold"
                      [class]="p.isConnected ? 'text-[#2a9d8f]' : 'text-[#ba1a1a]'"
                    >
                      <span
                        class="w-1.5 h-1.5 rounded-full"
                        [class]="p.isConnected ? 'bg-[#2a9d8f]' : 'bg-[#ba1a1a]'"
                      ></span>
                      <span>{{ p.isConnected ? 'Ready' : 'Offline' }}</span>
                    </span>
                  } @else if (isDealer()) {
                    <span class="text-[#8b4c11] font-bold uppercase tracking-wider text-[9px]">Dealer</span>
                  }

                  @if (isOnline() && isActiveTurn() && turnRemainingSeconds() !== null) {
                    <span aria-hidden="true">·</span>
                    <span
                      class="inline-flex items-center gap-0.5 font-bold tabular-nums"
                      [class]="(turnRemainingSeconds() ?? 30) <= 8 ? 'text-[#ba1a1a] animate-pulse' : 'text-[#ae291b]'"
                    >
                      <mat-icon class="text-[11px] leading-none">timer</mat-icon>
                      <span>{{ turnRemainingSeconds() }}s</span>
                    </span>
                  }
                </div>
              </div>
            </div>

            <!-- Top-Right: Total Match Score (Moved from under name) -->
            <div class="flex flex-col items-end shrink-0 pt-1 tabular-nums">
              <div class="flex items-baseline gap-1">
                <span class="font-stamp text-[10px] uppercase tracking-wider text-[#8e706b] font-bold">Score:</span>
                <strong class="text-[#1e1b18] font-display font-black text-sm sm:text-base leading-none">
                  {{ p.totalScore }}
                </strong>
                <span class="text-[10px] text-[#8e706b] font-stamp font-bold">pts</span>
              </div>
            </div>
          </div>

          <!-- Center: Round Potential Score & Flip 7 Gauge / Status -->
          <div
            class="my-1.5 px-2.5 py-1 rounded-lg border flex items-center justify-between relative z-10 shadow-inner tabular-nums shrink-0 transition-colors"
            [class]="roundBarClasses()"
          >
            <div class="flex items-center gap-2">
              <div class="flex flex-col">
                <span class="text-[8px] sm:text-[9px] uppercase font-stamp font-bold tracking-wider text-[#8e706b] leading-tight">
                  Round Value
                </span>
                <div class="flex items-baseline gap-1">
                  <span
                    class="text-base sm:text-lg font-display font-extrabold tracking-tight leading-none"
                    [class.text-[#ae291b]]="p.status === 'ACTIVE'"
                    [class.text-[#2a9d8f]]="p.status === 'BANKED' || p.status === 'FLIP_7_WINNER'"
                    [class.text-[#0284c7]]="p.status === 'FROZEN'"
                    [class.text-[#8e706b]]="p.status === 'BUSTED'"
                  >
                    {{ p.status === 'BUSTED' && !isBustSettled() ? preBustScore() : p.roundScore }}
                  </span>
                  <span class="text-[8px] text-[#8e706b] font-stamp">PTS</span>
                </div>
              </div>

              @if (showFlipThreePowerup()) {
                <div class="px-2 py-0.5 rounded bg-[#7209b7] text-[#ffdcc4] font-stamp font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow-xs animate-pulse">
                  <mat-icon class="text-[11px] leading-none">bolt</mat-icon>
                  <span>FLIP 3 ({{ flipThreeRemaining() || 1 }})</span>
                </div>
              } @else if (p.status === 'FROZEN') {
                <div class="px-2 py-0.5 rounded bg-[#0284c7]/15 border border-[#38bdf8]/60 text-[#0369a1] font-stamp font-bold text-[9px] uppercase tracking-wider flex items-center gap-1">
                  <mat-icon class="text-[11px] leading-none">ac_unit</mat-icon>
                  <span>FROZEN</span>
                </div>
              } @else if (p.status === 'BANKED' || p.status === 'FLIP_7_WINNER') {
                <div class="px-2 py-0.5 rounded bg-[#2a9d8f]/15 border border-[#2a9d8f]/40 text-[#175d54] font-stamp font-bold text-[9px] uppercase tracking-wider flex items-center gap-1">
                  <mat-icon class="text-[11px] leading-none">check_circle</mat-icon>
                  <span>{{ p.status === 'FLIP_7_WINNER' ? 'FLIP 7!' : 'BANKED' }}</span>
                </div>
              }
            </div>

            <!-- Flip 7 Gauge (Unique number cards count towards 7) -->
            <div class="flex flex-col items-end">
              <div class="flex items-center gap-1 text-[9px] sm:text-[10px] font-stamp font-bold text-[#1e1b18]">
                <mat-icon class="text-xs text-[#f4a261]">stars</mat-icon>
                <span>{{ uniqueNumberCount() }}/7 UNIQUE</span>
              </div>
              <div class="flex items-center gap-1 mt-0.5">
                @for (idx of [0, 1, 2, 3, 4, 5, 6]; track idx) {
                  <div
                    class="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full transition-all duration-200"
                    [class]="idx < uniqueNumberCount() ? 'bg-[#ae291b] shadow-xs scale-110' : 'bg-[#e0d9d3] border border-[#8e706b]/20'"
                  ></div>
                }
              </div>
            </div>
          </div>

          <!-- Cards wrap when their visible ranks would otherwise become too narrow. -->
          <div class="relative z-10 flex-1 min-h-0 flex flex-col justify-end pt-0.5">
            <div class="flex items-center justify-between text-[9px] sm:text-[10px] text-[#8e706b] font-stamp mb-1 px-0.5 tabular-nums shrink-0">
              <span>HAND ({{ visibleCards().length }})</span>
              @if (p.hasFlipSevenBonus || p.status === 'FLIP_7_WINNER') {
                <span class="text-[#ae291b] font-bold flex items-center gap-0.5">
                  <mat-icon class="text-xs">emoji_events</mat-icon> +15 FLIP 7 BONUS!
                </span>
              } @else if (isBustRevealing()) {
                <span class="text-[#ae291b] font-bold uppercase tracking-wider">
                  Duplicate Drawn — Bust!
                </span>
              }
            </div>

            @if (visibleCards().length === 0) {
              <div class="h-[65px] sm:h-[74px] rounded-lg border border-dashed border-[#8e706b]/30 bg-[#f4ece7]/50 flex items-center justify-center text-[#8e706b] text-xs font-stamp">
                @if (p.status === 'BUSTED') {
                  <span class="text-[#ae291b] font-bold flex items-center gap-1">
                    <mat-icon class="text-sm">close</mat-icon> BUSTED (0 PTS)
                  </span>
                } @else {
                  <span>Dealing card...</span>
                }
              </div>
            } @else {
              <div #handSpread class="hand-spread" [style.gridTemplateColumns]="handGridColumns()">
                @for (card of visibleCards(); track card.id; let idx = $index) {
                  <div
                    class="hand-card animate-card-slide-in"
                    [style.zIndex]="isBustCardAtIndex(idx, card) ? 35 : idx + 1"
                  >
                    <div [class.animate-bust-card-pop]="isBustCardAtIndex(idx, card) && isBustRevealing()">
                    <app-card-view
                      [card]="card"
                      [size]="cardSize()"
                      [isBusted]="p.status === 'BUSTED' && isBustSettled()"
                      [isBustingCard]="isBustCardAtIndex(idx, card)"
                    />
                    </div>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Busted Stamped Overlay (Shown AFTER the busting card slide-up animation completes) -->
          @if (p.status === 'BUSTED' && isBustSettled()) {
            <div class="absolute inset-0 bg-[#fff8f4]/60 backdrop-blur-[0.5px] flex flex-col items-center justify-center z-20 pointer-events-none animate-modal-in">
              <div class="border-2 border-[#ae291b] bg-[#fffdf8]/95 text-[#ae291b] px-4 py-1 rounded font-display font-black tracking-widest text-sm sm:text-base uppercase rotate-[-8deg] shadow-md">
                BUSTED &bull; 0 PTS
              </div>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class PlayerTile implements OnChanges, OnDestroy {
  private readonly motion = inject(MotionPreferencesService);
  player = input.required<PlayerState>();
  isActiveTurn = input<boolean>(false);
  isDealer = input<boolean>(false);
  isInitialDeal = input<boolean>(false);
  isMyPlayer = input<boolean>(false);
  isOnline = input<boolean>(false);
  targetScore = input<number>(200);
  totalPlayers = input<number>(3);
  isFlipThreeTarget = input<boolean>(false);
  flipThreeRemaining = input<number>(0);
  turnRemainingSeconds = input<number | null>(null);

  // Two-stage bust reveal state: first slide up the busting card, then mark as busted
  isBustRevealing = signal<boolean>(false);
  isBustSettled = signal<boolean>(false);
  private previousStatus: PlayerState['status'] | null = null;
  preBustScore = signal(0);
  private previousRoundScore = 0;
  private lastHandKey = '';
  handSpread = viewChild<ElementRef<HTMLElement>>('handSpread');
  private handWidth = signal(240);
  private bustRevealTimer: ReturnType<typeof setTimeout> | null = null;

  // Keep Flip Three powerup glow visible until the 3rd card finishes its flip animation
  flipThreeLinger = signal<boolean>(false);
  private flipThreeLingerTimer: ReturnType<typeof setTimeout> | null = null;

  visibleCards = computed<Card[]>(() => {
    const p = this.player();
    if (!p) return [];
    return p.roundCards;
  });

  showFlipThreePowerup = computed(() => {
    const p = this.player();
    if (!p || (p.status === 'BUSTED' && this.isBustSettled())) return false;
    return this.isFlipThreeTarget() || this.flipThreeLinger();
  });

  // Measure the hand itself; player count is not a reliable proxy for mat width.
  cardSize = computed<'xs' | 'small'>(() => this.handWidth() < 220 ? 'xs' : 'small');
  handGridColumns = computed(() => {
    const count = this.visibleCards().length;
    const cardWidth = this.cardSize() === 'xs' ? 42 : 48;
    const width = Math.max(cardWidth, this.handWidth());
    // Preserve at least 22px of every card's rank, then wrap onto another row.
    const columns = Math.max(1, Math.min(count, Math.floor((width - cardWidth) / 22) + 1));
    const step = columns <= 1 ? cardWidth : Math.min(cardWidth + 6, (width - cardWidth) / (columns - 1));
    return `repeat(${columns}, ${step}px)`;
  });

  constructor() {
    afterRenderEffect((onCleanup) => {
      const hand = this.handSpread()?.nativeElement;
      if (!hand) return;
      this.handWidth.set(hand.clientWidth);
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => this.handWidth.set(Math.floor(entry.contentRect.width)));
      observer.observe(hand);
      onCleanup(() => observer.disconnect());
    });
  }

  uniqueNumberCount = computed(() => {
    const p = this.player();
    if (!p || (p.status === 'BUSTED' && this.isBustSettled())) return 0;
    const nums = new Set(
      this.visibleCards()
        .filter((c) => c.category === 'NUMBER' && typeof c.numberValue === 'number')
        .map((c) => c.numberValue as number)
    );
    return nums.size;
  });

  ngOnChanges(): void {
    const p = this.player();
    if (!p) return;

    // Detect transition into BUSTED so we slide up the busting card BEFORE marking busted
    const handKey = p.roundCards.map((c) => c.id).join(',');
    if (p.status === 'BUSTED' && (this.previousStatus !== 'BUSTED' || handKey !== this.lastHandKey)) {
      if (this.bustRevealTimer) clearTimeout(this.bustRevealTimer);
      this.preBustScore.set(this.previousRoundScore);
      this.isBustRevealing.set(true);
      this.isBustSettled.set(false);
      this.bustRevealTimer = setTimeout(() => {
        this.isBustRevealing.set(false);
        this.isBustSettled.set(true);
        this.bustRevealTimer = null;
      }, this.motion.reduced() ? 0 : TABLE_TIMING.hand + TABLE_TIMING.bust);
    } else if (p.status !== 'BUSTED') {
      if (this.bustRevealTimer) {
        clearTimeout(this.bustRevealTimer);
        this.bustRevealTimer = null;
      }
      this.isBustRevealing.set(false);
      this.isBustSettled.set(false);
    }
    this.previousStatus = p.status;
    this.previousRoundScore = p.roundScore;
    this.lastHandKey = handKey;

    // Handle Flip Three powerup linger so animation stays until the 3rd card finishes flipping
    if (this.isFlipThreeTarget()) {
      if (this.flipThreeLingerTimer) {
        clearTimeout(this.flipThreeLingerTimer);
        this.flipThreeLingerTimer = null;
      }
      this.flipThreeLinger.set(true);
    } else if (this.flipThreeLinger()) {
      if (!this.flipThreeLingerTimer) {
        this.flipThreeLingerTimer = setTimeout(() => {
          this.flipThreeLinger.set(false);
          this.flipThreeLingerTimer = null;
        }, TABLE_TIMING.hand + TABLE_TIMING.beat);
      }
    }
  }

  ngOnDestroy(): void {
    if (this.bustRevealTimer) clearTimeout(this.bustRevealTimer);
    if (this.flipThreeLingerTimer) clearTimeout(this.flipThreeLingerTimer);
  }

  isBustCardAtIndex(idx: number, card: Card): boolean {
    const p = this.player();
    if (!p || p.status !== 'BUSTED') return false;
    const cards = this.visibleCards();
    if (cards.length === 0) return false;
    // The last card in roundCards is the card that caused the bust
    if (idx === cards.length - 1) return true;
    // Also highlight the matching duplicate while revealing
    const lastCard = cards[cards.length - 1];
    if (
      this.isBustRevealing() &&
      card.category === 'NUMBER' &&
      lastCard.category === 'NUMBER' &&
      card.numberValue === lastCard.numberValue
    ) {
      return true;
    }
    return false;
  }

  activeBorderColor(): string | undefined {
    const p = this.player();
    if (this.showFlipThreePowerup() || p.status === 'FROZEN') {
      return undefined;
    }
    if (this.isActiveTurn()) {
      return p.color;
    }
    return undefined;
  }

  activeBoxShadow(): string | undefined {
    const p = this.player();
    if (this.showFlipThreePowerup() || p.status === 'FROZEN') {
      return undefined;
    }
    if (this.isActiveTurn()) {
      return `0 8px 22px -4px ${p.color}40, 0 0 0 2px ${p.color}30`;
    }
    return undefined;
  }

  containerClasses(): string {
    const p = this.player();
    const pad = this.totalPlayers() > 4 ? 'p-2.5' : 'p-3';

    if (this.showFlipThreePowerup()) {
      return `${pad} bg-[#fffdf8] border-2 border-[#7209b7] flip3-powerup-mat`;
    }

    if (p.status === 'FROZEN') {
      return `${pad} frozen-player-mat border-2 border-[#38bdf8]`;
    }

    if (this.isActiveTurn()) {
      return `${pad} bg-[#fffdf8] border-2`;
    }

    if (p.status === 'BANKED' || p.status === 'FLIP_7_WINNER') {
      return `${pad} bg-[#fffdf8] border-2 border-[#2a9d8f]/50 shadow-xs`;
    }

    if (p.status === 'BUSTED') {
      return `${pad} bg-[#fffdf8] border-2 border-[#ae291b]/45 ${this.isBustSettled() ? 'opacity-85' : ''}`;
    }

    return `${pad} bg-[#fffdf8] border-2 border-[#e2bfb9]/80 shadow-xs`;
  }

  roundBarClasses(): string {
    const p = this.player();
    if (this.showFlipThreePowerup()) {
      return 'bg-[#f3e8ff]/80 border-[#7209b7]/40';
    }
    if (p.status === 'FROZEN') {
      return 'bg-[#e0f2fe]/80 border-[#38bdf8]/50';
    }
    return 'bg-[#faf2ed] border-[#e2bfb9]/40';
  }
}
