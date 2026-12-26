import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { atelierApi } from '../lib/api';
import type { SessionUser } from '../types/artelia';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (session: SessionUser, isNewRegistration?: boolean) => void;
}

export function AuthModal({
  isOpen,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setError('');
      setPassword('');
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleModeChange = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError('');
    setPassword('');
  };

  const handleGoogleSignIn = async () => {
    setError('');
    if (!supabase) {
      setError(
        'Google sign-in is unavailable because Supabase is not configured.',
      );
      return;
    }
    setGoogleBusy(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthError) {
        setError(
          oauthError.message || 'Could not start Google sign-in. Please try again.',
        );
        setGoogleBusy(false);
        return;
      }
      // On success the browser is redirected away; the App bootstrap
      // completes the flow on /auth/callback via /api/auth/oauth/session.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      setGoogleBusy(false);
    }
  };

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session = await atelierApi.login(email, password);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session = await atelierApi.register({
        email,
        password,
        username,
        displayName,
        location,
      });
      onAuthenticated(session, true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to ARTÉLIA"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E8DDD3] bg-[#F7EFE6] p-6 text-[#211816] shadow-2xl sm:p-8 dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-editorial text-3xl">Sign in to ARTÉLIA</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
              One account lets you share creative work, join discussions, post collaborations, and connect with creatives worldwide.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-[#E8DDD3] bg-white p-1 dark:border-[#39312C] dark:bg-[#24201D]">
          <button
            type="button"
            onClick={() => handleModeChange('login')}
            className={`rounded-lg py-2 text-xs font-medium ${
              mode === 'login'
                ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                : 'text-[#756A64] dark:text-[#B9ACA3]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('register')}
            className={`rounded-lg py-2 text-xs font-medium ${
              mode === 'register'
                ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                : 'text-[#756A64] dark:text-[#B9ACA3]'
            }`}
          >
            Create account
          </button>
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={busy || googleBusy}
          aria-label="Continue with Google"
          className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl border border-[#E8DDD3] bg-white px-4 py-3 text-xs font-semibold text-[#211816] shadow-sm hover:bg-[#F7EFE6] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6] dark:hover:bg-[#342E28] transition-colors"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 mr-1"
            aria-hidden="true"
          >
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.30-4.53 6.16-4.53z" />
          </svg>
          {googleBusy ? 'Signing in with Google...' : 'Continue with Google'}
        </button>

        <p className="mt-2 text-[11px] text-center text-[#756A64] dark:text-[#B9ACA3]">
          Or continue with email below.
        </p>

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Password</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#F04432] py-3 text-xs font-semibold text-white dark:bg-[#FF624C] dark:text-[#171412]"
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Full name *</label>
                <input
                  required
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Username *</label>
                <input
                  required
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="handle"
                  className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Email *</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">City</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Paris, France"
                  className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold">Password (6+ characters) *</label>
              <input
                required
                minLength={6}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
              />
            </div>
            <p className="text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
              All creative fields welcome — add your disciplines, skills, materials, tools, and achievements after signing up.
            </p>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#F04432] py-3 text-xs font-semibold text-white dark:bg-[#FF624C] dark:text-[#171412]"
            >
              {busy ? 'Creating account...' : 'Create account & set up profile'}
            </button>
          </form>
        )}

        {error && (
          <p className="mt-3 text-xs font-medium text-[#F04432] dark:text-[#FF624C]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
