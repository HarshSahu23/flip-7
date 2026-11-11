import { ChangeDetectionStrategy, Component, output } from '@angular/core';

@Component({
  selector: 'app-offline-mode-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="offline-modes" aria-labelledby="offline-modes-title">
      <div class="modes-heading">
        <button type="button" class="back-link" (click)="back.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 5-7 7 7 7M5 12h14" /></svg>
          Home
        </button>

        <header class="section-heading">
          <span class="mode-icon">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 2l20 20M3 8a15 15 0 0 1 3-2m4-1.4A15 15 0 0 1 21 8M6 12a10 10 0 0 1 4-2m5 .5a10 10 0 0 1 3 1.5M9 16a5 5 0 0 1 6 0m-3 4h.01" />
            </svg>
          </span>
          <h1 id="offline-modes-title">Offline Tabletop</h1>
        </header>
      </div>

      <div class="mode-options">
        <section class="mode-option" aria-labelledby="pass-and-play-title">
          <header>
            <span class="mode-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-3-12a4 4 0 0 1 0 8" />
                <circle cx="9" cy="7" r="4" />
              </svg>
            </span>
            <div>
              <h2 id="pass-and-play-title">Pass &amp; Play</h2>
              <p class="mode-caption font-stamp">Friends around the table</p>
            </div>
          </header>
          <img class="mode-art" src="covers/pass-and-play.webp" alt="" width="556" height="580" />
          <p class="mode-description">Share one device and take turns flipping cards.</p>
          <button type="button" class="mode-button" (click)="passAndPlay.emit()">
            Set up Pass &amp; Play
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 5 7 7-7 7M5 12h14" /></svg>
          </button>
        </section>

        <section class="mode-option bots-option" aria-labelledby="play-with-bots-title">
          <header>
            <span class="mode-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="4" y="7" width="16" height="13" rx="2" />
                <path d="M12 3v4M2 12v3m20-3v3M9 12h.01m6 0h.01m-6 4h6" />
              </svg>
            </span>
            <div>
              <h2 id="play-with-bots-title">Play with Bots</h2>
              <p class="mode-caption font-stamp">Solo play</p>
            </div>
          </header>
          <img class="mode-art bots-art" src="covers/play-with-bots.webp" alt="" width="556" height="730" />
          <p class="mode-description">Choose your difficulty and play against bots.</p>
          <button type="button" class="mode-button" (click)="playWithBots.emit()">
            Play with Bots
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 5 7 7-7 7M5 12h14" /></svg>
          </button>
        </section>
      </div>
    </main>
  `,
  styleUrl: './offline-mode-picker.css',
})
export class OfflineModePicker {
  readonly back = output<void>();
  readonly passAndPlay = output<void>();
  readonly playWithBots = output<void>();
}
