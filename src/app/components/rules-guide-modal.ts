import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-rules-guide-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div class="w-full max-w-2xl bg-neutral-900 border border-neutral-750 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <!-- Header -->
        <div class="px-6 py-5 border-b border-neutral-800 bg-neutral-950/70 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <mat-icon class="text-2xl">menu_book</mat-icon>
            </div>
            <div>
              <h2 class="text-lg font-black text-white tracking-tight uppercase">Official Flip 7 Rules Guide (Edition 3.1)</h2>
              <p class="text-xs text-neutral-400">Strict official ruleset & scoring mechanics</p>
            </div>
          </div>
          <button
            type="button"
            (click)="dismiss.emit()"
            class="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
            aria-label="Close rules"
          >
            <mat-icon class="text-lg">close</mat-icon>
          </button>
        </div>

        <!-- Rules Content -->
        <div class="p-6 overflow-y-auto space-y-5 text-sm text-neutral-300">
          <!-- 1. Objective -->
          <div class="space-y-1.5">
            <h3 class="font-extrabold text-amber-400 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">flag</mat-icon>
              <span>1. The Objective & Target Score</span>
            </h3>
            <p class="text-xs leading-relaxed text-neutral-300">
              Score points by accumulating unique number cards and modifiers. If you draw a duplicate number, you BUST (lose all round cards and score 0)! First player to reach the winning target score (default 200 points) wins the match!
            </p>
          </div>

          <!-- 2. The 94-Card Deck -->
          <div class="space-y-1.5">
            <h3 class="font-extrabold text-amber-400 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">style</mat-icon>
              <span>2. Official Deck Composition (94 Cards Total)</span>
            </h3>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="p-2.5 rounded-xl bg-neutral-850 border border-neutral-800">
                <strong class="text-white">79 Number Cards (0 to 12):</strong>
                <p class="text-neutral-400 mt-1">Each card's number equals its exact quantity in the deck: 0 (1), 1 (1), 2 (2), ..., 12 (12). Number 7 has 7 copies and triggers the Flip 7 jackpot condition.</p>
              </div>
              <div class="p-2.5 rounded-xl bg-neutral-850 border border-neutral-800">
                <strong class="text-white">9 Action Cards:</strong>
                <ul class="text-neutral-400 mt-1 space-y-0.5">
                  <li>&bull; <strong class="text-cyan-300">Second Chance (x3):</strong> Shields next duplicate bust.</li>
                  <li>&bull; <strong class="text-blue-300">Freeze (x3):</strong> Forces chosen player to bank & stay.</li>
                  <li>&bull; <strong class="text-purple-300">Flip Three (x3):</strong> Forces target to flip 3 cards.</li>
                </ul>
              </div>
            </div>
            <div class="p-2.5 rounded-xl bg-neutral-850 border border-neutral-800 text-xs">
              <strong class="text-white">6 Modifier Cards:</strong>
              <span class="text-neutral-400 ml-1">Bonus cards (<strong class="text-emerald-400">+2, +4, +6, +8, +10</strong>) add directly to points. Multiplier (<strong class="text-amber-400">x2</strong>) doubles the sum of your Number cards!</span>
            </div>
          </div>

          <!-- 3. Official Scoring Formula -->
          <div class="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-xs space-y-1">
            <h3 class="font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">calculate</mat-icon>
              <span>3. Official Scoring Formula</span>
            </h3>
            <div class="font-mono text-amber-200 font-bold">
              Total Points = (Sum of Number Cards &times; Multiplier) + Modifier Cards + Flip 7 Bonus
            </div>
            <p class="text-[11px] text-neutral-300 mt-1 leading-relaxed">
              First multiply the sum of your Number cards by 2 (if you have the x2 card), then add your additional Modifier cards (+2..+10). If you have only a +8 and no number cards, you score 8 points. If you have only x2 and no number cards, you score 0.
            </p>
          </div>

          <!-- 4. Two-Stage Round Flow -->
          <div class="space-y-1.5">
            <h3 class="font-extrabold text-amber-400 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">autorenew</mat-icon>
              <span>4. Two-Stage Round Flow</span>
            </h3>
            <div class="space-y-1 text-xs text-neutral-300">
              <p><strong>Stage A (Initial Deal):</strong> Dealer deals 1 card face-up to each player in turn order. Any Action cards drawn pause the deal immediately to be resolved, then the deal resumes.</p>
              <p><strong>Stage B (Turn Loop):</strong> Beginning with the player to the left of the dealer, players take turns choosing to <strong>Hit (draw 1 card)</strong> or <strong>Stay (bank points)</strong>. Each voluntary Hit draws 1 card, then turn passes clockwise!</p>
              <p><strong>Stay Eligibility:</strong> Per official rules, you may only Stay if you currently have at least 1 card in front of you. If you have 0 cards, you must Hit.</p>
            </div>
          </div>

          <!-- 5. Flip Three Resolution -->
          <div class="space-y-1.5">
            <h3 class="font-extrabold text-amber-400 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">filter_3</mat-icon>
              <span>5. Flip Three & Queued Actions</span>
            </h3>
            <p class="text-xs leading-relaxed text-neutral-300">
              Target player must draw 3 consecutive cards. All cards (Number, Modifier, Action) count toward the 3. If another Freeze or Flip Three is drawn, it is queued and resolved AFTER all 3 cards complete (unless the player busts, in which case queued actions are discarded). Normal turn order resumes where it was interrupted.
            </p>
          </div>

          <!-- 6. Flip 7 Instant Win -->
          <div class="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-xs">
            <h3 class="font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">stars</mat-icon>
              <span>6. The "Flip 7" Jackpot (+15 Points)</span>
            </h3>
            <p class="text-[11px] text-amber-100 mt-1">
              Collecting 7 unique number cards in one round instantly ends the round! That player receives a +15 point bonus on top of their hand, and all other active players automatically bank their current hands.
            </p>
          </div>
        </div>

        <!-- Footer -->
        <div class="p-4 border-t border-neutral-800 bg-neutral-950 flex justify-end">
          <button
            type="button"
            (click)="dismiss.emit()"
            class="px-5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs cursor-pointer transition"
          >
            Got it, Let's Play!
          </button>
        </div>
      </div>
    </div>
  `,
})
export class RulesGuideModal {
  dismiss = output<void>();
}
