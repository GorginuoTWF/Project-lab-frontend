import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService, PortalUser } from './auth.service';

const TOKEN_STORAGE_KEY = 'aviso-portal-token';
const USER_STORAGE_KEY = 'aviso-portal-user';

export type SessionStatus = 'idle' | 'loading' | 'authenticated' | 'error';

/**
 * Real session state backed by the Go backend's JWT auth. Replaces the old
 * `{email, remember}`-in-localStorage placeholder: the token and user
 * returned by the server are now the actual source of truth for "is this
 * visitor logged in", not just a locally-set flag.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly auth = inject(AuthService);

  private readonly status = signal<SessionStatus>('idle');
  private readonly user = signal<PortalUser | null>(this.readStoredUser());
  private readonly token = signal<string | null>(this.getStorage()?.getItem(TOKEN_STORAGE_KEY) ?? null);
  private readonly errorMessage = signal<string>('');

  readonly currentStatus = this.status.asReadonly();
  readonly currentUser = this.user.asReadonly();
  readonly currentError = this.errorMessage.asReadonly();

  // A token cached from a previous visit counts as "authenticated" so a
  // page refresh doesn't flash the login screen while /api/me resolves;
  // verifySession() (called from the route guard) reconciles this against
  // the server and logs out if the token turns out to be invalid/expired.
  readonly isAuthenticated = computed(() => this.token() !== null);
  readonly currentEmail = computed(() => this.user()?.email ?? '');

  // Mirrors main.go's requireRole("auditor_qa", "admin") — used to gate the
  // certificate creation/verification UI (compliance-report.component.ts)
  // so a plain 'user' account sees an explanation instead of a raw 403 from
  // the backend. This is a UX convenience only, not the actual security
  // boundary — that boundary is enforced server-side regardless of what
  // this returns.
  readonly canManageCertifications = computed(() => {
    const role = this.user()?.role;
    return role === 'auditor_qa' || role === 'admin';
  });

  async login(email: string, password: string): Promise<boolean> {
    this.status.set('loading');
    this.errorMessage.set('');
    try {
      const res = await this.auth.login(email.trim(), password);
      this.applySession(res.token, res.user);
      return true;
    } catch (err) {
      this.status.set('error');
      this.errorMessage.set(this.extractErrorMessage(err));
      return false;
    }
  }

  async register(name: string, email: string, password: string): Promise<boolean> {
    this.status.set('loading');
    this.errorMessage.set('');
    try {
      await this.auth.register(name.trim(), email.trim(), password);
      // Registration does not return a token (matches the backend's
      // /api/register response shape) — log the new account in explicitly.
      return this.login(email, password);
    } catch (err) {
      this.status.set('error');
      this.errorMessage.set(this.extractErrorMessage(err));
      return false;
    }
  }

  /** Re-validates the cached token against the server. Used by the route guard. */
  async verifySession(): Promise<boolean> {
    if (!this.token()) return false;
    try {
      const user = await this.auth.me();
      this.user.set(user);
      this.status.set('authenticated');
      this.getStorage()?.setItem(USER_STORAGE_KEY, JSON.stringify(user));
      return true;
    } catch {
      this.logout();
      return false;
    }
  }

  logout(): void {
    this.token.set(null);
    this.user.set(null);
    this.status.set('idle');
    const storage = this.getStorage();
    storage?.removeItem(TOKEN_STORAGE_KEY);
    storage?.removeItem(USER_STORAGE_KEY);
  }

  /** Read by the HTTP interceptor to attach the Authorization header. */
  getToken(): string | null {
    return this.token();
  }

  private applySession(token: string, user: PortalUser): void {
    this.token.set(token);
    this.user.set(user);
    this.status.set('authenticated');
    const storage = this.getStorage();
    storage?.setItem(TOKEN_STORAGE_KEY, token);
    storage?.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }

  private extractErrorMessage(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (typeof err.error === 'string' && err.error.trim()) return err.error.trim();
      if (err.status === 0) return 'Cannot reach the server. Is the backend running?';
      return err.message || 'Request failed.';
    }
    return 'Request failed.';
  }

  private readStoredUser(): PortalUser | null {
    const raw = this.getStorage()?.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PortalUser;
    } catch {
      return null;
    }
  }

  private getStorage(): Storage | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  }
}
