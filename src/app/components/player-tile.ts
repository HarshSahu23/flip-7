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
        class="relative flex flex-col justify-between rounded-2xl border transition-all duration-300 p-3 h-full overflow-hidden select-none"
        [class]="containerClasses()"
      >
        <!-- Active Turn Spotlight Beam Effect -->
        @if (isActiveTurn()) {
          <div class="absolute -top-12 -left-12 -right-12 h-24 bg-gradient-to-b from-amber-400/25 to-transparent blur-xl pointer-events-none"></div>
          <div class="absolute inset-0 rounded-2xl border-2 border-amber-400 pointer-events-none animate-pulse"></div>
        }

        <!-- Top Row: Avatar, Name, Badges, Status -->
        <div class="flex items-center justify-between gap-2 relative z-10">
          <div class="flex items-center gap-2.5 min-w-0">
            <!-- Custom Color Avatar Pill -->
            <div
              class="w-9 h-9 rounded-xl flex items-center justify-center font-black text-white shadow-md shrink-0 border border-white/20"
              [style.backgroundColor]="p.color"
            >
              <mat-icon class="text-lg">person</mat-icon>
            </div>
            
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <h3 class="font-bold text-sm text-neutral-100 truncate tracking-tight">{{ p.name }}</h3>
                @if (isDealer()) {
                  <span class="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-extrabold border border-amber-500/40 uppercase">
                    Dealer
                  </span>
                }
              </div>
              <div class="flex items-center gap-1 text-[11px] text-neutral-400">
                <span>Total: <strong class="text-white font-extrabold text-xs">{{ p.totalScore }}</strong> pts</span>
                @if (targetScore(); as target) {
                  <span class="text-[9px] opacity-60">({{ target - p.totalScore > 0 ? target - p.totalScore + ' to win' : 'Target reached!' }})</span>
                }
              </div>
            </div>
          </div>

          <!-- Status & Shield Badges -->
          <div class="flex items-center gap-1.5 shrink-0">
            @if (p.hasSecondChance) {
              <div
                class="flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-400/60 text-cyan-300 text-[10px] font-bold shadow-cyan-900/30 shadow-sm animate-pulse"
                title="Second Chance Shield Active"
              >
                <mat-icon class="text-xs scale-75">shield</mat-icon>
                <span>Shielded</span>
              </div>
            }

            <span
              class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border shadow-sm flex items-center gap-1"
              [class]="statusBadgeClasses()"
            >
              @if (p.status === 'active' && isActiveTurn()) {
                <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping"></span>
                <span>{{ isInitialDeal() ? 'Dealing' : 'Active Turn' }}</span>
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

        <!-- Center: Round Potential Score vs Banked Score Banner -->
        <div class="my-2.5 px-3 py-1.5 rounded-xl bg-black/40 border border-white/5 flex items-center justify-between relative z-10">
          <div class="flex flex-col">
            <span class="text-[10px] uppercase font-bold tracking-wider text-neutral-400">Round Potential</span>
            <div class="flex items-baseline gap-1">
              <span
                class="text-xl font-black tracking-tight"
                [class.text-amber-400]="p.status === 'active'"
                [class.text-emerald-400]="p.status === 'banked' || p.status === 'frozen'"
                [class.text-neutral-500]="p.status === 'busted'"
              >
                {{ p.status === 'busted' ? '0' : (p.roundScore || 0) }}
              </span>
              <span class="text-[10px] text-neutral-400 font-medium">pts</span>
            </div>
          </div>

          <!-- Flip 7 Progress Gauge (Unique number cards count towards 7) -->
          <div class="flex flex-col items-end">
            <div class="flex items-center gap-1 text-[10px] font-bold text-neutral-300">
              <mat-icon class="text-xs text-amber-400">stars</mat-icon>
              <span>{{ uniqueNumberCount() }}/7 Flip 7</span>
            </div>
            <!-- Progress mini pips -->
            <div class="flex items-center gap-1 mt-1">
              @for (idx of [0, 1, 2, 3, 4, 5, 6]; track idx) {
                <div
                  class="w-2 h-2 rounded-full transition-all duration-300"
                  [class]="idx < uniqueNumberCount() ? 'bg-amber-400 shadow-sm shadow-amber-400/50 scale-110' : 'bg-neutral-800 border border-neutral-700'"
                ></div>
              }
            </div>
          </div>
        </div>

        <!-- Bottom: Mini Hand Spread of Collected Cards -->
        <div class="relative z-10 flex-1 flex flex-col justify-end">
          <div class="flex items-center justify-between text-[10px] text-neutral-400 mb-1 px-1">
            <span>Hand ({{ p.roundCards.length }} cards)</span>
            @if (p.hasFlipSevenBonus) {
              <span class="text-amber-300 font-extrabold flex items-center gap-0.5">
                <mat-icon class="text-[11px]">emoji_events</mat-icon> +15 Flip 7 Bonus!
              </span>
            }
          </div>

          @if (p.roundCards.length === 0) {
            <div class="h-16 rounded-xl border border-dashed border-white/10 flex items-center justify-center text-neutral-500 text-xs">
              @if (p.status === 'busted') {
                <span class="text-rose-400 font-bold flex items-center gap-1">
                  <mat-icon class="text-sm">close</mat-icon> Busted (0 pts)
                </span>
              } @else {
                <span>No cards drawn yet</span>
              }
            </div>
          } @else {
            <div class="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
              @for (card of p.roundCards; track card.id) {
                <div class="shrink-0 transition-transform hover:scale-105">
                  <app-card-view [card]="card" size="small" [isBusted]="p.status === 'busted'" />
                </div>
              }
            </div>
          }
        </div>

        <!-- Busted Overlay Red Watermark -->
        @if (p.status === 'busted') {
          <div class="absolute inset-0 bg-rose-950/60 backdrop-blur-[1px] flex flex-col items-center justify-center z-20 pointer-events-none">
            <mat-icon class="text-rose-500 text-5xl mb-1">cancel</mat-icon>
            <span class="text-rose-200 font-black tracking-widest text-lg uppercase drop-shadow">BUSTED</span>
            <span class="text-rose-300/80 text-xs font-semibold">0 pts for this round</span>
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
      return 'bg-gradient-to-b from-neutral-850 via-neutral-900 to-neutral-950 border-amber-400/80 shadow-xl shadow-amber-950/30 ring-1 ring-amber-400/30';
    }

    if (p.status === 'banked') {
      return 'bg-neutral-900/80 border-emerald-500/30 opacity-90';
    }

    if (p.status === 'frozen') {
      return 'bg-neutral-900/80 border-cyan-500/30 opacity-90';
    }

    if (p.status === 'busted') {
      return 'bg-neutral-950 border-rose-900/50 opacity-75';
    }

    return 'bg-neutral-900/90 border-neutral-800 hover:border-neutral-700';
  }

  statusBadgeClasses(): string {
    const p = this.player();
    const active = this.isActiveTurn();

    if (active) {
      return 'bg-amber-400/20 text-amber-300 border-amber-400/60 font-black';
    }

    switch (p.status) {
      case 'banked':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case 'frozen':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
      case 'busted':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      default:
        return 'bg-neutral-800 text-neutral-400 border-neutral-700';
    }
  }
}
