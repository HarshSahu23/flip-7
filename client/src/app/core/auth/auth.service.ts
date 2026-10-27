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
  onAuthStateChanged,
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

const LOCAL_AUTH_STORAGE_KEY = 'flip7_auth_identity_v1';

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
        onAuthStateChanged(this.firebaseAuth, async (user) => {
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
        // Fallback to local token provider if Firebase client keys are not configured
      }
    }

    // Restore persisted identity from localStorage
    const saved = localStorage.getItem(LOCAL_AUTH_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as AuthUser;
        if (parsed.uid && parsed.token) {
          this._currentUser.set(parsed);
        }
      } catch {
        localStorage.removeItem(LOCAL_AUTH_STORAGE_KEY);
      }
    }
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

      const existing = this._currentUser();
      const uid =
        existing?.uid ||
        `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const authUser = this.createStructuredAuthUser({
        uid,
        displayName: cleanName,
        email: null,
        isGuest: true,
      });
      this.persistUser(authUser);
      return authUser;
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

      // Account linking preserving existing Guest UID if currently signed in as guest
      const existing = this._currentUser();
      const uid =
        existing?.uid ||
        `google_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const displayName =
        preferredDisplayName?.trim() ||
        (existing?.displayName && !existing.displayName.startsWith('Guest')
          ? existing.displayName
          : 'Atelier Member');
      const email = `${displayName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@gmail.com`;

      const authUser = this.createStructuredAuthUser({
        uid,
        displayName,
        email,
        isGuest: false,
      });
      this.persistUser(authUser);
      return authUser;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google authentication failed';
      this._authError.set(msg);
      throw err;
    } finally {
      this._isLoading.set(false);
    }
  }

  public updateDisplayName(newName: string): void {
    const cur = this._currentUser();
    if (!cur) return;
    const clean = newName.trim().slice(0, 24);
    if (!clean) return;

    const updated = this.createStructuredAuthUser({
      uid: cur.uid,
      displayName: clean,
      email: cur.email,
      isGuest: cur.isGuest,
    });
    this.persistUser(updated);
  }

  public async signOut(): Promise<void> {
    if (this.firebaseAuth) {
      await fbSignOut(this.firebaseAuth);
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem(LOCAL_AUTH_STORAGE_KEY);
    }
    this._currentUser.set(null);
  }

  public async fetchMyLifetimeHistory(): Promise<PlayerHistoryResponse | null> {
    const user = this._currentUser();
    if (!user) return null;

    const baseUrl = this.runtimeConfig.serverEndpoint() || '';
    try {
      const res = await fetch(`${baseUrl}/api/players/me/history`, {
        headers: {
          Authorization: `Bearer ${user.token}`,
        },
      });
      if (!res.ok) return null;
      return (await res.json()) as PlayerHistoryResponse;
    } catch {
      return null;
    }
  }

  private createStructuredAuthUser(payload: {
    uid: string;
    displayName: string;
    email: string | null;
    isGuest: boolean;
  }): AuthUser {
    const encoded = btoa(
      unescape(
        encodeURIComponent(
          JSON.stringify({
            uid: payload.uid,
            displayName: payload.displayName,
            email: payload.email,
            isGuest: payload.isGuest,
          })
        )
      )
    );
    return {
      ...payload,
      token: `flip7_auth_${encoded}`,
    };
  }

  private persistUser(user: AuthUser): void {
    this._currentUser.set(user);
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify(user));
    }
  }
}
