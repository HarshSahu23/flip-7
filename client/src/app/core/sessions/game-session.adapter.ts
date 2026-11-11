// /client/src/app/core/sessions/game-session.adapter.ts
import { Signal } from '@angular/core';
import { PublicRoomState } from '@flip7/shared';

export abstract class GameSessionAdapter {
  abstract readonly roomState: Signal<PublicRoomState | null>;
  abstract readonly myPlayerId: Signal<string | null>; // Local turn actor for pass and play, otherwise the human player ID.

  abstract hit(): void;
  abstract bank(): void;
  abstract selectActionTarget(targetPlayerId: string): void;
  abstract startNextRound(): void;
  abstract restartMatch(): void;
  abstract leaveSession(): void;
}
