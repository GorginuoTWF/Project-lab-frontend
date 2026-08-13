import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from './session.store';

/**
 * Blocks the workspace routes for anyone without a valid session. Actually
 * re-checks the cached token against the server (GET /api/me) rather than
 * trusting a local flag indefinitely — this is what makes a manually
 * corrupted/expired token in localStorage get caught on the very next
 * navigation, not just on the next unrelated API call.
 */
export const authGuard: CanActivateFn = async () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  if (!session.isAuthenticated()) return router.createUrlTree(['auth']);
  const stillValid = await session.verifySession();
  return stillValid ? true : router.createUrlTree(['auth']);
};

/** Keeps an already-logged-in visitor from seeing the auth screen again. */
export const guestGuard: CanActivateFn = () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  return session.isAuthenticated() ? router.createUrlTree(['lane-builder']) : true;
};
