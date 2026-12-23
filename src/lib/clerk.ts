import { useAuth, useUser } from '@clerk/react';

/**
 * Clerk is enabled only when a publishable key is configured (local visual dev
 * can run without it). The conditional below is stable at runtime, so the
 * rules of hooks are preserved.
 */
export const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

interface AuthStub {
  isLoaded: boolean;
  isSignedIn: boolean;
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

/** Auth hook that degrades to a signed-out stub when Clerk is not configured. */
export function useAuthSafe() {
  if (!CLERK_ENABLED) {
    return {
      isLoaded: true,
      isSignedIn: false,
      getToken: async () => null,
      signOut: async () => undefined,
    };
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const auth = useAuth();
  return {
    isLoaded: auth.isLoaded,
    isSignedIn: auth.isSignedIn ?? false,
    getToken: auth.getToken,
    signOut: auth.signOut,
  };
}

/** User hook that returns a null user when Clerk is not configured. */
export function useUserSafe() {
  if (!CLERK_ENABLED) {
    return { user: null };
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useUser();
}
