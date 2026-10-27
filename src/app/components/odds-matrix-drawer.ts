import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Card, calculateOddsMatrix, Player } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-odds-matrix-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-16 bottom-0 right-0 w-96 max-w-[90vw] drawer-panel z-40 flex flex-col select-none font-body animate-slide-in">
      <!-- Header -->
      <div class="p-4 border-b border-[#e2bfb9]/60 flex items-center justify-between bg-[#faf2ed]">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg bg-[#ae291b] text-white flex items-center justify-center shadow-sm">
            <mat-icon class="text-lg">analytics</mat-icon>
          </div>
          <div>
            <h2 class="font-display font-black text-sm text-[#1e1b18] tracking-tight">Shoe Distribution Matrix</h2>
            <p class="typo-label-stamp text-[#5a413d]">Live mathematical counts remaining</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="w-8 h-8 rounded-full bg-[#eee7e1] hover:bg-[#e0d9d3] flex items-center justify-center text-[#5a413d] hover:text-[#1e1b18] transition cursor-pointer"
          aria-label="Close matrix"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- Active Player Probability Ledger -->
      <div class="p-4 bg-[#faf2ed] border-b border-[#e2bfb9]/60">
        <div class="flex items-center justify-between typo-body-sm text-[#1e1b18] font-bold mb-1">
          <span>Active Turn: <strong class="text-[#E04D3A]">{{ activePlayer()?.name || 'None' }}</strong></span>
          @if (activePlayer()?.hasSecondChance) {
            <span class="text-[#485f84] typo-label-stamp font-bold flex items-center gap-0.5">
              <mat-icon class="text-xs">shield</mat-icon> Shielded
            </span>
          }
        </div>

        <div class="flex items-baseline justify-between mt-2">
          <div>
            <div class="typo-label-stamp uppercase tracking-wider text-[#8e706b]">Bust Probability</div>
            <div class="text-3xl font-display font-black tracking-tight deboss" [class]="bustRiskColor()">
              {{ odds().bustProbabilityPercent.toFixed(1) }}%
            </div>
          </div>
          <div class="text-right">
            <div class="typo-label-stamp uppercase tracking-wider text-[#8e706b]">Hazard Cards</div>
            <div class="text-xl font-display font-black text-[#1e1b18] deboss">
              {{ odds().duplicateCardCountInDeck }} <span class="typo-label-md text-[#8e706b]">/ {{ odds().deckRemainingCount }}</span>
            </div>
          </div>
        </div>

        <!-- Risk Level Bar -->
        <div class="w-full bg-[#e0d9d3] rounded-full h-2.5 mt-3 overflow-hidden shadow-inner">
          <div
            class="h-full transition-all duration-500 rounded-full"
            [class]="riskBarColor()"
            [style.width.%]="odds().bustProbabilityPercent"
          ></div>
        </div>
        <div class="mt-1.5 typo-label-stamp text-[#8e706b] flex items-center justify-between">
          <span>0% (Safe)</span>
          <span>50%</span>
          <span>100% (Certain Bust)</span>
        </div>
      </div>

      <!-- Card Table Matrix -->
      <div class="flex-1 overflow-y-auto p-4 space-y-2 bg-[#fffdf8]">
        <div class="typo-label-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 flex items-center justify-between border-b border-[#e2bfb9] pb-1.5">
          <span>Card Type</span>
          <div class="flex items-center gap-4">
            <span class="w-12 text-center">In Deck</span>
            <span class="w-12 text-center">Dealt</span>
            <span class="w-14 text-right">Chance</span>
          </div>
        </div>

        <div class="space-y-1">
          @for (stat of odds().stats; track stat.key) {
            <div
              class="flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition"
              [class]="stat.isBustHazardForActivePlayer
                ? 'bg-[#ffdad6]/60 border-[#ba1a1a]/40 text-[#ba1a1a] font-bold'
                : 'bg-[#fffdf8] border-[#e2bfb9]/60 text-[#1e1b18] hover:bg-[#faf2ed]'"
            >
              <div class="flex items-center gap-2">
                <span
                  class="w-7 h-7 rounded flex items-center justify-center font-display font-black text-xs shadow-sm"
                  [class]="stat.isBustHazardForActivePlayer ? 'bg-[#ba1a1a] text-white' : 'bg-[#faf2ed] border border-[#e2bfb9] text-[#1e1b18]'"
                >
                  {{ stat.label }}
                </span>
                <span class="truncate max-w-[100px] typo-label-md">
                  @if (stat.isBustHazardForActivePlayer) {
                    <span class="text-[#ba1a1a] font-bold">BUST HAZARD</span>
                  } @else {
                    {{ stat.label }}
                  }
                </span>
              </div>

              <div class="flex items-center gap-4 text-xs font-semibold">
                <span class="w-12 text-center font-display font-bold" [class.text-[#E04D3A]]="stat.inDeckRemaining > 0" [class.text-[#8e706b]]="stat.inDeckRemaining === 0">
                  {{ stat.inDeckRemaining }} / {{ stat.totalInDeck }}
                </span>
                <span class="w-12 text-center text-[#8e706b] typo-label-md">
                  {{ stat.revealedCount }}
                </span>
                <span class="w-14 text-right typo-label-md text-[#1e1b18]">
                  {{ stat.drawChancePercent.toFixed(1) }}%
                </span>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Footer -->
      <div class="p-3 bg-[#faf2ed] border-t border-[#e2bfb9]/60 typo-label-stamp text-[#5a413d] flex items-center justify-between">
        <span>Cards in Deck: <strong class="text-[#1e1b18] font-bold">{{ odds().deckRemainingCount }}</strong></span>
        <span>Standard: 94 Cards</span>
      </div>
    </div>
  `,
})
export class OddsMatrixDrawer {
  deckRemaining = input.required<Card[]>();
  activePlayer = input<Player | null>(null);
  dismiss = output<void>();

  odds = computed(() => {
    const deck = this.deckRemaining();
    const player = this.activePlayer();
    const cards = player ? player.roundCards : [];
    const hasSC = player ? player.hasSecondChance : false;
    return calculateOddsMatrix(deck, cards, hasSC);
  });

  bustRiskColor(): string {
    const percent = this.odds().bustProbabilityPercent;
    if (this.activePlayer()?.hasSecondChance) return 'text-[#2a9d8f]';
    if (percent > 40) return 'text-[#ba1a1a]';
    if (percent > 20) return 'text-[#8b4c11]';
    return 'text-[#2a9d8f]';
  }

  riskBarColor(): string {
    const percent = this.odds().bustProbabilityPercent;
    if (percent > 40) return 'bg-[#ba1a1a]';
    if (percent > 20) return 'bg-[#F4A261]';
    return 'bg-[#2a9d8f]';
  }
}
