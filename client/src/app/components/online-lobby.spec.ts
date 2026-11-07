import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Flip7GameEngine, PublicRoomState, QueueStatusUpdatePayload } from '@flip7/shared';
import { OnlineLobby } from './online-lobby';
import { AuthService, AuthUser } from '../core/auth/auth.service';
import { RuntimeConfigService } from '../core/config/runtime-config.service';
import { OnlineSocketSessionService } from '../core/sessions/online-socket-session.service';

describe('online salon discovery and match setup', () => {
  const guest: AuthUser = { uid: 'a', displayName: 'Ace Hunter', isGuest: true, token: 'token', email: null };
  const currentUser = signal<AuthUser | null>(guest);
  const roomState = signal<PublicRoomState | null>(null);
  const queueStatus = signal<QueueStatusUpdatePayload | null>(null);
  const session = { roomState, queueStatus, connect: vi.fn(), serverError: () => null,
    createPrivateRoom: vi.fn(), joinPrivateRoom: vi.fn(), joinMatchmakingQueue: vi.fn(),
    leaveMatchmakingQueue: vi.fn(), startPrivateRoomMatch: vi.fn() };
  const auth = { currentUser, isAuthenticated: computed(() => currentUser() !== null),
    isLoading: signal(false), authError: () => null, continueAsGuest: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks(); currentUser.set(guest); roomState.set(null); queueStatus.set(null); auth.isLoading.set(false);
    TestBed.configureTestingModule({ providers: [
      { provide: AuthService, useValue: auth },
      { provide: OnlineSocketSessionService, useValue: session },
      { provide: RuntimeConfigService, useValue: { serverEndpoint: () => '', allowServerUrlOverride: () => false, inviteRoomCode: () => null } },
    ] });
  });
  afterEach(() => TestBed.resetTestingModule());

  function setup() {
    const view = TestBed.createComponent(OnlineLobby); view.detectChanges();
    const el: HTMLElement = view.nativeElement;
    const click = (text: string) => {
      const button = [...el.querySelectorAll('button')].find(b => b.textContent?.toLowerCase().includes(text.toLowerCase()));
      expect(button, text).toBeDefined(); button!.click(); view.detectChanges();
    };
    return { view, el, click };
  }

  it('starts with two real choices and keeps the chosen configuration when switching', async () => {
    const { view, el, click } = setup();
    expect(el.querySelector('.salon-profile [aria-label="Link Google account"]')).not.toBeNull();
    expect(el.querySelector('.salon-profile [aria-label="Career stats"]')).not.toBeNull();
    expect(el.querySelector('.salon-profile [aria-label="Sign out"]')).not.toBeNull();
    expect(el.textContent).not.toMatch(/ELO|ping|salons open|average queue|gold tier/i);
    expect(el.querySelector('.create-panel')).toBeNull();
    click('Configure table'); click('300');
    const count = el.querySelector('app-player-count-control input') as HTMLInputElement;
    count.value = '19'; count.dispatchEvent(new Event('change')); view.detectChanges();
    click('Create private room');
    expect(session.createPrivateRoom).toHaveBeenCalledWith(300, 19);
    click('Join a Match');
    expect(el.querySelector('.match-preferences summary')?.textContent).toContain('300 pts · 19 players');
    const code = el.querySelector('#salon-room-code') as HTMLInputElement;
    code.value = 'k7m9p2'; code.dispatchEvent(new Event('input')); view.detectChanges();
    const form = el.querySelector('.join-code-form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await view.whenStable();
    expect(session.joinPrivateRoom).toHaveBeenCalledWith('K7M9P2');
    click('Join matchmaking queue');
    expect(session.joinMatchmakingQueue).toHaveBeenCalledWith(300, 19);
    click('Create a Match');
    expect(view.componentInstance.selectedMaxPlayers()).toBe(19);
  });

  it('passes the typed nickname from the sign-in form and disables repeated sign-in while loading', async () => {
    currentUser.set(null);
    const { view, el } = setup();
    const nickname = el.querySelector('#guest-nickname-input') as HTMLInputElement;
    nickname.value = 'Mira'; nickname.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await view.whenStable();
    expect(auth.continueAsGuest).toHaveBeenCalledWith('Mira');
    auth.isLoading.set(true); view.detectChanges();
    expect([...el.querySelectorAll('.identity-actions button')].every(b => (b as HTMLButtonElement).disabled)).toBe(true);
  });

  it('keeps the existing room and queue screens ahead of discovery', () => {
    const engine = new Flip7GameEngine({ roomId: 'K7M9P2', mode: 'ONLINE_PRIVATE', targetPoints: 200,
      maxPlayers: 4, hostPlayerId: 'a', initialPlayers: [{ id: 'a', displayName: 'Ace Hunter' }, { id: 'b', displayName: 'Mira' }] });
    roomState.set(engine.getPublicState());
    const { view, el, click } = setup();
    expect(el.textContent).toContain('K7M9P2'); expect(el.textContent).toContain('Mira');
    expect(el.querySelector('.salon-discovery')).toBeNull();
    click('Start Match Now'); expect(session.startPrivateRoomMatch).toHaveBeenCalledOnce();
    queueStatus.set({ bucketKey: '200_4', targetPoints: 200, maxPlayers: 4, currentCount: 1, requiredCount: 4 });
    view.detectChanges();
    expect(el.querySelector('app-queue-waiting-card')).not.toBeNull();
    click('Leave Queue'); expect(session.leaveMatchmakingQueue).toHaveBeenCalledOnce();
  });
});
