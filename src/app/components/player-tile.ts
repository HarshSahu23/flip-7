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
        class="relative flex flex-col justify-between rounded-xl transition-all duration-300 p-4 h-full overflow-hidden select-none"
        [class]="containerClasses()"
      >
        <!-- Active Turn Washi Tape Tab -->
        @if (isActiveTurn()) {
          <div class="absolute -top-1.5 left-8 washi-tape-primary text-white typo-label-stamp px-3 py-1 rounded shadow-sm uppercase tracking-widest font-bold rotate-[-2deg] z-20"
            style="background-color: rgba(224,77,58,0.95);">
            Active Turn
          </div>
        }

        <!-- Top Row: Avatar, Name, Total Score & Status -->
        <div class="flex items-center justify-between gap-2 relative z-10">
          <div class="flex items-center gap-2.5 min-w-0">
            <!-- Stamped Avatar Seal -->
            <div
              class="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-sm text-white shrink-0 border-2 border-white/60"
              [class]="isActiveTurn() ? 'shadow-md ring-2 ring-[#E04D3A]' : 'shadow-sm'"
              [style.backgroundColor]="p.color"
            >
              {{ p.name.charAt(0).toUpperCase() }}
            </div>

            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <h3 class="font-display font-black text-sm text-[#1e1b18] truncate tracking-tight">{{ p.name }}</h3>
                @if (isDealer()) {
                  <span class="typo-label-stamp px-1.5 py-0.5 rounded bg-[#ffdcc4] text-[#8b4c11] border border-[#F4A261]/40 uppercase">
                    Dealer
                  </span>
                }
              </div>
              <div class="flex items-center gap-1">
                <span class="typo-label-stamp text-[#5a413d] uppercase tracking-wider">Bank:</span>
                <strong class="font-display font-black text-sm text-[#1e1b18]" [class.text-[#E04D3A]]="isActiveTurn()">{{ p.totalScore }} <span class="typo-label-stamp text-[#8b4c11]">PTS</span></strong>
              </div>
            </div>
          </div>

          <!-- Status & Shield Badges -->
          <div class="flex items-center gap-1.5 shrink-0">
            @if (p.hasSecondChance) {
              <div
                class="flex items-center gap-1 px-2 py-1 rounded-md bg-[#485f84] text-white typo-label-stamp font-bold shadow-sm animate-pulse"
                title="Second Chance Shield Active"
              >
                <mat-icon class="text-xs">shield</mat-icon>
                <span>Shield</span>
              </div>
            }

            <span
              class="px-2.5 py-1 rounded-md typo-label-stamp font-bold uppercase tracking-wider flex items-center gap-1 shadow-sm"
              [class]="statusBadgeClasses()"
            >
              @if (p.status === 'active' && isActiveTurn()) {
                <span class="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
                <span>{{ isInitialDeal() ? 'Dealing' : 'Turn' }}</span>
              } @else if (p.status === 'banked') {
                <mat-icon class="text-xs">check_circle</mat-icon>
                <span>Locked</span>
              } @else if (p.status === 'busted') {
                <mat-icon class="text-xs">cancel</mat-icon>
                <span>Bust</span>
              } @else if (p.status === 'frozen') {
                <mat-icon class="text-xs">ac_unit</mat-icon>
                <span>Frozen</span>
              } @else {
                <span>Waiting</span>
              }
            </span>
          </div>
        </div>

        <!-- Center: Round Potential Score vs Flip 7 Gauge -->
        <div class="my-2 px-3 py-2 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/40 flex items-center justify-between relative z-10 shadow-[0_1px_2px_rgba(30,27,24,0.06),inset_0_1px_1px_rgba(255,255,255,0.6)]">
          <div class="flex flex-col">
            <span class="typo-label-stamp text-[#8e706b] uppercase tracking-wider">At Stake Now</span>
            <div class="flex items-baseline gap-1">
              <span
                class="font-display font-black text-xl tracking-tight leading-none deboss"
                [class.text-[#E04D3A]]="p.status === 'active'"
                [class.text-[#2a9d8f]]="p.status === 'banked' || p.status === 'frozen'"
                [class.text-[#8e706b]]="p.status === 'busted'"
              >
                {{ p.status === 'busted' ? '0' : (p.roundScore || 0) }}
              </span>
              <span class="typo-label-stamp text-[#8e706b]">PTS</span>
            </div>
          </div>

          <!-- Flip 7 Gauge (mini pip track) -->
          <div class="flex flex-col items-end">
            <div class="flex items-center gap-1 typo-label-stamp text-[#1e1b18]">
              <mat-icon class="text-xs text-[#8b4c11]">stars</mat-icon>
              <span>{{ uniqueNumberCount() }}/7 UNIQUE</span>
            </div>
            <div class="flex items-center gap-1 mt-1">
              @for (idx of [0, 1, 2, 3, 4, 5, 6]; track idx) {
                <div
                  class="w-2.5 h-3.5 rounded-sm transition-all duration-300"
                  [class]="idx < uniqueNumberCount() ? 'bg-[#E04D3A] shadow-sm' : 'bg-[#e0d9d3]'"
                ></div>
              }
            </div>
          </div>
        </div>

        <!-- Bottom: Mini Card Spread -->
        <div class="relative z-10 flex-1 flex flex-col justify-end">
          <div class="flex items-center justify-between typo-label-stamp text-[#8e706b] mb-1.5 px-0.5">
            <span>HAND ({{ p.roundCards.length }})</span>
            @if (p.hasFlipSevenBonus) {
              <span class="text-[#E04D3A] font-bold flex items-center gap-0.5 animate-bounce">
                <mat-icon class="text-xs">emoji_events</mat-icon> +15 FLIP 7 BONUS!
              </span>
            }
          </div>

          @if (p.roundCards.length === 0) {
            <div class="h-14 rounded-lg border border-dashed border-[#8e706b]/30 bg-[#f4ece7]/50 flex items-center justify-center text-[#8e706b] typo-body-sm">
              @if (p.status === 'busted') {
                <span class="text-[#E04D3A] font-bold flex items-center gap-1">
                  <mat-icon class="text-sm">close</mat-icon> BUSTED (0 PTS)
                </span>
              } @else {
                <span>Awaiting draw</span>
              }
            </div>
          } @else {
            <div class="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full hover:gap-2 transition-all duration-300">
              @for (card of p.roundCards; track card.id) {
                <div class="shrink-0 transition-transform duration-200 hover:-translate-y-2 hover:z-20">
                  <app-card-view [card]="card" size="small" [isBusted]="p.status === 'busted'" />
                </div>
              }
            </div>
          }
        </div>

        <!-- Busted Stamped Overlay (Risograph rubber stamp look) -->
        @if (p.status === 'busted') {
          <div class="absolute inset-0 bg-[#fff8f4]/80 backdrop-blur-[1px] flex items-center justify-center z-20 pointer-events-none">
            <div class="rotate-[-14deg] bg-[#E04D3A] text-white px-5 py-1.5 rounded shadow-lg font-display font-black text-base uppercase tracking-widest flex items-center gap-1.5 mix-blend-multiply">
              <mat-icon class="text-lg">warning</mat-icon>
              <span>BUSTED!</span>
            </div>
          </div>
        }

        <!-- Banked Stamp Overlay -->
        @if (p.status === 'banked' && p.roundScore > 0) {
          <div class="absolute inset-0 flex items-center justify-center pointer-events-none z-15">
            <div class="rotate-[-8deg] bg-[#eee7e1]/90 text-[#8b4c11] px-4 py-1.5 rounded shadow-sm font-display font-black text-sm uppercase tracking-widest mix-blend-multiply flex items-center gap-1.5">
              <mat-icon class="text-lg">verified</mat-icon>
              <span>BANKED (+{{ p.roundScore }})</span>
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

    // Active player: elevated with vermilion glow
    if (active) {
      return 'bg-[#ffffff] border border-[#E04D3A]/30 shadow-[0_12px_28px_rgba(224,77,58,0.12),0_2px_4px_rgba(30,27,24,0.06)] ring-1 ring-[#E04D3A]/20';
    }

    // Banked: settled, slight opacity
    if (p.status === 'banked') {
      return 'bg-[#f4ece7] border border-[#e2bfb9]/60 shadow-[0_2px_8px_rgba(30,27,24,0.06)] opacity-95';
    }

    // Frozen: cool cobalt tint
    if (p.status === 'frozen') {
      return 'bg-[#f4ece7] border border-[#1d3557]/30 shadow-sm';
    }

    // Busted: faded
    if (p.status === 'busted') {
      return 'bg-[#faf2ed] border border-[#e2bfb9]/40 shadow-[0_2px_8px_rgba(30,27,24,0.06)] opacity-75';
    }

    // Default waiting
    return 'bg-[#fffdf8] border border-[#e2bfb9]/70 shadow-[0_4px_14px_rgba(72,95,132,0.1)] hover:border-[#8e706b] hover:shadow-md transition-shadow';
  }

  statusBadgeClasses(): string {
    const p = this.player();
    const active = this.isActiveTurn();

    if (active) {
      return 'bg-[#E04D3A] text-white';
    }

    switch (p.status) {
      case 'banked':
        return 'bg-[#eee7e1] text-[#8b4c11] border border-[#e2bfb9]';
      case 'frozen':
        return 'bg-[#1d3557]/15 text-[#1d3557] border border-[#1d3557]/30';
      case 'busted':
        return 'bg-[#ffdad6] text-[#ba1a1a] border border-[#ba1a1a]/30';
      default:
        return 'bg-[#f4ece7] text-[#5a413d] border border-[#e2bfb9]';
    }
  }
}
