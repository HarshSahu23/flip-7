import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Player } from '../game/deck';
import { CardView } from './card-view';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-player-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardView, MatIconModule],
  template: `
    @if (player(); as p) {
      <div
        class="relative flex flex-col justify-between rounded-xl border transition-all duration-300 p-3 h-full overflow-hidden select-none bg-[#fffdf8]"
        [class]="containerClasses()"
      >
        <!-- Active Turn Spotlight Top Edge Indicator -->
        @if (isActiveTurn()) {
          <div class="absolute top-0 left-0 right-0 h-1 bg-[#ae291b]"></div>
        }

        <!-- Top Row: Avatar, Name, Total Score & Status -->
        <div class="flex items-center justify-between gap-2 relative z-10">
          <div class="flex items-center gap-2 min-w-0">
            <!-- Custom Stamped Avatar Seal -->
            <div
              class="w-8 h-8 rounded-full flex items-center justify-center font-bold text-white shadow-sm shrink-0 border border-white/60"
              [style.backgroundColor]="p.color"
            >
              <mat-icon class="text-sm">person</mat-icon>
            </div>
            
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <h3 class="font-display font-bold text-sm text-[#1e1b18] truncate tracking-tight">{{ p.name }}</h3>
                @if (isDealer()) {
                  <span class="text-[9px] px-1.5 py-0.2 rounded bg-[#f4a261]/20 text-[#8b4c11] font-stamp font-bold border border-[#f4a261]/40 uppercase">
                    Dealer
                  </span>
                }
              </div>
              <div class="flex items-center gap-1 text-[11px] text-[#5a413d]">
                <span class="font-stamp text-[10px] uppercase tracking-wider">Score:</span>
                <strong class="text-[#1e1b18] font-display font-extrabold text-xs">{{ p.totalScore }}</strong>
                <span class="text-[9px] text-[#8e706b]">pts</span>
              </div>
            </div>
          </div>

          <!-- Status & Shield Badges -->
          <div class="flex items-center gap-1 shrink-0">
            @if (p.hasSecondChance) {
              <div
                class="flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#2a9d8f]/15 border border-[#2a9d8f]/40 text-[#2a9d8f] text-[10px] font-stamp font-bold shadow-sm"
                title="Second Chance Shield Active"
              >
                <mat-icon class="text-xs scale-75">shield</mat-icon>
                <span>Shielded</span>
              </div>
            }

            <span
              class="px-2 py-0.5 rounded-md text-[10px] font-stamp font-bold uppercase tracking-wider border shadow-sm flex items-center gap-1"
              [class]="statusBadgeClasses()"
            >
              @if (p.status === 'active' && isActiveTurn()) {
                <span class="w-1.5 h-1.5 rounded-full bg-[#ae291b] animate-ping"></span>
                <span>{{ isInitialDeal() ? 'Dealing' : 'Turn' }}</span>
              } @else if (p.status === 'banked') {
                <mat-icon class="text-[11px] scale-75">check_circle</mat-icon>
                <span>Banked</span>
              } @else if (p.status === 'busted') {
                <mat-icon class="text-[11px] scale-75">cancel</mat-icon>
                <span>Busted</span>
              } @else if (p.status === 'frozen') {
                <mat-icon class="text-[11px] scale-75">ac_unit</mat-icon>
                <span>Frozen</span>
              } @else {
                <span>Waiting</span>
              }
            </span>
          </div>
        </div>

        <!-- Center: Round Potential Score vs Flip 7 Gauge -->
        <div class="my-2 px-3 py-1.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/40 flex items-center justify-between relative z-10 shadow-inner">
          <div class="flex flex-col">
            <span class="text-[9px] uppercase font-stamp font-bold tracking-wider text-[#8e706b]">Round Value</span>
            <div class="flex items-baseline gap-1">
              <span
                class="text-xl font-display font-extrabold tracking-tight leading-none"
                [class.text-[#ae291b]]="p.status === 'active'"
                [class.text-[#2a9d8f]]="p.status === 'banked' || p.status === 'frozen'"
                [class.text-[#8e706b]]="p.status === 'busted'"
              >
                {{ p.status === 'busted' ? '0' : (p.roundScore || 0) }}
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
            <!-- Progress mini pips -->
            <div class="flex items-center gap-1 mt-1">
              @for (idx of [0, 1, 2, 3, 4, 5, 6]; track idx) {
                <div
                  class="w-2 h-2 rounded-full transition-all duration-300"
                  [class]="idx < uniqueNumberCount() ? 'bg-[#ae291b] shadow-sm scale-110' : 'bg-[#e0d9d3] border border-[#8e706b]/20'"
                ></div>
              }
            </div>
          </div>
        </div>

        <!-- Bottom: Real Mini Card Spread -->
        <div class="relative z-10 flex-1 flex flex-col justify-end">
          <div class="flex items-center justify-between text-[10px] text-[#8e706b] font-stamp mb-1 px-0.5">
            <span>HAND ({{ p.roundCards.length }})</span>
            @if (p.hasFlipSevenBonus) {
              <span class="text-[#ae291b] font-bold flex items-center gap-0.5 animate-bounce">
                <mat-icon class="text-xs">emoji_events</mat-icon> +15 FLIP 7 BONUS!
              </span>
            }
          </div>

          @if (p.roundCards.length === 0) {
            <div class="h-14 rounded-lg border border-dashed border-[#8e706b]/30 bg-[#f4ece7]/50 flex items-center justify-center text-[#8e706b] text-xs font-stamp">
              @if (p.status === 'busted') {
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
                  <app-card-view [card]="card" size="small" [isBusted]="p.status === 'busted'" />
                </div>
              }
            </div>
          }
        </div>

        <!-- Busted Stamped Overlay -->
        @if (p.status === 'busted') {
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
  player = input.required<Player>();
  isActiveTurn = input<boolean>(false);
  isDealer = input<boolean>(false);
  isInitialDeal = input<boolean>(false);
  targetScore = input<number>(200);

  uniqueNumberCount = computed(() => {
    const p = this.player();
    if (!p || p.status === 'busted') return 0;
    const nums = new Set(
      p.roundCards
        .filter((c) => c.type === 'number' && typeof c.numberValue === 'number')
        .map((c) => c.numberValue as number)
    );
    return nums.size;
  });

  containerClasses(): string {
    const p = this.player();
    const active = this.isActiveTurn();

    if (active) {
      return 'border-[#ae291b] shadow-[0_4px_16px_rgba(174,41,27,0.18)] ring-2 ring-[#ae291b]/20';
    }

    if (p.status === 'banked') {
      return 'border-[#2a9d8f]/40 shadow-sm';
    }

    if (p.status === 'frozen') {
      return 'border-[#1d3557]/40 shadow-sm';
    }

    if (p.status === 'busted') {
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
      case 'banked':
        return 'bg-[#2a9d8f]/15 text-[#2a9d8f] border-[#2a9d8f]/40';
      case 'frozen':
        return 'bg-[#1d3557]/15 text-[#1d3557] border-[#1d3557]/40';
      case 'busted':
        return 'bg-[#ae291b]/15 text-[#ae291b] border-[#ae291b]/40';
      default:
        return 'bg-[#f4ece7] text-[#5a413d] border-[#e2bfb9]';
    }
  }
}
