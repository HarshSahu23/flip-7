import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-rules-guide-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-[#1e1b18]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 select-none font-body">
      <div class="w-full max-w-2xl bg-[#fff8f4] border border-[#e2bfb9] rounded-2xl shadow-[0_20px_50px_rgba(30,27,24,0.3)] overflow-hidden flex flex-col max-h-[92dvh]">
        <!-- Header -->
        <div class="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#e2bfb9] bg-[#faf2ed] flex items-center justify-between gap-2">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#ae291b] text-white flex items-center justify-center shadow-md shrink-0">
              <mat-icon class="text-xl sm:text-2xl">menu_book</mat-icon>
            </div>
            <div class="min-w-0">
              <h2 class="text-sm sm:text-lg font-display font-black text-[#1e1b18] tracking-tight uppercase truncate">{{ i18n.t('rules.title') }}</h2>
              <p class="text-[11px] sm:text-xs text-[#5a413d] font-stamp truncate">{{ i18n.t('rules.subtitle') }}</p>
            </div>
          </div>
          <button
            type="button"
            (click)="dismiss.emit()"
            class="p-2 rounded-xl text-[#8e706b] hover:text-[#1e1b18] hover:bg-[#eee7e1] transition cursor-pointer shrink-0"
            aria-label="Close rules"
          >
            <mat-icon class="text-lg">close</mat-icon>
          </button>
        </div>

        <!-- Rules Content -->
        <div class="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 text-sm text-[#1e1b18] bg-[#fff8f4]">
          <!-- 1. Objective -->
          <div class="space-y-1.5 p-3 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
            <h3 class="font-display font-black text-[#ae291b] uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">flag</mat-icon>
              <span>{{ i18n.t('rules.sec1Title') }}</span>
            </h3>
            <p class="text-xs leading-relaxed text-[#5a413d]">
              {{ i18n.t('rules.sec1Body') }}
            </p>
          </div>

          <!-- 2. The 94-Card Deck with Authentic Card Thumbnails -->
          <div class="space-y-2 p-3 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
            <h3 class="font-display font-black text-[#1d3557] uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">style</mat-icon>
              <span>{{ i18n.t('rules.sec2Title') }}</span>
            </h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div class="p-2.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/70 flex items-start gap-2.5">
                <img src="cards/mini/num_7.png" alt="Card 7" referrerpolicy="no-referrer" class="w-10 h-16 rounded shadow-xs shrink-0 object-cover" />
                <div>
                  <strong class="text-[#1e1b18] font-bold">{{ i18n.t('rules.sec2NumbersTitle') }}</strong>
                  <p class="text-[#5a413d] text-[11px] mt-0.5">{{ i18n.t('rules.sec2NumbersBody') }}</p>
                </div>
              </div>
              <div class="p-2.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/70 flex items-start gap-2.5">
                <img src="cards/mini/action_second_chance.png" alt="Second Chance" referrerpolicy="no-referrer" class="w-10 h-16 rounded shadow-xs shrink-0 object-cover" />
                <div>
                  <strong class="text-[#1e1b18] font-bold">{{ i18n.t('rules.sec2ActionsTitle') }}</strong>
                  <ul class="text-[#5a413d] text-[11px] mt-0.5 space-y-0.5">
                    <li>&bull; <strong>Second Chance (x3):</strong> {{ i18n.t('board.secondChanceDesc') }}</li>
                    <li>&bull; <strong>Freeze (x3):</strong> {{ i18n.t('board.freezeDesc') }}</li>
                    <li>&bull; <strong>Flip Three (x3):</strong> {{ i18n.t('board.flipThreeDesc') }}</li>
                  </ul>
                </div>
              </div>
            </div>
            <div class="p-2.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9]/70 text-xs flex items-center gap-3">
              <img src="cards/mini/mod_plus_10.png" alt="+10 Modifier" referrerpolicy="no-referrer" class="w-8 h-12 rounded shadow-xs shrink-0 object-cover" />
              <div>
                <strong class="text-[#1e1b18]">{{ i18n.t('rules.sec2ModifiersTitle') }}</strong>
                <span class="text-[#5a413d] ml-1"><strong class="text-[#2a9d8f]">+2, +4, +6, +8, +10</strong> · <strong class="text-[#ae291b]">x2</strong></span>
              </div>
            </div>
          </div>

          <!-- 3. Official Scoring Formula -->
          <div class="p-3.5 rounded-xl bg-[#faf2ed] border-2 border-[#f4a261]/60 text-xs space-y-1.5 shadow-xs">
            <h3 class="font-display font-black text-[#8b4c11] uppercase tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">calculate</mat-icon>
              <span>{{ i18n.t('rules.sec3Title') }}</span>
            </h3>
            <div class="font-stamp text-[#ae291b] font-bold text-sm bg-[#fffdf8] p-2 rounded border border-[#e2bfb9]">
              {{ i18n.t('rules.sec3Formula') }}
            </div>
            <p class="text-[11px] text-[#5a413d] leading-relaxed">
              {{ i18n.t('rules.sec3Body') }}
            </p>
          </div>

          <!-- 4. Persistent Deck & Two-Stage Round Flow -->
          <div class="space-y-1.5 p-3 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
            <h3 class="font-display font-black text-[#ae291b] uppercase text-xs tracking-wider flex items-center gap-1.5">
              <mat-icon class="text-sm">autorenew</mat-icon>
              <span>{{ i18n.t('rules.sec4Title') }}</span>
            </h3>
            <div class="space-y-1 text-xs text-[#5a413d]">
              <p><strong>Decks:</strong> Use one 94-card deck for every 18 players: 1–18 use one deck, 19–36 use two, and so on.</p>
              <p><strong>Persistent Deck:</strong> Set the round's cards aside and pass the remaining deck to the left, making that player the new dealer. Shuffle only the discards when the draw pile runs out.</p>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="p-4 border-t border-[#e2bfb9] bg-[#faf2ed] flex justify-end">
          <button
            type="button"
            (click)="dismiss.emit()"
            class="px-6 py-2.5 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-bold text-xs uppercase tracking-wider shadow-sm cursor-pointer transition"
          >
            {{ i18n.t('rules.returnToTable') }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class RulesGuideModal {
  readonly i18n = inject(I18nService);
  dismiss = output<void>();
}
