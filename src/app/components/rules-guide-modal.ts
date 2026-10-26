import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-rules-guide-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-[#1e1b18]/60 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body">
      <div class="w-full max-w-2xl bg-[#fff8f4] border border-[#e2bfb9] rounded-2xl shadow-[0_20px_50px_rgba(30,27,24,0.3)] overflow-hidden flex flex-col max-h-[90vh]">
        <!-- Header -->
        <div class="px-6 py-5 border-b border-[#e2bfb9] bg-[#faf2ed] flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#ae291b] text-white flex items-center justify-center shadow-md">
              <mat-icon class="text-2xl">menu_book</mat-icon>
            </div>
            <div>
              <h2 class="text-lg font-display font-black text-[#1e1b18] tracking-tight uppercase">Official Flip 7 Rules Guide (Edition 3.1)</h2>
              <p class="text-xs text-[#5a413d] font-stamp">Strict official ruleset & scoring mechanics</p>
            </div>
          </div>
          <button
            type="button"
            (click)="dismiss.emit()"
            class="p-2 rounded-xl text-[#8e706b] hover:text-[#1e1b18] hover:bg-[#eee7e1] transition cursor-pointer"
            aria-label="Close rules"
          >
            <mat-icon class="text-lg">close</mat-icon>
          </button>
        </div>

        <!-- Rules Content -->
        <div class="p-6 overflow-y-auto space-y-5 text-sm text-[#1e1b18] bg-[#fff8f4]">
          <!-- 1. Objective -->
          <div class="space-y-1.5 p-3 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
            <h3 class="font-display font-black text-[#ae291b] uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">flag</mat-icon>
              <span>1. The Objective & Target Score</span>
            </h3>
            <p class="text-xs leading-relaxed text-[#5a413d]">
              Score points by accumulating unique number cards and modifiers. If you draw a duplicate number, you <strong>BUST</strong> (lose all round cards and score 0)! First player to reach the winning target score (default 200 points) wins the match!
            </p>
          </div>

          <!-- 2. The 94-Card Deck with Authentic Card Thumbnails -->
          <div class="space-y-2 p-3 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
            <h3 class="font-display font-black text-[#1d3557] uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">style</mat-icon>
              <span>2. Official Deck Composition (94 Cards Total)</span>
            </h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div class="p-2.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/70 flex items-start gap-2.5">
                <img src="/cards/num_7.png" alt="Card 7" class="w-10 h-16 rounded shadow-xs shrink-0" />
                <div>
                  <strong class="text-[#1e1b18] font-bold">79 Number Cards (0 to 12):</strong>
                  <p class="text-[#5a413d] text-[11px] mt-0.5">Card value equals its quantity: 0 (x1), 1 (x1), 2 (x2)... 12 (x12). Number 7 has 7 copies!</p>
                </div>
              </div>
              <div class="p-2.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/70 flex items-start gap-2.5">
                <img src="/cards/action_second_chance.png" alt="Second Chance" class="w-10 h-16 rounded shadow-xs shrink-0" />
                <div>
                  <strong class="text-[#1e1b18] font-bold">9 Action Cards:</strong>
                  <ul class="text-[#5a413d] text-[11px] mt-0.5 space-y-0.5">
                    <li>&bull; <strong>Second Chance (x3):</strong> Shields duplicate bust.</li>
                    <li>&bull; <strong>Freeze (x3):</strong> Forces chosen player to stay.</li>
                    <li>&bull; <strong>Flip Three (x3):</strong> Forces player to flip 3 cards.</li>
                  </ul>
                </div>
              </div>
            </div>
            <div class="p-2.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/70 text-xs flex items-center gap-3">
              <img src="/cards/mod_times_2.png" alt="x2" class="w-8 h-12 rounded shadow-xs shrink-0" />
              <div>
                <strong class="text-[#1e1b18]">6 Modifier Cards:</strong>
                <span class="text-[#5a413d] ml-1">Bonus cards (<strong class="text-[#2a9d8f]">+2, +4, +6, +8, +10</strong>) add points. Multiplier (<strong class="text-[#ae291b]">x2</strong>) doubles number card sum!</span>
              </div>
            </div>
          </div>

          <!-- 3. Official Scoring Formula -->
          <div class="p-3.5 rounded-xl bg-[#faf2ed] border-2 border-[#f4a261]/60 text-xs space-y-1.5 shadow-xs">
            <h3 class="font-display font-black text-[#8b4c11] uppercase tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">calculate</mat-icon>
              <span>3. Official Scoring Formula (Edition 3.1)</span>
            </h3>
            <div class="font-stamp text-[#ae291b] font-bold text-sm bg-[#fffdf8] p-2 rounded border border-[#e2bfb9]">
              Total Points = (Sum of Number Cards &times; Multiplier) + Modifier Cards + Flip 7 Bonus
            </div>
            <p class="text-[11px] text-[#5a413d] leading-relaxed">
              First multiply the sum of your Number cards by 2 (if you have the x2 card), then add your additional Modifier cards (+2..+10). If you have only a +8 and no number cards, you score 8 points. If you have only x2 and no number cards, you score 0.
            </p>
          </div>

          <!-- 4. Two-Stage Round Flow -->
          <div class="space-y-1.5 p-3 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
            <h3 class="font-display font-black text-[#ae291b] uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">autorenew</mat-icon>
              <span>4. Two-Stage Round Flow</span>
            </h3>
            <div class="space-y-1 text-xs text-[#5a413d]">
              <p><strong>Stage A (Initial Deal):</strong> Dealer deals 1 card face-up to each player in turn order. Any Action cards drawn pause the deal immediately to be resolved, then the deal resumes.</p>
              <p><strong>Stage B (Turn Loop):</strong> Beginning with the player to the left of the dealer, players take turns choosing to <strong>Hit (draw 1 card)</strong> or <strong>Stay (bank points)</strong>. Each voluntary Hit draws 1 card, then turn passes clockwise!</p>
              <p><strong>Stay Eligibility:</strong> Per official rules, you may only Stay if you currently have at least 1 card in front of you. If you have 0 cards, you must Hit.</p>
            </div>
          </div>

          <!-- 5. Flip 7 Instant Win -->
          <div class="p-3.5 rounded-xl bg-[#ffdcc4]/60 border border-[#a96428] text-xs">
            <h3 class="font-display font-black text-[#8b4c11] uppercase tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm text-[#f4a261]">stars</mat-icon>
              <span>5. The "Flip 7" Jackpot (+15 Points)</span>
            </h3>
            <p class="text-[11px] text-[#2f1400] mt-1 leading-relaxed">
              Collecting 7 unique number cards in one round instantly ends the round! That player receives a +15 point bonus on top of their hand, and all other active players automatically bank their current hands.
            </p>
          </div>
        </div>

        <!-- Footer -->
        <div class="p-4 border-t border-[#e2bfb9] bg-[#faf2ed] flex justify-end">
          <button
            type="button"
            (click)="dismiss.emit()"
            class="px-6 py-2.5 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-bold text-xs uppercase tracking-wider shadow-sm cursor-pointer transition"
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
