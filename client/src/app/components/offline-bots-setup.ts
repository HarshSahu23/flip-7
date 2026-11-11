import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { clampPlayerCount, MAX_OFFLINE_BOT_PLAYERS, MIN_PLAYERS, type BotDifficulty } from '@flip7/shared';
import type { OfflineBotsConfig } from '../core/sessions/offline-game-session.service';
import { I18nService } from '../core/i18n/i18n.service';
import { TranslationKey } from '../core/i18n/translations';

const DIFFICULTIES: readonly {
  value: BotDifficulty;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  icon: string;
}[] = [
  {
    value: 'low',
    titleKey: 'botsSetup.lowTitle',
    descriptionKey: 'botsSetup.lowDesc',
    icon: 'M12 22s7-3.5 7-10V6l-7-3-7 3v6c0 6.5 7 10 7 10Z',
  },
  {
    value: 'medium',
    titleKey: 'botsSetup.mediumTitle',
    descriptionKey: 'botsSetup.mediumDesc',
    icon: 'M12 3v17m-5 0h10M4 7h16M6 7l-3 6h6L6 7Zm12 0-3 6h6l-3-6Z',
  },
  {
    value: 'high',
    titleKey: 'botsSetup.highTitle',
    descriptionKey: 'botsSetup.highDesc',
    icon: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  },
];

const TARGET_SCORES: readonly { value: number; labelKey: TranslationKey }[] = [
  { value: 100, labelKey: 'botsSetup.quick' },
  { value: 150, labelKey: 'botsSetup.extended' },
  { value: 200, labelKey: 'botsSetup.standard' },
  { value: 300, labelKey: 'botsSetup.marathon' },
];

@Component({
  selector: 'app-offline-bots-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './offline-bots-setup.html',
  styleUrl: './offline-bots-setup.css',
})
export class OfflineBotsSetup {
  readonly i18n = inject(I18nService);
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
  readonly botCountLabel = computed(() =>
    this.botCount() === 1
      ? this.i18n.t('botsSetup.oneBot')
      : this.i18n.t('botsSetup.nBots', { count: this.botCount() })
  );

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
