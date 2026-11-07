import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { RuntimeConfigService } from '../config/runtime-config.service';
import { signInAnonymously, updateProfile } from 'firebase/auth';

const firebase = vi.hoisted(() => ({ listener: null as null | ((user: unknown) => Promise<void>) }));
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({ currentUser: null })),
  onIdTokenChanged: vi.fn((_auth, listener) => { firebase.listener = listener; }),
  signInAnonymously: vi.fn(),
  updateProfile: vi.fn(),
}));

describe('restoring online sign-in', () => {
  beforeEach(() => {
    firebase.listener = null;
    vi.mocked(signInAnonymously).mockReset();
    vi.mocked(updateProfile).mockReset();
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

  it('keeps the entered guest nickname when Firebase emits before profile update', async () => {
    const auth = TestBed.inject(AuthService);
    const user = { uid: 'firebase-user', displayName: null as string | null, isAnonymous: true,
      getIdToken: vi.fn(async () => 'named-token') };
    vi.mocked(signInAnonymously).mockImplementation(async () => {
      await firebase.listener!(user);
      return { user } as never;
    });
    vi.mocked(updateProfile).mockImplementation(async (_user, profile) => {
      user.displayName = profile.displayName ?? null;
      await firebase.listener!(user);
    });
    await auth.continueAsGuest('  Ace Hunter  ');
    expect(updateProfile).toHaveBeenCalledWith(user, { displayName: 'Ace Hunter' });
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(auth.currentUser()?.displayName).toBe('Ace Hunter');
    // Only the explicit exchange runs; neither intermediate token event connects a Guest identity.
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/api/auth/session'))).toHaveLength(1);
    await firebase.listener!(user);
    expect(auth.currentUser()?.displayName).toBe('Ace Hunter');
  });

  it('ignores a stale restored session that finishes after guest sign-in', async () => {
    const auth = TestBed.inject(AuthService);
    auth.init();
    await vi.waitFor(() => expect(firebase.listener).not.toBeNull());
    let finishRestore!: (value: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finishRestore = resolve; }));
    const restoring = firebase.listener!({ uid: 'old', displayName: 'Guest old', isAnonymous: true,
      getIdToken: async () => 'old-token' });
    await vi.waitFor(() => expect(finishRestore).toBeDefined());
    vi.mocked(signInAnonymously).mockResolvedValue({ user: { getIdToken: async () => 'new-token' } } as never);
    await auth.continueAsGuest('Ace Hunter');
    finishRestore({ ok: true, json: async () => ({ uid: 'plr_old', displayName: 'Guest old', isGuest: true }) } as Response);
    await restoring;
    expect(auth.currentUser()?.displayName).toBe('Ace Hunter');
    expect(auth.currentUser()?.token).toBe('new-token');
  });
});
