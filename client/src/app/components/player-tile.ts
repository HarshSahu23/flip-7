import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PlayerState } from '@flip7/shared';
import { CardView } from './card-view';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-player-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardView, MatIconModule],
  template: `
    @if (player(); as p) {
      <div
        class="relative flex flex-col justify-between player-mat rounded-xl border transition-all duration-300 p-3 h-full overflow-hidden select-none bg-[#fffdf8]"
        [class]="containerClasses()"
      >
        <!-- Active Turn Spotlight Top Edge Indicator -->
        @if (isActiveTurn()) {
          <div class="absolute top-0 left-0 right-0 h-1 bg-[#E04D3A]"></div>
        }

        <!-- Top Row: Avatar, Name, Total Score & Status -->
        <div class="flex items-center justify-between gap-2 relative z-10">
          <div class="flex items-center gap-2 min-w-0">
            <div
              class="w-8 h-8 rounded-full flex items-center justify-center font-bold text-white shadow-sm shrink-0 border border-white/60 relative"
              [style.backgroundColor]="p.color"
            >
              <mat-icon class="text-sm">person</mat-icon>
            </div>

            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <h3 class="font-display font-bold text-sm text-[#1e1b18] truncate tracking-tight">
                  {{ p.displayName }}
                </h3>
                @if (isMyPlayer()) {
                  <span class="text-[10px] font-stamp font-bold text-[#ae291b]">
                    · YOU
                  </span>
                }
                @if (isDealer()) {
                  <span class="text-[10px] font-stamp font-bold text-[#8b4c11]">
                    · DEALER
                  </span>
                }
              </div>
              <div class="flex items-center gap-1 text-[11px] text-[#5a413d] tabular-nums">
                <span class="font-stamp text-[10px] uppercase tracking-wider">Score:</span>
                <strong class="text-[#1e1b18] font-display font-extrabold text-xs">{{ p.totalScore }}</strong>
                <span class="text-[9px] text-[#8e706b]">pts</span>
                @if (isOnline() && !p.isConnected) {
                  <span class="text-[10px] text-[#ba1a1a] font-stamp font-bold ml-1">· Offline</span>
                }
              </div>
            </div>
          </div>

          <!-- Status & Shield Indicators -->
          <div class="flex items-center gap-1.5 shrink-0">
            @if (p.hasSecondChance) {
              <div
                class="flex items-center gap-0.5 text-[#2a9d8f] text-[10px] font-stamp font-bold"
                title="Second Chance Shield Active"
              >
                <mat-icon class="text-xs scale-75">shield</mat-icon>
                <span>Shield</span>
              </div>
            }

            <span
              class="px-2 py-0.5 rounded-md text-[10px] font-stamp font-bold uppercase tracking-wider border flex items-center gap-1 whitespace-nowrap shrink-0"
              [class]="statusBadgeClasses()"
            >
              @if (p.status === 'ACTIVE' && isActiveTurn()) {
                <span>{{ isInitialDeal() ? 'Dealing' : 'Active Turn' }}</span>
              } @else if (p.status === 'BANKED' || p.status === 'FLIP_7_WINNER') {
                <mat-icon class="text-[11px] scale-75">check_circle</mat-icon>
                <span>{{ p.status === 'FLIP_7_WINNER' ? 'Flip 7!' : 'Banked' }}</span>
              } @else if (p.status === 'BUSTED') {
                <mat-icon class="text-[11px] scale-75">cancel</mat-icon>
                <span>Busted</span>
              } @else if (p.status === 'FROZEN') {
                <mat-icon class="text-[11px] scale-75">ac_unit</mat-icon>
                <span>Frozen</span>
              } @else {
                <span>Ready</span>
              }
            </span>
          </div>
        </div>

        <!-- Center: Round Potential Score vs Flip 7 Gauge -->
        <div class="my-2 px-3 py-1.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/40 flex items-center justify-between relative z-10 shadow-inner tabular-nums">
          <div class="flex flex-col">
            <span class="text-[9px] uppercase font-stamp font-bold tracking-wider text-[#8e706b]">Round Value</span>
            <div class="flex items-baseline gap-1">
              <span
                class="text-xl font-display font-extrabold tracking-tight leading-none"
                [class.text-[#ae291b]]="p.status === 'ACTIVE'"
                [class.text-[#2a9d8f]]="p.status === 'BANKED' || p.status === 'FROZEN' || p.status === 'FLIP_7_WINNER'"
                [class.text-[#8e706b]]="p.status === 'BUSTED'"
              >
                {{ p.status === 'BUSTED' ? '0' : (p.roundScore || 0) }}
              </span>
              <span class="text-[9px] text-[#8e706b] font-stamp">PTS</span>
            </div>
          </div>

          <!-- Flip 7 Gauge (Unique number cards count towards 7) -->
          <div class="flex flex-col items-end">
            <div class="flex items-center gap-1 text-[10px] font-stamp font-bold text-[#1e1b18]">
              <mat-icon class="text-xs text-[#f4a261]">stars</mat-icon>
              <span>{{ uniqueNumberCount() }}/7 UNIQUE</span>
            </div>
            <div class="flex items-center gap-1 mt-1">
              @for (idx of [0, 1, 2, 3, 4, 5, 6]; track idx) {
                <div
                  class="w-2 h-2 rounded-full transition-all duration-200"
                  [class]="idx < uniqueNumberCount() ? 'bg-[#ae291b] shadow-sm scale-110' : 'bg-[#e0d9d3] border border-[#8e706b]/20'"
                ></div>
              }
            </div>
          </div>
        </div>

        <!-- Bottom: Real Mini Card Spread -->
        <div class="relative z-10 flex-1 flex flex-col justify-end">
          <div class="flex items-center justify-between text-[10px] text-[#8e706b] font-stamp mb-1 px-0.5 tabular-nums">
            <span>HAND ({{ p.roundCards.length }})</span>
            @if (p.hasFlipSevenBonus || p.status === 'FLIP_7_WINNER') {
              <span class="text-[#ae291b] font-bold flex items-center gap-0.5">
                <mat-icon class="text-xs">emoji_events</mat-icon> +15 FLIP 7 BONUS!
              </span>
            }
          </div>

          @if (p.roundCards.length === 0) {
            <div class="h-14 rounded-lg border border-dashed border-[#8e706b]/30 bg-[#f4ece7]/50 flex items-center justify-center text-[#8e706b] text-xs font-stamp">
              @if (p.status === 'BUSTED') {
                <span class="text-[#ae291b] font-bold flex items-center gap-1">
                  <mat-icon class="text-sm">close</mat-icon> BUSTED (0 PTS)
                </span>
              } @else {
                <span>Awaiting draw</span>
              }
            </div>
          } @else {
            <div class="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
              @for (card of p.roundCards; track card.id) {
                <div class="shrink-0 transition-transform hover:-translate-y-1">
                  <app-card-view [card]="card" size="small" [isBusted]="p.status === 'BUSTED'" />
                </div>
              }
            </div>
          }
        </div>

        <!-- Busted Stamped Overlay -->
        @if (p.status === 'BUSTED') {
          <div class="absolute inset-0 bg-[#fff8f4]/80 backdrop-blur-[1px] flex flex-col items-center justify-center z-20 pointer-events-none">
            <div class="border-2 border-[#ae291b] text-[#ae291b] px-4 py-1 rounded font-display font-black tracking-widest text-base uppercase rotate-[-8deg] shadow-sm">
              BUSTED &bull; 0 PTS
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class PlayerTile {
  player = input.required<PlayerState>();
  isActiveTurn = input<boolean>(false);
  isDealer = input<boolean>(false);
  isInitialDeal = input<boolean>(false);
  isMyPlayer = input<boolean>(false);
  isOnline = input<boolean>(false);
  targetScore = input<number>(200);

  uniqueNumberCount = computed(() => {
    const p = this.player();
    if (!p || p.status === 'BUSTED') return 0;
    const nums = new Set(
      p.numberCards
        .filter((c) => c.category === 'NUMBER' && typeof c.numberValue === 'number')
        .map((c) => c.numberValue as number)
    );
    return nums.size;
  });

  containerClasses(): string {
    const p = this.player();
    const active = this.isActiveTurn();

    if (active) {
      return 'border-[#E04D3A] shadow-[0_4px_16px_rgba(224,77,58,0.18)] ring-2 ring-[#E04D3A]/20';
    }

    if (p.status === 'BANKED' || p.status === 'FLIP_7_WINNER') {
      return 'border-[#2a9d8f]/40 shadow-sm';
    }

    if (p.status === 'FROZEN') {
      return 'border-[#1d3557]/40 shadow-sm';
    }

    if (p.status === 'BUSTED') {
      return 'border-[#ae291b]/30 opacity-70';
    }

    return 'border-[#e2bfb9]/70 shadow-sm hover:border-[#8e706b]';
  }

  statusBadgeClasses(): string {
    const p = this.player();
    const active = this.isActiveTurn();

    if (active) {
      return 'bg-[#ae291b] text-white border-[#ae291b]';
    }

    switch (p.status) {
      case 'BANKED':
      case 'FLIP_7_WINNER':
        return 'bg-[#2a9d8f]/15 text-[#2a9d8f] border-[#2a9d8f]/40';
      case 'FROZEN':
        return 'bg-[#1d3557]/15 text-[#1d3557] border-[#1d3557]/40';
      case 'BUSTED':
        return 'bg-[#ae291b]/15 text-[#ae291b] border-[#ae291b]/40';
      default:
        return 'bg-[#f4ece7] text-[#5a413d] border-[#e2bfb9]';
    }
  }
}
