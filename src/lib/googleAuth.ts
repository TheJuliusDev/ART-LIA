import type { SupabaseClient, Session } from '@supabase/supabase-js';
import type { Profile } from '../types/artelia';

// Google OAuth helpers built on the existing Supabase browser client.
// The provider client secret never appears here: Supabase owns the OAuth
// exchange and redirects back to the app; the app then swaps the verified
// Supabase access token for its own server-issued session cookie.

export const OAUTH_CALLBACK_PATH = '/auth/callback';

export function isOAuthCallbackRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === OAUTH_CALLBACK_PATH;
}

// Detects `?error=` / `#error=` (and error_description) that Supabase appends
// when the user cancels the Google consent screen or the flow fails.
export function extractOAuthError(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, ''),
  );
  const err =
    params.get('error_description') ||
    params.get('error') ||
    hashParams.get('error_description') ||
    hashParams.get('error');
  return err && err.trim() ? err.trim() : null;
}

export function clearOAuthCallbackUrl(): void {
  if (typeof window !== 'undefined') {
    window.history.replaceState({}, '', '/');
  }
}

// The browser Supabase client processes the OAuth redirect (implicit tokens
// in the hash or a PKCE code exchange) asynchronously on load; poll briefly
// until the session is available.
export async function waitForSupabaseSession(
  client: SupabaseClient,
  timeoutMs = 20000,
): Promise<Session | null> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const { data } = await client.auth.getSession();
    if (data.session) return data.session;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  const { data } = await client.auth.getSession();
  return data.session ?? null;
}

// Starts the Google OAuth flow on the existing Supabase client. On success
// the browser is redirected to Google and then back to /auth/callback.
// Throws with a readable message when the flow cannot start.
export async function initiateGoogleSignIn(
  supabase: SupabaseClient | null,
): Promise<void> {
  if (!supabase) {
    throw new Error(
      'Google sign-in is unavailable because Supabase is not configured.',
    );
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}${OAUTH_CALLBACK_PATH}` },
  });
  if (error) {
    throw new Error(error.message || 'Could not start Google sign-in.');
  }
}

export type OAuthCallbackOutcome =
  | { status: 'authenticated'; profile: Profile; token: string; isNewRegistration: boolean }
  | { status: 'cancelled'; message: string }
  | { status: 'not-configured'; message: string }
  | { status: 'timeout'; message: string }
  | { status: 'error'; message: string };

// Runs on the /auth/callback route: waits for the Supabase session, exchanges
// it for the server-issued ARTÉLIA session, and normalizes the URL. UI
// feedback (toasts, onboarding) is left to the caller via the returned
// outcome so the existing App flow stays in control.
export async function completeOAuthCallback(
  supabase: SupabaseClient | null,
  establishSession: (accessToken: string) => Promise<{
    profile: Profile;
    token: string;
    isNewRegistration: boolean;
  }>,
): Promise<OAuthCallbackOutcome> {
  const oauthError = extractOAuthError();
  if (oauthError) {
    clearOAuthCallbackUrl();
    if (oauthError === 'access_denied') {
      return {
        status: 'cancelled',
        message: 'Google sign-in was cancelled.',
      };
    }
    return {
      status: 'error',
      message: `Google sign-in failed: ${oauthError}`,
    };
  }

  if (!supabase) {
    clearOAuthCallbackUrl();
    return {
      status: 'not-configured',
      message: 'Google sign-in is not configured on this deployment.',
    };
  }

  // A direct visit of /auth/callback without any OAuth fragments cannot
  // produce a session; fail fast instead of waiting out the timeout.
  const hasOAuthParams = /[?&#](code|access_token|refresh_token|provider_token)=/.test(
    window.location.href,
  );
  if (!hasOAuthParams) {
    clearOAuthCallbackUrl();
    return {
      status: 'timeout',
      message: 'Google sign-in could not be completed. Please try again.',
    };
  }

  let session: Session | null = null;
  try {
    session = await waitForSupabaseSession(supabase);
  } catch {
    session = null;
  }
  if (!session?.access_token) {
    clearOAuthCallbackUrl();
    return {
      status: 'timeout',
      message: 'Google sign-in timed out. Please try again.',
    };
  }

  try {
    const result = await establishSession(session.access_token);
    clearOAuthCallbackUrl();
    return {
      status: 'authenticated',
      profile: result.profile,
      token: result.token,
      isNewRegistration: result.isNewRegistration,
    };
  } catch (err) {
    clearOAuthCallbackUrl();
    return {
      status: 'error',
      message:
        err instanceof Error
          ? err.message
          : 'Google sign-in failed. Please try again.',
    };
  }
}
