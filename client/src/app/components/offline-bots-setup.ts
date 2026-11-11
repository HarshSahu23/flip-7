import { ChangeDetectionStrategy, Component, computed, output, signal } from '@angular/core';
import { clampPlayerCount, MAX_OFFLINE_BOT_PLAYERS, MIN_PLAYERS, type BotDifficulty } from '@flip7/shared';
import type { OfflineBotsConfig } from '../core/sessions/offline-game-session.service';

const DIFFICULTIES: readonly {
  value: BotDifficulty;
  title: string;
  description: string;
  icon: string;
}[] = [
  {
    value: 'low',
    title: 'Low',
    description: 'Banks early and avoids risky flips.',
    icon: 'M12 22s7-3.5 7-10V6l-7-3-7 3v6c0 6.5 7 10 7 10Z',
  },
  {
    value: 'medium',
    title: 'Medium',
    description: 'Weighs the odds and picks when to push.',
    icon: 'M12 3v17m-5 0h10M4 7h16M6 7l-3 6h6L6 7Zm12 0-3 6h6l-3-6Z',
  },
  {
    value: 'high',
    title: 'High',
    description: 'Counts cards, chases Flip 7, and pressures leaders.',
    icon: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  },
];

const TARGET_SCORES = [
  { value: 100, label: 'Quick' },
  { value: 150, label: 'Extended' },
  { value: 200, label: 'Standard' },
  { value: 300, label: 'Marathon' },
];

@Component({
  selector: 'app-offline-bots-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './offline-bots-setup.html',
  styleUrl: './offline-bots-setup.css',
})
export class OfflineBotsSetup {
  readonly back = output<void>();
  readonly startMatch = output<OfflineBotsConfig>();

  readonly difficulties = DIFFICULTIES;
  readonly targetScores = TARGET_SCORES;
  readonly botCountPresets = [1, 2, 3, 4, 5];
  readonly minBots = MIN_PLAYERS - 1;
  readonly maxBots = MAX_OFFLINE_BOT_PLAYERS - 1;

  readonly difficulty = signal<BotDifficulty>('medium');
  readonly targetScore = signal(200);
  readonly playerCount = signal(4);
  readonly botCount = computed(() => this.playerCount() - 1);
  readonly botCountLabel = computed(() => this.botCount() === 1 ? '1 bot' : `${this.botCount()} bots`);

  setBotCount(count: number): void {
    this.playerCount.set(clampPlayerCount(count + 1, MAX_OFFLINE_BOT_PLAYERS));
  }

  submit(): void {
    this.startMatch.emit({
      playerCount: this.playerCount(),
      targetScore: this.targetScore(),
      difficulty: this.difficulty(),
    });
  }
}
