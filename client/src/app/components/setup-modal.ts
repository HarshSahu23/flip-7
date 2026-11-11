import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, FormArray, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { clampPlayerCount, MAX_OFFLINE_PLAYERS } from '@flip7/shared';
import { PlayerCountControl } from './player-count-control';
import { I18nService } from '../core/i18n/i18n.service';

export interface SetupResult {
  players: { name: string; color: string; avatarSeed: string }[];
  targetScore: number;
}

const PRESET_COLORS = [
  '#ae291b', // Vermilion Punch
  '#1d3557', // Royal Indigo
  '#2a9d8f', // Forest Sage
  '#f4a261', // Marigold Sun
  '#7209b7', // Velvet Mulberry
  '#e04d3a', // Coral
  '#006874', // Teal
  '#8b4c11', // Amber Walnut
];

const DEFAULT_NAMES = [
  'Ace Hunter',
  'Lucky Lady',
  'Card Shark',
  'High Roller',
  'River Jack',
  'Diamond Dan',
  'Wildcard Zoe',
  'Royal Sam',
];

@Component({
  selector: 'app-setup-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, PlayerCountControl],
  template: `
    <div class="fixed inset-0 z-50 bg-[#1e1b18]/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 select-none font-body">
      <div class="w-full max-w-2xl bg-[#fff8f4] border border-[#e2bfb9] rounded-2xl shadow-[0_20px_50px_rgba(30,27,24,0.3)] overflow-hidden flex flex-col max-h-[92dvh]">
        <!-- Modal Header -->
        <div class="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#e2bfb9] bg-[#faf2ed] flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#ae291b] text-white flex items-center justify-center shadow-md shrink-0">
              <mat-icon class="text-xl sm:text-2xl">style</mat-icon>
            </div>
            <div class="min-w-0">
              <h1 class="text-base sm:text-xl font-display font-black text-[#1e1b18] tracking-tight truncate">
                {{ i18n.t('setupModal.title') }}
              </h1>
              <p class="hidden md:block text-[11px] sm:text-xs text-[#5a413d] truncate">{{ i18n.t('setupModal.subtitle') }}</p>
            </div>
          </div>

          <button
            type="button"
            (click)="backToModes.emit()"
            class="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#fffdf8] hover:bg-[#eee7e1] border border-[#e2bfb9] text-xs font-stamp font-bold text-[#1e1b18] flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0"
          >
            <mat-icon class="text-sm">arrow_back</mat-icon>
            <span>{{ i18n.t('setupModal.modes') }}</span>
          </button>
        </div>

        <!-- Form Body -->
        <div class="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 flex-1 bg-[#fff8f4]">
          <!-- Player Count Selector -->
          <div class="space-y-2">
            <div class="text-xs font-stamp font-bold uppercase tracking-wider text-[#1e1b18] flex items-center gap-1.5">
              <mat-icon class="text-sm text-[#8e706b]">group</mat-icon>
              <span>{{ i18n.t('setupModal.numPlayers') }}</span>
            </div>
            <app-player-count-control [value]="playerCount()" [maximum]="maxPlayers" (valueChange)="setPlayerCount($event)" />
          </div>

          <!-- Target Score Selector -->
          <div class="space-y-2">
            <div class="text-xs font-stamp font-bold uppercase tracking-wider text-[#1e1b18] flex items-center gap-1.5">
              <mat-icon class="text-sm text-[#8e706b]">emoji_events</mat-icon>
              <span>{{ i18n.t('setupModal.targetScore') }}</span>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
              @for (target of [100, 150, 200, 300]; track target) {
                <button
                  type="button"
                  (click)="targetScoreControl.setValue(target)"
                  class="py-2 sm:py-2.5 rounded-xl border text-sm font-display font-extrabold transition flex flex-col items-center justify-center cursor-pointer"
                  [class]="targetScoreControl.value === target
                    ? 'bg-[#fffdf8] border-[#ae291b] text-[#ae291b] shadow-sm ring-2 ring-[#ae291b]/20'
                    : 'bg-[#faf2ed] border-[#e2bfb9] text-[#5a413d] hover:bg-[#eee7e1]'"
                >
                  <span class="text-sm sm:text-base font-black">{{ target }} PTS</span>
                  <span class="text-[9px] font-stamp uppercase tracking-wider opacity-70">
                    {{ target === 200 ? i18n.t('botsSetup.standard') : (target === 100 ? i18n.t('botsSetup.quick') : i18n.t('botsSetup.extended')) }}
                  </span>
                </button>
              }
            </div>
          </div>

          <!-- Player Customization List -->
          <div class="space-y-3">
            <div class="text-xs font-stamp font-bold uppercase tracking-wider text-[#1e1b18] flex items-center justify-between">
              <span class="flex items-center gap-1.5">
                <mat-icon class="text-sm text-[#8e706b]">badge</mat-icon>
                <span>{{ i18n.t('setupModal.playerIdentities') }}</span>
              </span>
            </div>

            <form [formGroup]="setupForm" class="space-y-2.5">
              <div formArrayName="players" class="space-y-2.5">
                @for (playerGroup of playersArray.controls; track $index; let idx = $index) {
                  <div
                    [formGroupName]="idx"
                    class="setup-player-row flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 p-3 rounded-xl bg-[#fffdf8] border border-[#e2bfb9] shadow-xs hover:border-[#8e706b] transition"
                  >
                    <div class="flex items-center gap-2.5 flex-1 min-w-0">
                      <div class="relative shrink-0">
                        <button type="button"
                          (click)="toggleColorPicker(idx)"
                          [attr.aria-label]="'Choose color for player ' + (idx + 1)"
                          [attr.aria-expanded]="activeColorPicker() === idx"
                          [attr.aria-controls]="'player-colors-' + idx"
                          class="setup-avatar w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-white shadow-sm flex items-center justify-center font-display font-black text-white text-xs sm:text-sm"
                          [style.backgroundColor]="playerGroup.get('color')?.value"
                        >
                          {{ idx + 1 }}
                        </button>
                      </div>

                      <div class="flex-1 min-w-0">
                        <input
                          type="text"
                          [attr.aria-label]="'Player ' + (idx + 1) + ' name'"
                          formControlName="name"
                          [placeholder]="i18n.t('setupModal.playerPlaceholder', { index: idx + 1 })"
                          maxlength="20"
                          class="w-full bg-[#faf2ed] border border-[#e2bfb9] rounded-lg px-3 py-1.5 text-sm text-[#1e1b18] placeholder-[#8e706b] focus:outline-none focus:border-[#ae291b] font-display font-bold"
                        />
                      </div>
                    </div>

                    <div class="setup-color-picker" [class.color-picker-open]="activeColorPicker() === idx" [id]="'player-colors-' + idx">
                      @for (col of presetColors; track col) {
                        <button
                          type="button"
                          (click)="playerGroup.get('color')?.setValue(col); activeColorPicker.set(null)"
                          class="setup-color-swatch rounded-full transition-transform hover:scale-110 border border-white/80 cursor-pointer"
                          [style.backgroundColor]="col"
                          [class.ring-2]="playerGroup.get('color')?.value === col"
                          [class.ring-[#1e1b18]]="playerGroup.get('color')?.value === col"
                          [attr.aria-label]="'Select color ' + col"
                        ></button>
                      }
                    </div>
                  </div>
                }
              </div>
            </form>
          </div>
        </div>

        <!-- Footer / Action Buttons -->
        <div class="p-4 sm:p-6 border-t border-[#e2bfb9] bg-[#faf2ed] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div class="text-xs text-[#5a413d] flex items-center justify-center sm:justify-start gap-1.5 font-stamp">
            <mat-icon class="text-sm text-[#ae291b]">verified</mat-icon>
            <span>{{ i18n.t('setupModal.officialRulesNote') }}</span>
          </div>

          <button
            type="button"
            (click)="submitSetup()"
            class="px-6 py-3.5 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-black text-xs sm:text-sm tracking-wider uppercase shadow-[0_4px_0_rgba(143,16,7,1),0_8px_16px_rgba(174,41,27,0.3)] hover:brightness-105 active:translate-y-1 flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0"
          >
            <span>{{ i18n.t('setupModal.startMatch') }}</span>
            <mat-icon class="text-base">arrow_forward</mat-icon>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SetupModal {
  readonly i18n = inject(I18nService);
  startMatch = output<SetupResult>();
  backToModes = output<void>();

  presetColors = PRESET_COLORS;
  readonly maxPlayers = MAX_OFFLINE_PLAYERS;
  activeColorPicker = signal<number | null>(null);
  playerCount = signal(3);
  targetScoreControl = new FormControl<number>(200, { nonNullable: true });

  setupForm = new FormGroup({
    players: new FormArray<FormGroup>([]),
  });

  get playersArray(): FormArray<FormGroup> {
    return this.setupForm.get('players') as FormArray<FormGroup>;
  }

  constructor() {
    this.initPlayers(3);
  }

  private initPlayers(count: number): void {
    count = clampPlayerCount(count, this.maxPlayers);
    this.playerCount.set(count);
    this.activeColorPicker.set(null);
    while (this.playersArray.length > count) this.playersArray.removeAt(this.playersArray.length - 1);
    for (let i = this.playersArray.length; i < count; i++) {
      const group = new FormGroup({
        name: new FormControl(DEFAULT_NAMES[i] || `Player ${i + 1}`, {
          nonNullable: true,
          validators: [Validators.required],
        }),
        color: new FormControl(PRESET_COLORS[i % PRESET_COLORS.length], {
          nonNullable: true,
        }),
        avatarSeed: new FormControl(`player-${i + 1}`, { nonNullable: true }),
      });
      this.playersArray.push(group);
    }
  }

  setPlayerCount(count: number): void {
    this.initPlayers(count);
  }

  toggleColorPicker(index: number): void {
    this.activeColorPicker.update((active) => active === index ? null : index);
  }

  submitSetup(): void {
    const raw = this.setupForm.value;
    const players = (raw.players || []).map((p, idx) => ({
      name: (p.name && p.name.trim()) || `Player ${idx + 1}`,
      color: p.color || PRESET_COLORS[idx % PRESET_COLORS.length],
      avatarSeed: p.avatarSeed || `player-${idx + 1}`,
    }));

    this.startMatch.emit({
      players,
      targetScore: this.targetScoreControl.value || 200,
    });
  }
}
