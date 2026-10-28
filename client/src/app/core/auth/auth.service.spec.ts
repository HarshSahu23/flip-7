import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { RuntimeConfigService } from '../config/runtime-config.service';

const firebase = vi.hoisted(() => ({ listener: null as null | ((user: unknown) => Promise<void>) }));
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({ currentUser: null })),
  onIdTokenChanged: vi.fn((_auth, listener) => { firebase.listener = listener; }),
}));

describe('restoring online sign-in', () => {
  beforeEach(() => {
    firebase.listener = null;
    TestBed.configureTestingModule({ providers: [AuthService, {
      provide: RuntimeConfigService,
      useValue: { serverEndpoint: () => 'https://trusted.example' },
    }] });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.endsWith('/api/auth/config')
        ? { firebase: { apiKey: 'public-key', projectId: 'project', authDomain: 'project.firebaseapp.com' } }
        : { uid: 'plr_123', displayName: 'Guest', isGuest: true },
    })));
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.unstubAllGlobals(); });

  it('initializes Firebase on startup and restores the verified session', async () => {
    const auth = TestBed.inject(AuthService);
    auth.init();
    await vi.waitFor(() => expect(firebase.listener).not.toBeNull());
    await firebase.listener!({ uid: 'firebase-user', displayName: 'Ada', isAnonymous: true,
      getIdToken: async () => 'token' });
    expect(auth.currentUser()?.uid).toBe('plr_123');
    expect(auth.currentUser()?.displayName).toBe('Ada');
  });
});
