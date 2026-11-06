import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Flip7GameEngine } from '@flip7/shared';
import { PlayerTile } from './player-tile';
import { MotionPreferencesService } from '../game/motion-preferences.service';
import { CardPreloaderService } from '../game/card-preloader.service';

describe('online player mat', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('ResizeObserver', undefined);
    TestBed.configureTestingModule({ providers: [
      { provide: MotionPreferencesService, useValue: { reduced: () => true } },
      { provide: CardPreloaderService, useValue: { resolveUrl: (path: string) => path } },
    ] });
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.unstubAllGlobals(); });

  function setup() {
    const engine = new Flip7GameEngine({ roomId: 'test', mode: 'ONLINE_PRIVATE', maxPlayers: 2,
      targetPoints: 200, hostPlayerId: 'a', initialPlayers: ['a', 'b'].map(id => ({ id, displayName: id })) });
    const player = engine.getPublicState().players[0];
    const view = TestBed.createComponent(PlayerTile);
    view.componentRef.setInput('player', player);
    view.componentRef.setInput('isOnline', true);
    view.componentRef.setInput('isActiveTurn', true);
    view.componentRef.setInput('turnRemainingSeconds', 30);
    view.detectChanges();
    return { view, player };
  }

  it('shows a connection dot or grey disconnected symbol without Ready text', () => {
    const { view, player } = setup();
    expect(view.nativeElement.querySelector('[aria-label="Connected"] .connected-dot')).not.toBeNull();
    expect(view.nativeElement.textContent).not.toContain('Ready');
    view.componentRef.setInput('player', { ...player, isConnected: false }); view.detectChanges();
    expect(view.nativeElement.querySelector('[aria-label="Disconnected"] .disconnected-icon').textContent).toContain('public_off');
    expect(view.nativeElement.querySelector('.connected-dot')).toBeNull();
  });

  it('moves the clock hand as the displayed countdown advances', () => {
    const { view } = setup();
    expect(view.nativeElement.querySelector('.clock-hand').style.transform).toBe('rotate(0deg)');
    view.componentRef.setInput('turnRemainingSeconds', 29); view.detectChanges();
    expect(view.nativeElement.querySelector('.clock-hand').style.transform).toBe('rotate(12deg)');
    view.componentRef.setInput('turnRemainingSeconds', 14); view.detectChanges();
    expect(view.nativeElement.querySelector('.clock-hand').style.transform).toBe('rotate(192deg)');
    expect(view.nativeElement.querySelector('.mat-turn-clock').textContent).toContain('14s');
  });
});
