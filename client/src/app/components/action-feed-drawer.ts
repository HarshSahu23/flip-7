import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { ActionFeedEntry } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-action-feed-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-14 bottom-0 right-0 w-80 max-w-[85vw] bg-[#fff8f4] border-l border-[#e2bfb9] shadow-[0_16px_40px_rgba(30,27,24,0.2)] z-40 flex flex-col select-none font-body">
      <!-- Header -->
      <div class="p-4 border-b border-[#e2bfb9] flex items-center justify-between bg-[#faf2ed]">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-[#1d3557] text-white flex items-center justify-center shadow-sm">
            <mat-icon class="text-lg">history</mat-icon>
          </div>
          <div>
            <h2 class="font-display font-black text-sm text-[#1e1b18] tracking-tight">{{ i18n.t('feed.title') }}</h2>
            <p class="text-[11px] text-[#5a413d] font-stamp">{{ i18n.t('feed.subtitle') }}</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="p-1.5 rounded-lg text-[#8e706b] hover:text-[#1e1b18] hover:bg-[#eee7e1] transition cursor-pointer"
          aria-label="Close feed"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- Feed List -->
      <div class="flex-1 overflow-y-auto p-3 space-y-2 bg-[#fff8f4]">
        @if (events().length === 0) {
          <div class="text-center py-12 text-[#8e706b] text-xs font-stamp">
            {{ i18n.t('feed.empty') }}
          </div>
        } @else {
          @for (item of events(); track item.id) {
            <div
              class="p-2.5 rounded-xl border text-xs transition flex items-start gap-2.5 shadow-xs"
              [class]="eventBadgeColor(item.type)"
            >
              <mat-icon class="text-base shrink-0 mt-0.5">{{ eventIcon(item.type) }}</mat-icon>
              <div class="flex-1 leading-snug">
                <div class="font-bold font-body">{{ item.message }}</div>
                <div class="text-[9px] font-stamp opacity-70 mt-0.5 tabular-nums">{{ formatTime(item.timestamp) }}</div>
              </div>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class ActionFeedDrawer {
  readonly i18n = inject(I18nService);
  events = input.required<ActionFeedEntry[]>();
  dismiss = output<void>();

  eventIcon(type: ActionFeedEntry['type']): string {
    switch (type) {
      case 'BUST':
        return 'cancel';
      case 'ROUND_END':
        return 'emoji_events';
      case 'ACTION_TRIGGER':
        return 'bolt';
      case 'BANK':
        return 'payments';
      case 'DEAL':
        return 'autorenew';
      case 'HIT':
        return 'style';
      default:
        return 'info';
    }
  }

  eventBadgeColor(type: ActionFeedEntry['type']): string {
    switch (type) {
      case 'BUST':
        return 'bg-[#ffdad6]/70 border-[#ba1a1a]/40 text-[#ba1a1a]';
      case 'ROUND_END':
        return 'bg-[#ffdcc4] border-[#a96428] text-[#8b4c11] font-bold';
      case 'ACTION_TRIGGER':
        return 'bg-[#bbd3fd]/50 border-[#485f84]/40 text-[#1d3557]';
      case 'BANK':
        return 'bg-[#2a9d8f]/15 border-[#2a9d8f]/40 text-[#2a9d8f]';
      default:
        return 'bg-[#faf2ed] border-[#e2bfb9] text-[#1e1b18]';
    }
  }

  formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString(this.i18n.locale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
}
