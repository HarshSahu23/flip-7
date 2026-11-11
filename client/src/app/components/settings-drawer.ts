import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { MotionPreferencesService } from '../game/motion-preferences.service';
import { TablePreferencesService } from '../game/table-preferences.service';
import { I18nService } from '../core/i18n/i18n.service';
import { LocaleCode } from '../core/i18n/translations';
import { sounds } from '../game/audio';

@Component({
  selector: 'app-settings-drawer',
  imports: [A11yModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      id="settings-drawer"
      data-purpose="settings-side-drawer"
      class="settings-drawer fixed top-0 right-0 h-full w-full max-w-[450px] bg-[#FAF6EF] ink-border border-y-0 border-r-0 z-50 flex flex-col shadow-[-12px_0px_32px_rgba(25,22,20,0.16)] paper-texture text-[#191614] font-body"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
    >
      <!-- BEGIN: DrawerHeader -->
      <header class="pt-8 pb-5 px-7 border-b border-[#E6DFD5] flex items-start justify-between relative bg-[#FDFBF7]/80 backdrop-blur-sm shrink-0">
        <div class="space-y-1">
          <span class="inline-block text-[11px] font-bold uppercase font-display text-[#A43F26] letterpress-tag">
            {{ i18n.t('settings.kicker') }}
          </span>
          <h2 id="drawer-title" class="text-3xl font-extrabold font-display tracking-tight text-[#191614] leading-tight">
            {{ i18n.t('settings.title') }}
          </h2>
        </div>

        <button
          id="btn-close-drawer"
          type="button"
          data-purpose="close-button"
          (click)="dismiss.emit()"
          [attr.aria-label]="i18n.t('settings.close')"
          class="w-10 h-10 min-h-0 rounded-full bg-[#FDFBF7] border border-[#191614]/70 shadow-[2px_2px_0px_rgba(25,22,20,0.95)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none active:translate-x-[2px] active:translate-y-[2px] transition-all flex items-center justify-center text-[#2A2421] hover:text-[#191614] focus:outline-none focus:ring-2 focus:ring-[#C25438] cursor-pointer"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 24 24" aria-hidden="true">
            <line x1="18" x2="6" y1="6" y2="18"></line>
            <line x1="6" x2="18" y1="6" y2="18"></line>
          </svg>
        </button>
      </header>
      <!-- END: DrawerHeader -->

      <!-- BEGIN: DrawerBody -->
      <div class="flex-1 overflow-y-auto px-7 py-6 space-y-6">
        <!-- Settings Items Group -->
        <section class="divide-y divide-[#E6DFD5]" data-purpose="toggle-options-group">
          <!-- 1. Motion Item -->
          <div class="py-4 first:pt-0 flex items-center justify-between gap-4 group">
            <div class="flex items-start gap-3.5">
              <div class="mt-0.5 w-7 h-7 rounded-md bg-[#F3ECE0]/90 border border-[#B8ACA2]/80 flex items-center justify-center text-[#423B36] flex-shrink-0 group-hover:border-[#2A2421] transition-colors">
                <svg class="w-4 h-4 text-[#2A2421]" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="8" cy="12" r="5"></circle>
                  <circle cx="16" cy="12" r="5"></circle>
                </svg>
              </div>
              <div>
                <label for="toggle-motion" class="text-base font-bold text-[#191614] font-display cursor-pointer block select-none">
                  {{ i18n.t('settings.motionTitle') }}
                </label>
                <p class="text-xs text-[#635952] font-body leading-relaxed mt-0.5 select-none">
                  {{ i18n.t('settings.motionDesc') }}
                </p>
              </div>
            </div>

            <button
              id="toggle-motion"
              type="button"
              role="switch"
              [attr.aria-checked]="!motion.reduced()"
              [attr.aria-label]="i18n.t('settings.motionTitle')"
              (click)="motion.toggle()"
              class="relative inline-block w-12 h-7 min-h-0 rounded-full border border-[#191614] cursor-pointer transition-colors duration-200 ease-in shadow-inner flex-shrink-0"
              [class]="!motion.reduced() ? 'bg-[#2F6E65]' : 'bg-[#B8ACA2]/80'"
            >
              <span
                class="absolute top-[2px] left-[3px] w-5 h-5 border border-[#191614] rounded-full transition-transform duration-200 ease-out shadow-[2px_2px_0px_rgba(25,22,20,0.95)]"
                [class]="!motion.reduced() ? 'translate-x-5 bg-[#FAF6EF]' : 'translate-x-0 bg-white'"
              ></span>
            </button>
          </div>

          <!-- 2. Sound Item -->
          <div class="py-4 flex items-center justify-between gap-4 group">
            <div class="flex items-start gap-3.5">
              <div class="mt-0.5 w-7 h-7 rounded-md bg-[#F3ECE0]/90 border border-[#B8ACA2]/80 flex items-center justify-center text-[#423B36] flex-shrink-0 group-hover:border-[#2A2421] transition-colors">
                <svg class="w-4 h-4 text-[#2A2421]" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                </svg>
              </div>
              <div>
                <label for="toggle-sound" class="text-base font-bold text-[#191614] font-display cursor-pointer block select-none">
                  {{ i18n.t('settings.soundTitle') }}
                </label>
                <p class="text-xs text-[#635952] font-body leading-relaxed mt-0.5 select-none">
                  {{ i18n.t('settings.soundDesc') }}
                </p>
              </div>
            </div>

            <button
              id="toggle-sound"
              type="button"
              role="switch"
              [attr.aria-checked]="soundEnabled()"
              [attr.aria-label]="i18n.t('settings.soundTitle')"
              (click)="toggleSound.emit()"
              class="relative inline-block w-12 h-7 min-h-0 rounded-full border border-[#191614] cursor-pointer transition-colors duration-200 ease-in shadow-inner flex-shrink-0"
              [class]="soundEnabled() ? 'bg-[#2F6E65]' : 'bg-[#B8ACA2]/80'"
            >
              <span
                class="absolute top-[2px] left-[3px] w-5 h-5 border border-[#191614] rounded-full transition-transform duration-200 ease-out shadow-[2px_2px_0px_rgba(25,22,20,0.95)]"
                [class]="soundEnabled() ? 'translate-x-5 bg-[#FAF6EF]' : 'translate-x-0 bg-white'"
              ></span>
            </button>
          </div>

          <!-- 3. Show My Hand at Top Item -->
          <div class="py-4 flex items-center justify-between gap-4 group">
            <div class="flex items-start gap-3.5">
              <div class="mt-0.5 w-7 h-7 rounded-md bg-[#F3ECE0]/90 border border-[#B8ACA2]/80 flex items-center justify-center text-[#423B36] flex-shrink-0 group-hover:border-[#2A2421] transition-colors">
                <svg class="w-4 h-4 text-[#2A2421]" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                  <line x1="4" x2="20" y1="5" y2="5"></line>
                  <line x1="12" x2="12" y1="19" y2="9"></line>
                  <polyline points="7 14 12 9 17 14"></polyline>
                </svg>
              </div>
              <div>
                <label for="toggle-hand-position" class="text-base font-bold text-[#191614] font-display cursor-pointer block select-none">
                  {{ i18n.t('settings.handTopTitle') }}
                </label>
                <p class="text-xs text-[#635952] font-body leading-relaxed mt-0.5 select-none">
                  {{ i18n.t('settings.handTopDesc') }}
                </p>
              </div>
            </div>

            <button
              id="toggle-hand-position"
              type="button"
              role="switch"
              [attr.aria-checked]="preferences.ownHandFirst()"
              [attr.aria-label]="i18n.t('settings.handTopTitle')"
              (click)="preferences.ownHandFirst.set(!preferences.ownHandFirst())"
              class="relative inline-block w-12 h-7 min-h-0 rounded-full border border-[#191614] cursor-pointer transition-colors duration-200 ease-in shadow-inner flex-shrink-0"
              [class]="preferences.ownHandFirst() ? 'bg-[#2F6E65]' : 'bg-[#B8ACA2]/80'"
            >
              <span
                class="absolute top-[2px] left-[3px] w-5 h-5 border border-[#191614] rounded-full transition-transform duration-200 ease-out shadow-[2px_2px_0px_rgba(25,22,20,0.95)]"
                [class]="preferences.ownHandFirst() ? 'translate-x-5 bg-[#FAF6EF]' : 'translate-x-0 bg-white'"
              ></span>
            </button>
          </div>

          <!-- 4. Vibration Item -->
          <div class="py-4 flex items-center justify-between gap-4 group">
            <div class="flex items-start gap-3.5">
              <div class="mt-0.5 w-7 h-7 rounded-md bg-[#F3ECE0]/90 border border-[#B8ACA2]/80 flex items-center justify-center text-[#423B36] flex-shrink-0 group-hover:border-[#2A2421] transition-colors">
                <svg class="w-4 h-4 text-[#2A2421]" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2 8v8"></path>
                  <path d="M22 8v8"></path>
                  <rect height="16" rx="2" width="12" x="6" y="4"></rect>
                </svg>
              </div>
              <div>
                <label for="toggle-vibration" class="text-base font-bold text-[#191614] font-display cursor-pointer block select-none">
                  {{ i18n.t('settings.vibrationTitle') }}
                </label>
                <p class="text-xs text-[#635952] font-body leading-relaxed mt-0.5 select-none">
                  {{ i18n.t('settings.vibrationDesc') }}
                </p>
              </div>
            </div>

            <button
              id="toggle-vibration"
              type="button"
              role="switch"
              [attr.aria-checked]="preferences.vibration()"
              [attr.aria-label]="i18n.t('settings.vibrationTitle')"
              (click)="preferences.vibration.set(!preferences.vibration())"
              class="relative inline-block w-12 h-7 min-h-0 rounded-full border border-[#191614] cursor-pointer transition-colors duration-200 ease-in shadow-inner flex-shrink-0"
              [class]="preferences.vibration() ? 'bg-[#2F6E65]' : 'bg-[#B8ACA2]/80'"
            >
              <span
                class="absolute top-[2px] left-[3px] w-5 h-5 border border-[#191614] rounded-full transition-transform duration-200 ease-out shadow-[2px_2px_0px_rgba(25,22,20,0.95)]"
                [class]="preferences.vibration() ? 'translate-x-5 bg-[#FAF6EF]' : 'translate-x-0 bg-white'"
              ></span>
            </button>
          </div>
        </section>

        <!-- Languages Settings Group -->
        <section class="pt-5 border-t border-[#E6DFD5]" data-purpose="languages-settings-group" id="languages-setting-container">
          <details class="group/lang rounded-lg border border-[#E8DDCB]/80 bg-[#FDFBF7]/70 hover:border-[#423B36] transition-colors overflow-hidden" open>
            <summary class="list-none cursor-pointer flex items-center justify-between p-3.5 select-none focus:outline-none focus:ring-2 focus:ring-[#C25438] rounded-lg">
              <div class="flex items-start gap-3.5">
                <div class="mt-0.5 w-7 h-7 rounded-md bg-[#F3ECE0]/90 border border-[#B8ACA2]/80 flex items-center justify-center text-[#2A2421] flex-shrink-0 font-bold font-mono text-[11px] tracking-tight group-hover/lang:border-[#2A2421] transition-colors">
                  <span>A 文</span>
                </div>
                <div>
                  <div class="flex items-center gap-2">
                    <span class="text-base font-bold text-[#191614] font-display block">
                      {{ i18n.t('settings.languagesTitle') }}
                    </span>
                  </div>
                  <p class="text-xs text-[#635952] font-body leading-relaxed mt-0.5">
                    {{ i18n.t('settings.languagesDesc') }}
                  </p>
                </div>
              </div>
              <div class="flex items-center gap-2 pl-2">
                <span class="text-xs font-semibold text-[#A43F26] font-body">
                  {{ i18n.currentLanguage().label }}
                </span>
                <svg class="w-4 h-4 text-[#635952] transition-transform duration-200 group-open/lang:rotate-90" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </div>
            </summary>

            <div class="border-t border-[#E6DFD5] bg-[#FAF6EF]/60 p-2 space-y-1.5" role="radiogroup" [attr.aria-label]="i18n.t('settings.languagesTitle')">
              @for (lang of i18n.languages; track lang.code) {
                @let isSelected = i18n.locale() === lang.code;
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="isSelected"
                  [attr.data-lang]="lang.code"
                  (click)="selectLanguage(lang.code)"
                  [class]="isSelected
                    ? 'w-full min-h-0 flex items-center justify-between px-3 py-2 rounded-md bg-[#FDFBF7] border-2 border-[#A43F26] shadow-[2px_2px_0px_rgba(25,22,20,0.95)] text-left transition-all cursor-pointer'
                    : 'w-full min-h-0 flex items-center justify-between px-3 py-2 rounded-md border border-[#E8DDCB]/80 bg-[#FDFBF7]/50 hover:bg-[#FDFBF7] hover:border-[#423B36] text-left transition-all cursor-pointer'"
                >
                  <div class="flex items-center gap-2.5">
                    @if (isSelected) {
                      <span class="w-4 h-4 rounded-full bg-[#A43F26] text-white flex items-center justify-center flex-shrink-0">
                        <svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" viewBox="0 0 24 24" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                      </span>
                    } @else {
                      <span class="w-4 h-4 rounded-full border border-[#B8ACA2] flex-shrink-0"></span>
                    }
                    <span class="flex items-baseline gap-2">
                      <span [class]="isSelected ? 'font-display font-bold text-xs text-[#191614]' : 'font-display font-semibold text-xs text-[#2A2421]'">
                        {{ lang.label }}
                      </span>
                      @if (lang.nativeLabel) {
                        <span class="font-body text-[11px] text-[#635952]">{{ lang.nativeLabel }}</span>
                      }
                    </span>
                  </div>
                  <span
                    [class]="isSelected
                      ? 'font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-[#A43F26] text-white uppercase'
                      : 'font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-[#F3ECE0]/90 text-[#423B36] uppercase'"
                  >
                    {{ lang.badge }}
                  </span>
                </button>
              }
            </div>
          </details>
        </section>
      </div>
      <!-- END: DrawerBody -->

      <!-- BEGIN: DrawerFooter -->
      <footer class="p-5 border-t border-[#E8DDCB]/80 bg-[#FDFBF7]/60 flex items-center justify-between text-xs text-[#635952] select-none shrink-0">
        <div class="flex items-center space-x-2">
          <span class="inline-block w-2 h-2 rounded-full bg-[#2F6E65]"></span>
          <span class="font-medium text-[#423B36]">{{ i18n.t('settings.footerEdition') }}</span>
        </div>
        <div class="font-mono text-[11px] text-[#8C8077] font-semibold">
          {{ i18n.t('settings.footerVersion') }}
        </div>
      </footer>
      <!-- END: DrawerFooter -->
    </aside>
  `,
})
export class SettingsDrawer {
  readonly motion = inject(MotionPreferencesService);
  readonly preferences = inject(TablePreferencesService);
  readonly i18n = inject(I18nService);
  soundEnabled = input(true);
  toggleSound = output<void>();
  dismiss = output<void>();

  selectLanguage(code: LocaleCode): void {
    sounds.playClick();
    this.i18n.setLocale(code);
  }
}
