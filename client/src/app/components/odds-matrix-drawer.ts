import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { calculateOddsMatrixFromCounts, PlayerState } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-odds-matrix-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-14 bottom-0 right-0 w-96 max-w-[90vw] bg-[#fff8f4] border-l border-[#e2bfb9] shadow-[0_16px_40px_rgba(30,27,24,0.2)] z-40 flex flex-col select-none font-body tabular-nums">
      <!-- Header -->
      <div class="p-4 border-b border-[#e2bfb9] flex items-center justify-between bg-[#faf2ed]">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-[#ae291b] text-white flex items-center justify-center shadow-sm">
            <mat-icon class="text-lg">analytics</mat-icon>
          </div>
          <div>
            <h2 class="font-display font-black text-sm text-[#1e1b18] tracking-tight">Card Counting Matrix</h2>
            <p class="text-[11px] text-[#5a413d] font-stamp">Un-ordered deck frequency telemetry</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="p-1.5 rounded-lg text-[#8e706b] hover:text-[#1e1b18] hover:bg-[#eee7e1] transition cursor-pointer"
          aria-label="Close matrix"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- Active Player Probability Ledger -->
      <div class="p-4 bg-[#faf2ed] border-b border-[#e2bfb9]">
        <div class="flex items-center justify-between text-xs text-[#1e1b18] font-bold mb-1">
          <span>Active Turn: <strong class="text-[#ae291b]">{{ activePlayer()?.displayName || 'None' }}</strong></span>
          @if (activePlayer()?.hasSecondChance) {
            <span class="text-[#2a9d8f] text-[10px] font-stamp font-bold flex items-center gap-0.5">
              <mat-icon class="text-xs">shield</mat-icon> Shielded (0% Effective Bust)
            </span>
          }
        </div>

        <div class="flex items-baseline justify-between mt-2">
          <div>
            <div class="text-[9px] uppercase font-stamp font-bold tracking-wider text-[#8e706b]">Bust Probability</div>
            <div class="text-3xl font-display font-black tracking-tight" [class]="bustRiskColor()">
              {{ odds().bustProbabilityPercent.toFixed(1) }}%
            </div>
          </div>
          <div class="text-right">
            <div class="text-[9px] uppercase font-stamp font-bold tracking-wider text-[#8e706b]">Hazard Cards</div>
            <div class="text-xl font-display font-black text-[#1e1b18]">
              {{ odds().duplicateCardCountInDeck }} <span class="text-xs text-[#8e706b] font-stamp">/ {{ odds().deckRemainingCount }}</span>
            </div>
          </div>
        </div>

        <!-- Risk Level Bar -->
        <div class="w-full bg-[#e0d9d3] rounded-full h-2 mt-3 overflow-hidden">
          <div
            class="h-full transition-all duration-300 rounded-full"
            [class]="riskBarColor()"
            [style.width.%]="odds().bustProbabilityPercent"
          ></div>
        </div>
        <div class="mt-1 text-[9px] font-stamp text-[#8e706b] flex items-center justify-between">
          <span>0% (Safe)</span>
          <span>50%</span>
          <span>100% (Certain Bust)</span>
        </div>
      </div>

      <!-- Card Table Matrix -->
      <div class="flex-1 overflow-y-auto p-4 space-y-2 bg-[#fff8f4]">
        <div class="text-[10px] font-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 flex items-center justify-between border-b border-[#e2bfb9] pb-1">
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
              class="flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition"
              [class]="stat.isBustHazardForActivePlayer 
                ? 'bg-[#ffdad6]/60 border-[#ba1a1a]/40 text-[#ba1a1a] font-bold' 
                : 'bg-[#fffdf8] border-[#e2bfb9] text-[#1e1b18] hover:bg-[#faf2ed]'"
            >
              <div class="flex items-center gap-2">
                <span
                  class="w-6 h-6 rounded flex items-center justify-center font-display font-black text-xs shadow-xs"
                  [class]="stat.isBustHazardForActivePlayer ? 'bg-[#ba1a1a] text-white' : 'bg-[#faf2ed] border border-[#e2bfb9] text-[#1e1b18]'"
                >
                  {{ stat.numberValue !== undefined ? stat.numberValue : '★' }}
                </span>
                <span class="truncate max-w-[115px] font-stamp text-[11px]">
                  @if (stat.isBustHazardForActivePlayer) {
                    <span class="text-[#ba1a1a] font-bold">BUST HAZARD</span>
                  } @else {
                    {{ stat.label }}
                  }
                </span>
              </div>

              <div class="flex items-center gap-4 text-xs font-semibold">
                <span class="w-12 text-center font-display font-bold" [class.text-[#ae291b]]="stat.inDeckRemaining > 0" [class.text-[#8e706b]]="stat.inDeckRemaining === 0">
                  {{ stat.inDeckRemaining }} / {{ stat.totalInDeck }}
                </span>
                <span class="w-12 text-center text-[#8e706b] font-stamp">
                  {{ stat.revealedCount }}
                </span>
                <span class="w-14 text-right font-stamp text-[11px] text-[#1e1b18]">
                  {{ stat.drawChancePercent.toFixed(1) }}%
                </span>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Footer Info -->
      <div class="p-3 bg-[#faf2ed] border-t border-[#e2bfb9] text-[11px] font-stamp text-[#5a413d] flex items-center justify-between">
        <span>Cards in Draw Pile: <strong class="text-[#1e1b18] font-bold">{{ odds().deckRemainingCount }}</strong></span>
        <span>{{ deckCount() }} {{ deckCount() === 1 ? 'deck' : 'decks' }} · {{ deckCount() * 94 }} cards</span>
      </div>
    </div>
  `,
})
export class OddsMatrixDrawer {
  remainingDeckCounts = input.required<Record<string, number>>();
  drawPileCount = input.required<number>();
  activePlayer = input<PlayerState | null>(null);
  deckCount = input(1);
  dismiss = output<void>();

  odds = computed(() => {
    return calculateOddsMatrixFromCounts(
      this.remainingDeckCounts(),
      this.drawPileCount(),
      this.activePlayer(),
      this.deckCount()
    );
  });

  bustRiskColor(): string {
    const percent = this.odds().bustProbabilityPercent;
    if (this.activePlayer()?.hasSecondChance) return 'text-[#2a9d8f]';
    if (percent > 40) return 'text-[#ba1a1a]';
    if (percent > 20) return 'text-[#a96428]';
    return 'text-[#2a9d8f]';
  }

  riskBarColor(): string {
    const percent = this.odds().bustProbabilityPercent;
    if (percent > 40) return 'bg-[#ba1a1a]';
    if (percent > 20) return 'bg-[#a96428]';
    return 'bg-[#2a9d8f]';
  }
}
