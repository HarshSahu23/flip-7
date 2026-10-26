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
              <h2 class="text-lg font-black text-white tracking-tight uppercase">Official Flip 7 Rules Guide</h2>
              <p class="text-xs text-neutral-400">Press your luck, dodge duplicates, race to target points</p>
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
              <span>1. The Objective</span>
            </h3>
            <p class="text-xs leading-relaxed text-neutral-300">
              Score points by flipping number cards without drawing any duplicate number in your round hand. First player to reach the winning target score (default 200 points) wins the match!
            </p>
          </div>

          <!-- 2. The 94-Card Deck -->
          <div class="space-y-1.5">
            <h3 class="font-extrabold text-amber-400 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">style</mat-icon>
              <span>2. Triangular Deck Distribution (94 Total Cards)</span>
            </h3>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="p-2.5 rounded-xl bg-neutral-850 border border-neutral-800">
                <strong class="text-white">79 Number Cards (0 to 12):</strong>
                <p class="text-neutral-400 mt-1">Each card's number equals its quantity in the deck! (0 has 1, 1 has 1, 2 has 2, ..., 12 has 12). Higher numbers are worth more points, but carry much higher duplicate risk!</p>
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
              <span class="text-neutral-400 ml-1">Bonus cards (<strong class="text-emerald-400">+1, +2, +3, +4, +5</strong>) add directly to round points. Multiplier (<strong class="text-amber-400">x2</strong>) doubles your round score!</span>
            </div>
          </div>

          <!-- 3. Turn Actions: Hit or Stay -->
          <div class="space-y-1.5">
            <h3 class="font-extrabold text-amber-400 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">touch_app</mat-icon>
              <span>3. On Your Turn (Hit or Stay)</span>
            </h3>
            <ul class="text-xs space-y-1 list-disc list-inside text-neutral-300">
              <li><strong class="text-white">HIT (Spacebar):</strong> Flip another card from the deck. If it does not duplicate any number card you already hold, you keep it and may hit again or stay.</li>
              <li><strong class="text-white">STAY (Enter or S):</strong> Bank all your current cards and points permanently into your total score and sit out for the remainder of the round.</li>
              <li><strong class="text-rose-400">BUST:</strong> If you draw a number you already hold, you BUST! You lose all points for the round, unless you have an active <em>Second Chance</em> shield!</li>
            </ul>
          </div>

          <!-- 4. The Flip 7 Win Condition -->
          <div class="space-y-1.5 p-3 rounded-2xl bg-amber-950/30 border border-amber-500/40">
            <h3 class="font-extrabold text-amber-300 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">stars</mat-icon>
              <span>4. The "Flip 7" Jackpot Instant Round Win!</span>
            </h3>
            <p class="text-xs leading-relaxed text-amber-100">
              If any player collects <strong>7 unique number cards</strong> in a single round, the round ends immediately! That player earns a <strong>+15 bonus points</strong> on top of their hand, and all other active players automatically bank whatever points they currently have!
            </p>
          </div>

          <!-- 5. Keyboard Controls -->
          <div class="space-y-1.5">
            <h3 class="font-extrabold text-amber-400 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">keyboard</mat-icon>
              <span>5. Party Hotkeys</span>
            </h3>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="p-2 rounded-xl bg-neutral-800/80 border border-neutral-700 flex items-center justify-between">
                <span>Hit / Flip Card</span>
                <kbd class="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-600 font-mono font-bold text-white">Space</kbd>
              </div>
              <div class="p-2 rounded-xl bg-neutral-800/80 border border-neutral-700 flex items-center justify-between">
                <span>Stay / Bank Points</span>
                <kbd class="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-600 font-mono font-bold text-white">Enter / S</kbd>
              </div>
            </div>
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
