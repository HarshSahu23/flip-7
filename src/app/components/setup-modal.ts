import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, FormArray, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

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
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-[#1e1b18]/50 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body animate-modal-in">
      <div class="w-full max-w-2xl bg-[#fffdf8] rounded-2xl shadow-[0_32px_64px_-12px_rgba(30,27,24,0.35)] overflow-hidden flex flex-col max-h-[90vh] border border-[#e2bfb9]/60">

        <!-- Brass Grommet Decor -->
        <div class="absolute -top-3 left-1/2 transform -translate-x-1/2 w-6 h-6 rounded-full bg-[#eee7e1] shadow-inner flex items-center justify-center z-10">
          <div class="w-3 h-3 rounded-full bg-[#8b4c11]"></div>
        </div>

        <!-- Modal Header -->
        <div class="px-6 py-5 border-b border-[#e2bfb9]/60 bg-[#faf2ed] flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-11 h-14 rounded-lg bg-[#ae291b] text-white flex flex-col items-center justify-center shadow-[0_2px_0_rgba(30,27,24,0.2),0_4px_10px_rgba(30,27,24,0.14)]">
              <span class="typo-label-stamp tracking-widest uppercase">Flip</span>
              <span class="font-display font-black text-xl leading-none">7</span>
            </div>
            <div>
              <h1 class="text-xl font-display font-black text-[#1e1b18] tracking-tight flex items-center gap-2">
                <span>FLIP 7</span>
                <span class="typo-label-stamp px-2 py-0.5 rounded-full bg-[#d5e3ff] text-[#001b3c] border border-[#485f84]/20 uppercase tracking-widest">
                  Edition 01
                </span>
              </h1>
              <p class="typo-body-sm text-[#5a413d] mt-0.5">Pass-and-play desktop card game &bull; Living room party mode</p>
            </div>
          </div>
        </div>

        <!-- Form Body -->
        <div class="p-6 overflow-y-auto space-y-6 flex-1 bg-[#fffdf8]">
          <!-- Player Count Selector -->
          <div class="space-y-2.5">
            <div class="typo-label-md uppercase tracking-wider text-[#1e1b18] flex items-center gap-1.5 font-bold">
              <mat-icon class="text-sm text-[#8b4c11]">group</mat-icon>
              <span>Number of Players (2 to 8)</span>
            </div>
            <div class="grid grid-cols-7 gap-2">
              @for (count of [2, 3, 4, 5, 6, 7, 8]; track count) {
                <button
                  type="button"
                  (click)="setPlayerCount(count)"
                  class="py-3 rounded-xl border-2 text-sm font-display font-black transition cursor-pointer"
                  [class]="playerCount() === count
                    ? 'bg-[#ae291b] border-[#ae291b] text-white shadow-[0_4px_0_rgba(143,16,7,1),0_8px_16px_rgba(174,41,27,0.2)] scale-105'
                    : 'bg-[#fffdf8] border-[#e2bfb9] text-[#1e1b18] hover:bg-[#faf2ed] hover:border-[#8e706b]'"
                >
                  {{ count }}
                </button>
              }
            </div>
          </div>

          <!-- Target Score Selector -->
          <div class="space-y-2.5">
            <div class="typo-label-md uppercase tracking-wider text-[#1e1b18] flex items-center gap-1.5 font-bold">
              <mat-icon class="text-sm text-[#8b4c11]">emoji_events</mat-icon>
              <span>Target Winning Score</span>
            </div>
            <div class="grid grid-cols-4 gap-2.5">
              @for (target of [100, 150, 200, 250]; track target) {
                <button
                  type="button"
                  (click)="targetScoreControl.setValue(target)"
                  class="py-3 rounded-xl border-2 text-sm font-display transition flex flex-col items-center justify-center cursor-pointer"
                  [class]="targetScoreControl.value === target
                    ? 'bg-[#fffdf8] border-[#ae291b] text-[#ae291b] shadow-md ring-2 ring-[#ae291b]/15 font-black'
                    : 'bg-[#fffdf8] border-[#e2bfb9] text-[#5a413d] hover:bg-[#faf2ed] hover:border-[#8e706b] font-bold'"
                >
                  <span class="text-base font-black">{{ target }} PTS</span>
                  <span class="typo-label-stamp uppercase tracking-wider opacity-70 mt-0.5">
                    {{ target === 200 ? 'Official Standard' : (target === 100 ? 'Quick Party' : 'Epic Match') }}
                  </span>
                </button>
              }
            </div>
          </div>

          <!-- Player Customization List -->
          <div class="space-y-3">
            <div class="typo-label-md uppercase tracking-wider text-[#1e1b18] flex items-center justify-between font-bold">
              <span class="flex items-center gap-1.5">
                <mat-icon class="text-sm text-[#8b4c11]">badge</mat-icon>
                <span>Player Order & Identities</span>
              </span>
              <span class="typo-label-stamp text-[#8e706b] font-normal">Clockwise seat rotation</span>
            </div>

            <form [formGroup]="setupForm" class="space-y-2.5">
              <div formArrayName="players" class="space-y-2.5">
                @for (playerGroup of playersArray.controls; track $index; let idx = $index) {
                  <div
                    [formGroupName]="idx"
                    class="flex items-center gap-3 p-3.5 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]/60 shadow-[0_1px_2px_rgba(30,27,24,0.06),inset_0_1px_1px_rgba(255,255,255,0.7)] hover:border-[#8e706b] transition"
                  >
                    <!-- Numbered Avatar Circle -->
                    <div class="relative shrink-0">
                      <div
                        class="w-10 h-10 rounded-full border-2 border-white shadow-sm flex items-center justify-center font-display font-black text-white text-sm"
                        [style.backgroundColor]="playerGroup.get('color')?.value"
                      >
                        {{ idx + 1 }}
                      </div>
                    </div>

                    <!-- Name Input -->
                    <div class="flex-1">
                      <input
                        type="text"
                        formControlName="name"
                        [placeholder]="'Player ' + (idx + 1)"
                        maxlength="20"
                        class="w-full bg-[#faf2ed] border border-[#e2bfb9] rounded-lg px-3 py-2 text-sm text-[#1e1b18] placeholder-[#8e706b] focus:outline-none focus:border-[#ae291b] focus:ring-2 focus:ring-[#ae291b]/20 font-display font-bold transition"
                      />
                    </div>

                    <!-- Color Picker Palette -->
                    <div class="flex items-center gap-1.5 shrink-0">
                      @for (col of presetColors; track col) {
                        <button
                          type="button"
                          (click)="playerGroup.get('color')?.setValue(col)"
                          class="w-5 h-5 rounded-full transition-transform hover:scale-125 border-2 border-white/80 cursor-pointer shadow-xs"
                          [style.backgroundColor]="col"
                          [class.ring-2]="playerGroup.get('color')?.value === col"
                          [class.ring-[#1e1b18]]="playerGroup.get('color')?.value === col"
                          [class.scale-110]="playerGroup.get('color')?.value === col"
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
        <div class="p-6 border-t border-[#e2bfb9]/60 bg-[#faf2ed] flex items-center justify-between">
          <div class="typo-body-sm text-[#5a413d] flex items-center gap-1.5">
            <mat-icon class="text-sm text-[#ae291b]">verified</mat-icon>
            <span>Official Edition 3.1 Rules &bull; 94-Card Deck</span>
          </div>

          <button
            type="button"
            (click)="submitSetup()"
            class="btn-desk-primary px-7 py-4 flex items-center gap-2.5"
          >
            <span class="font-display font-black tracking-wide">START TABLETOP MATCH</span>
            <mat-icon class="text-base">arrow_forward</mat-icon>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SetupModal {
  startMatch = output<SetupResult>();

  presetColors = PRESET_COLORS;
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
    this.playerCount.set(count);
    this.playersArray.clear();

    for (let i = 0; i < count; i++) {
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
