import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, FormArray, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

export interface SetupResult {
  players: { name: string; color: string; avatarSeed: string }[];
  targetScore: number;
}

const PRESET_COLORS = [
  '#ef4444', // Red
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316', // Orange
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
    <div class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div class="w-full max-w-2xl bg-neutral-900 border border-neutral-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <!-- Modal Header -->
        <div class="px-6 py-5 border-b border-neutral-800 bg-gradient-to-r from-neutral-900 via-neutral-850 to-neutral-900 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shadow-lg shadow-amber-500/10">
              <mat-icon class="text-2xl">style</mat-icon>
            </div>
            <div>
              <h1 class="text-xl font-black text-white tracking-tight flex items-center gap-2">
                <span>FLIP 7</span>
                <span class="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-widest">
                  Table Match
                </span>
              </h1>
              <p class="text-xs text-neutral-400">Configure players & target score for shared-screen play</p>
            </div>
          </div>
        </div>

        <!-- Form Body -->
        <div class="p-6 overflow-y-auto space-y-6 flex-1">
          <!-- Player Count Selector -->
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
              <mat-icon class="text-sm text-neutral-400">group</mat-icon>
              <span>Number of Players (2 to 8)</span>
            </div>
            <div class="grid grid-cols-7 gap-2">
              @for (count of [2, 3, 4, 5, 6, 7, 8]; track count) {
                <button
                  type="button"
                  (click)="setPlayerCount(count)"
                  class="py-2.5 rounded-xl border text-sm font-extrabold transition"
                  [class]="playerCount() === count 
                    ? 'bg-amber-500 border-amber-400 text-neutral-950 shadow-md shadow-amber-500/25 scale-105' 
                    : 'bg-neutral-800/80 border-neutral-700 text-neutral-300 hover:bg-neutral-750'"
                >
                  {{ count }}
                </button>
              }
            </div>
          </div>

          <!-- Target Score Selector -->
          <div class="space-y-2">
            <div class="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
              <mat-icon class="text-sm text-neutral-400">emoji_events</mat-icon>
              <span>Target Winning Score</span>
            </div>
            <div class="grid grid-cols-4 gap-2.5">
              @for (target of [100, 150, 200, 250]; track target) {
                <button
                  type="button"
                  (click)="targetScoreControl.setValue(target)"
                  class="py-2.5 rounded-xl border text-sm font-extrabold transition flex flex-col items-center justify-center"
                  [class]="targetScoreControl.value === target 
                    ? 'bg-neutral-800 border-amber-400 text-amber-300 shadow-md ring-1 ring-amber-400/40' 
                    : 'bg-neutral-800/60 border-neutral-700 text-neutral-400 hover:bg-neutral-800'"
                >
                  <span class="text-base font-black">{{ target }}</span>
                  <span class="text-[9px] font-semibold uppercase opacity-60">
                    {{ target === 200 ? 'Standard' : (target === 100 ? 'Quick' : 'Extended') }}
                  </span>
                </button>
              }
            </div>
          </div>

          <!-- Player Customization List -->
          <div class="space-y-3">
            <div class="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center justify-between">
              <span class="flex items-center gap-1.5">
                <mat-icon class="text-sm text-neutral-400">badge</mat-icon>
                <span>Player Names & Colors</span>
              </span>
              <span class="text-[10px] text-neutral-400 font-normal">Pass-and-play order</span>
            </div>

            <form [formGroup]="setupForm" class="space-y-2.5">
              <div formArrayName="players" class="space-y-2.5">
                @for (playerGroup of playersArray.controls; track $index; let idx = $index) {
                  <div
                    [formGroupName]="idx"
                    class="flex items-center gap-3 p-3 rounded-2xl bg-neutral-850/80 border border-neutral-700/80 hover:border-neutral-600 transition"
                  >
                    <!-- Color Swatch Circle -->
                    <div class="relative shrink-0">
                      <div
                        class="w-10 h-10 rounded-xl border-2 border-white/20 shadow-md flex items-center justify-center font-black text-white text-sm"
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
                        class="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 font-semibold"
                      />
                    </div>

                    <!-- Color Picker Palette Dropdown/Buttons -->
                    <div class="flex items-center gap-1.5 shrink-0">
                      @for (col of presetColors; track col) {
                        <button
                          type="button"
                          (click)="playerGroup.get('color')?.setValue(col)"
                          class="w-5 h-5 rounded-full transition-transform hover:scale-125 border border-white/20"
                          [style.backgroundColor]="col"
                          [class.ring-2]="playerGroup.get('color')?.value === col"
                          [class.ring-white]="playerGroup.get('color')?.value === col"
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
        <div class="p-6 border-t border-neutral-800 bg-neutral-950/80 flex items-center justify-between">
          <div class="text-xs text-neutral-400 flex items-center gap-1.5">
            <mat-icon class="text-sm text-amber-400">bolt</mat-icon>
            <span>Pass-and-play ready &bull; 100% Offline</span>
          </div>

          <button
            type="button"
            (click)="submitSetup()"
            class="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-black text-sm tracking-wide shadow-lg shadow-amber-500/25 flex items-center gap-2 cursor-pointer transition active:scale-95"
          >
            <span>START MATCH</span>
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
