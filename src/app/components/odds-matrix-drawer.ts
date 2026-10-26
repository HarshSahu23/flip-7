import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Card, calculateOddsMatrix, Player } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-odds-matrix-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-14 bottom-0 right-0 w-96 max-w-[90vw] bg-neutral-900/95 backdrop-blur-xl border-l border-neutral-700/80 shadow-2xl z-40 flex flex-col select-none">
      <!-- Header -->
      <div class="p-4 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/70">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center">
            <mat-icon class="text-lg">analytics</mat-icon>
          </div>
          <div>
            <h2 class="font-black text-sm text-neutral-100 tracking-tight">Card Counter Matrix</h2>
            <p class="text-[11px] text-neutral-400">Live probabilities & deck composition</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
          aria-label="Close matrix"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- Active Player Probability Banner -->
      <div class="p-4 bg-gradient-to-br from-neutral-850 to-neutral-900 border-b border-neutral-800">
        <div class="flex items-center justify-between text-xs text-neutral-300 font-semibold mb-1">
          <span>Active Player Risk: <strong>{{ activePlayer()?.name || 'None' }}</strong></span>
          @if (activePlayer()?.hasSecondChance) {
            <span class="text-cyan-400 text-[10px] font-bold flex items-center gap-0.5">
              <mat-icon class="text-xs">shield</mat-icon> Shielded
            </span>
          }
        </div>

        <div class="flex items-baseline justify-between mt-2">
          <div>
            <div class="text-[10px] uppercase font-bold text-neutral-400">Bust Probability</div>
            <div class="text-3xl font-black tracking-tight" [class]="bustRiskColor()">
              {{ odds().bustProbabilityPercent.toFixed(1) }}%
            </div>
          </div>
          <div class="text-right">
            <div class="text-[10px] uppercase font-bold text-neutral-400">Hazard Duplicate Cards</div>
            <div class="text-xl font-black text-neutral-200">
              {{ odds().duplicateCardCountInDeck }} <span class="text-xs text-neutral-400 font-normal">/ {{ odds().deckRemainingCount }} in deck</span>
            </div>
          </div>
        </div>

        <!-- Risk Level Bar -->
        <div class="w-full bg-neutral-800 rounded-full h-2 mt-3 overflow-hidden">
          <div
            class="h-full transition-all duration-500 rounded-full"
            [class]="riskBarColor()"
            [style.width.%]="odds().bustProbabilityPercent"
          ></div>
        </div>
        <div class="mt-1 text-[10px] text-neutral-400 flex items-center justify-between">
          <span>0% (Safe)</span>
          <span>50%</span>
          <span>100% (Certain Bust)</span>
        </div>
      </div>

      <!-- Card Table Matrix -->
      <div class="flex-1 overflow-y-auto p-4 space-y-2">
        <div class="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400 px-1 flex items-center justify-between">
          <span>Card</span>
          <div class="flex items-center gap-4">
            <span class="w-12 text-center">In Deck</span>
            <span class="w-12 text-center">Dealt</span>
            <span class="w-14 text-right">Odds</span>
          </div>
        </div>

        <div class="space-y-1">
          @for (stat of odds().stats; track stat.key) {
            <div
              class="flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition"
              [class]="stat.isBustHazardForActivePlayer 
                ? 'bg-rose-950/40 border-rose-700/60 text-rose-200 font-bold' 
                : 'bg-neutral-800/50 border-neutral-800 text-neutral-300 hover:bg-neutral-800'"
            >
              <div class="flex items-center gap-2">
                <span
                  class="w-6 h-6 rounded flex items-center justify-center font-black text-xs"
                  [class]="stat.isBustHazardForActivePlayer ? 'bg-rose-600 text-white' : 'bg-neutral-700 text-neutral-200'"
                >
                  {{ stat.label }}
                </span>
                <span class="truncate max-w-[100px]">
                  @if (stat.isBustHazardForActivePlayer) {
                    <span class="text-rose-400 font-extrabold">BUST RISK</span>
                  } @else {
                    {{ stat.label }}
                  }
                </span>
              </div>

              <div class="flex items-center gap-4 text-xs font-semibold">
                <span class="w-12 text-center font-black" [class.text-amber-400]="stat.inDeckRemaining > 0" [class.text-neutral-600]="stat.inDeckRemaining === 0">
                  {{ stat.inDeckRemaining }} / {{ stat.totalInDeck }}
                </span>
                <span class="w-12 text-center text-neutral-400">
                  {{ stat.revealedCount }}
                </span>
                <span class="w-14 text-right font-mono text-[11px] text-neutral-300">
                  {{ stat.drawChancePercent.toFixed(1) }}%
                </span>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Footer Info -->
      <div class="p-3 bg-neutral-950 border-t border-neutral-800 text-[11px] text-neutral-400 flex items-center justify-between">
        <span>Total Deck Remaining: <strong class="text-white">{{ odds().deckRemainingCount }}</strong></span>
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
    if (this.activePlayer()?.hasSecondChance) return 'text-cyan-400';
    if (percent > 40) return 'text-rose-500';
    if (percent > 20) return 'text-amber-400';
    return 'text-emerald-400';
  }

  riskBarColor(): string {
    const percent = this.odds().bustProbabilityPercent;
    if (percent > 40) return 'bg-rose-500';
    if (percent > 20) return 'bg-amber-400';
    return 'bg-emerald-400';
  }
}
