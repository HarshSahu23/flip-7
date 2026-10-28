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

  private readonly _currentUser = signal<AuthUser | null>(null);
  private readonly _authError = signal<string | null>(null);
  private readonly _isLoading = signal<boolean>(false);

  public readonly currentUser = this._currentUser.asReadonly();
  public readonly authError = this._authError.asReadonly();
  public readonly isLoading = this._isLoading.asReadonly();
  public readonly isAuthenticated = computed(() => this._currentUser() !== null);

  public init(): void {
    if (typeof window === 'undefined') return;

    const fbCfg = this.runtimeConfig.firebaseConfig();
    if (fbCfg?.apiKey && fbCfg?.projectId) {
      try {
        this.firebaseApp = initializeApp({
          apiKey: fbCfg.apiKey,
          authDomain: fbCfg.authDomain || `${fbCfg.projectId}.firebaseapp.com`,
          projectId: fbCfg.projectId,
        });
        this.firebaseAuth = getAuth(this.firebaseApp);
        onIdTokenChanged(this.firebaseAuth, async (user) => {
          if (user) {
            const token = await user.getIdToken();
            this._currentUser.set({
              uid: user.uid,
              displayName: user.displayName || `Guest ${user.uid.slice(0, 4)}`,
              email: user.email,
              isGuest: user.isAnonymous,
              token,
            });
          } else {
            this._currentUser.set(null);
          }
        });
        return;
      } catch {
        // Report unavailable sign-in below.
      }
    }

    this._authError.set('Online sign-in is unavailable. Check the Firebase configuration.');
  }

  public async continueAsGuest(nickname: string): Promise<AuthUser> {
    this._isLoading.set(true);
    this._authError.set(null);
    const cleanName = nickname.trim() || `Guest ${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      if (this.firebaseAuth) {
        const cred = await signInAnonymously(this.firebaseAuth);
        await updateProfile(cred.user, { displayName: cleanName });
        const token = await cred.user.getIdToken(true);
        const authUser: AuthUser = {
          uid: cred.user.uid,
          displayName: cleanName,
          email: null,
          isGuest: true,
          token,
        };
        this._currentUser.set(authUser);
        return authUser;
      }

      throw new Error('Online sign-in is unavailable. Check the Firebase configuration.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sign in as guest';
      this._authError.set(msg);
      throw err;
    } finally {
      this._isLoading.set(false);
    }
  }

  /**
   * Signs in with Google or links an existing anonymous guest account via linkWithPopup
   * so guests never lose their current UID or session progress.
   */
  public async signInOrLinkWithGoogle(preferredDisplayName?: string): Promise<AuthUser> {
    this._isLoading.set(true);
    this._authError.set(null);

    try {
      if (this.firebaseAuth) {
        const provider = new GoogleAuthProvider();
        const currentFbUser = this.firebaseAuth.currentUser;
        let userCred;
        if (currentFbUser && currentFbUser.isAnonymous) {
          userCred = await linkWithPopup(currentFbUser, provider);
        } else {
          userCred = await signInWithPopup(this.firebaseAuth, provider);
        }
        const token = await userCred.user.getIdToken(true);
        const authUser: AuthUser = {
          uid: userCred.user.uid,
          displayName:
            userCred.user.displayName || preferredDisplayName || 'Google Tabletop Player',
          email: userCred.user.email,
          isGuest: false,
          token,
        };
        this._currentUser.set(authUser);
        return authUser;
      }

      throw new Error('Online sign-in is unavailable. Check the Firebase configuration.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google authentication failed';
      this._authError.set(msg);
      throw err;
    } finally {
      this._isLoading.set(false);
    }
  }

  public async signOut(): Promise<void> {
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
    const user = this.firebaseAuth?.currentUser;
    if (!user) throw new Error('Sign in to play online.');
    return user.getIdToken();
  }
}
