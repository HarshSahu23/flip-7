import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { GameSessionAdapter } from './core/sessions/game-session.adapter';
import { ActiveSessionCoordinatorService } from './core/sessions/active-session-coordinator.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: GameSessionAdapter, useExisting: ActiveSessionCoordinatorService },
  ],
};
