// /client/src/app/core/auth/auth.service.ts
import { Injectable, inject, signal, computed } from '@angular/core';
import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInAnonymously,
  GoogleAuthProvider,
  signInWithPopup,
  linkWithPopup,
  signOut as fbSignOut,
  onIdTokenChanged,
  updateProfile,
} from 'firebase/auth';
import { PlayerHistoryResponse } from '@flip7/shared';
import { RuntimeConfigService } from '../config/runtime-config.service';

export interface AuthUser {
  uid: string;
  displayName: string;
  email: string | null;
  isGuest: boolean;
  token: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private runtimeConfig = inject(RuntimeConfigService);
  private firebaseApp: FirebaseApp | null = null;
  private firebaseAuth: Auth | null = null;
  private initPromise: Promise<Auth> | null = null;
  private authStateVersion = 0;

  private readonly _currentUser = signal<AuthUser | null>(null);
  private readonly _authError = signal<string | null>(null);
  private readonly _isLoading = signal<boolean>(false);

  public readonly currentUser = this._currentUser.asReadonly();
  public readonly authError = this._authError.asReadonly();
  public readonly isLoading = this._isLoading.asReadonly();
  public readonly isAuthenticated = computed(() => this._currentUser() !== null);

  public init(): void {
    if (typeof window === 'undefined') return;
    // Initialize the listener so Firebase can restore a previous session.
    // A later sign-in attempt can retry if the server is temporarily offline.
    void this.ensureFirebaseInitialized().catch(() => undefined);
  }

  /**
   * Fetches the public Firebase Web configuration from the trusted backend.
   */
  private async ensureFirebaseInitialized(): Promise<Auth> {
    if (this.firebaseAuth) {
      return this.firebaseAuth;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      const baseUrl = this.runtimeConfig.serverEndpoint() || window.location.origin;
      let res: Response;
      try {
        res = await fetch(`${baseUrl}/api/auth/config`, { cache: 'no-store' });
      } catch {
        this.initPromise = null;
        throw new Error(
          'Cannot reach the game server. Verify the server is online before signing in.'
        );
      }

      if (!res.ok) {
        this.initPromise = null;
        throw new Error('Game server rejected authentication bootstrap request.');
      }

      const data = (await res.json()) as {
        googleAuthEnabled: boolean;
        firebase: { apiKey: string; authDomain: string; projectId: string } | null;
      };

      if (!data.firebase?.apiKey || !data.firebase?.projectId) {
        this.initPromise = null;
        throw new Error('Online sign-in is unavailable. Check the backend Firebase configuration.');
      }

      this.firebaseApp = initializeApp({
        apiKey: data.firebase.apiKey,
        authDomain: data.firebase.authDomain || `${data.firebase.projectId}.firebaseapp.com`,
        projectId: data.firebase.projectId,
      });
      this.firebaseAuth = getAuth(this.firebaseApp);

      onIdTokenChanged(this.firebaseAuth, async (user) => {
        // Anonymous auth can emit before updateProfile has saved the nickname.
        // Explicit sign-in owns the profile update and session exchange.
        if (this._isLoading()) return;
        const version = ++this.authStateVersion;
        if (user) {
          try {
            const token = await user.getIdToken();
            const scoped = await this.resolveScopedSession(
              token,
              user.displayName || `Guest ${user.uid.slice(0, 4)}`,
              user.isAnonymous
            );
            if (version === this.authStateVersion) this._currentUser.set(scoped);
          } catch {
            // Handled by explicit sign-in methods
          }
        } else {
          this._currentUser.set(null);
        }
      });

      return this.firebaseAuth;
    })();

    try {
      return await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  /**
   * Exchanges a Firebase ID token with our backend (`/api/auth/session`) to obtain
   * the opaque server-scoped player ID (`plr_...`) so raw Firebase UIDs are never exposed.
   */
  private async resolveScopedSession(
    idToken: string,
    fallbackName: string,
    isGuest: boolean
  ): Promise<AuthUser> {
    const baseUrl = this.runtimeConfig.serverEndpoint() || window.location.origin;
    const res = await fetch(`${baseUrl}/api/auth/session`, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) {
      throw new Error('Server failed to verify Firebase authentication token.');
    }
    const sessionData = (await res.json()) as {
      uid: string;
      displayName: string;
      isGuest: boolean;
    };
    return {
      uid: sessionData.uid,
      displayName: fallbackName || sessionData.displayName,
      email: null,
      isGuest: sessionData.isGuest ?? isGuest,
      token: idToken,
    };
  }

  /**
   * Signs in anonymously using Firebase Anonymous Auth (`signInAnonymously`).
   */
  public async continueAsGuest(nickname: string): Promise<AuthUser> {
    this.authStateVersion++;
    this._isLoading.set(true);
    this._authError.set(null);
    const cleanName =
      nickname.trim().slice(0, 24) || `Guest ${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      const auth = await this.ensureFirebaseInitialized();
      const cred = await signInAnonymously(auth);
      await updateProfile(cred.user, { displayName: cleanName });
      const token = await cred.user.getIdToken(true);
      const scopedUser = await this.resolveScopedSession(token, cleanName, true);
      this._currentUser.set(scopedUser);
      return scopedUser;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sign in as guest';
      this._authError.set(msg);
      throw err;
    } finally {
      this._isLoading.set(false);
    }
  }

  /**
   * Signs in with Google or links an existing Firebase anonymous guest account via `linkWithPopup`
   * so guests never lose their current UID or session progress.
   */
  public async signInOrLinkWithGoogle(preferredDisplayName?: string): Promise<AuthUser> {
    this.authStateVersion++;
    this._isLoading.set(true);
    this._authError.set(null);

    try {
      const auth = await this.ensureFirebaseInitialized();
      const provider = new GoogleAuthProvider();
      const currentFbUser = auth.currentUser;
      let userCred;
      if (currentFbUser && currentFbUser.isAnonymous) {
        userCred = await linkWithPopup(currentFbUser, provider);
      } else {
        userCred = await signInWithPopup(auth, provider);
      }

      const token = await userCred.user.getIdToken(true);
      const displayName =
        userCred.user.displayName || preferredDisplayName?.trim() || 'Google Tabletop Player';

      const scopedUser = await this.resolveScopedSession(token, displayName, false);
      this._currentUser.set(scopedUser);
      return scopedUser;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google authentication failed';
      this._authError.set(msg);
      throw err;
    } finally {
      this._isLoading.set(false);
    }
  }

  public async signOut(): Promise<void> {
    this.authStateVersion++;
    if (this.firebaseAuth) {
      await fbSignOut(this.firebaseAuth);
    }
    this._currentUser.set(null);
  }

  public async fetchMyLifetimeHistory(): Promise<PlayerHistoryResponse | null> {
    if (!this._currentUser()) return null;

    const baseUrl = this.runtimeConfig.serverEndpoint() || '';
    try {
      const res = await fetch(`${baseUrl}/api/players/me/history`, {
        headers: {
          Authorization: `Bearer ${await this.getIdToken()}`,
        },
      });
      if (!res.ok) return null;
      return (await res.json()) as PlayerHistoryResponse;
    } catch {
      return null;
    }
  }

  public async getIdToken(): Promise<string> {
    const fbUser = this.firebaseAuth?.currentUser;
    if (!fbUser) {
      throw new Error('Sign in to play online.');
    }
    return fbUser.getIdToken();
  }
}


