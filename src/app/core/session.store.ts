import { Injectable, signal } from '@angular/core';

const SESSION_STORAGE_KEY = 'aviso-portal-session';

interface PortalSession {
  email: string;
  remember: boolean;
}

/**
 * Portal session state. NOTE: this is a client-only demo session, not real
 * authentication — see the project README. It exists so the prototype has a
 * gated "portal" experience without requiring the (out of scope, see plan)
 * backend integration.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly session = signal<PortalSession | null>(this.readStoredSession());

  readonly isAuthenticated = () => this.session() !== null;
  readonly currentEmail = () => this.session()?.email ?? '';

  login(email: string, remember: boolean): void {
    const next: PortalSession = { email: email.trim(), remember };
    this.session.set(next);
    this.getStorage()?.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
  }

  logout(): void {
    this.session.set(null);
    this.getStorage()?.removeItem(SESSION_STORAGE_KEY);
  }

  private readStoredSession(): PortalSession | null {
    const raw = this.getStorage()?.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PortalSession;
    } catch {
      return null;
    }
  }

  private getStorage(): Storage | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  }
}
