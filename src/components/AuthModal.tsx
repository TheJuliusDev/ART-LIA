import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { atelierApi } from '../lib/api';
import type { Profile, SessionUser } from '../types/artelia';

const DEMO_PROFILE_IDS = new Set([
  'prof-soraia',
  'prof-kenji',
  'prof-amara',
  'prof-elena',
  'prof-mateo',
]);

interface AuthModalProps {
  isOpen: boolean;
  profiles: Profile[];
  currentUser: Profile | null;
  onClose: () => void;
  onAuthenticated: (session: SessionUser, isNewRegistration?: boolean) => void;
  onSignOut: () => void;
}

export function AuthModal({
  isOpen,
  profiles,
  currentUser,
  onClose,
  onAuthenticated,
  onSignOut,
}: AuthModalProps) {
  const [mode, setMode] = useState<'atelier' | 'login' | 'register'>('atelier');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const demoProfiles = useMemo(
    () => profiles.filter((p) => DEMO_PROFILE_IDS.has(p.id)),
    [profiles],
  );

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

  const handleModeChange = (nextMode: 'atelier' | 'login' | 'register') => {
    setMode(nextMode);
    setError('');
    setPassword('');
  };

  if (!isOpen) return null;

  const handleSwitchDemo = async (profileId: string) => {
    setError('');
    setBusy(true);
    try {
      const session = await atelierApi.switchDemo(profileId);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch profile.');
    } finally {
      setBusy(false);
    }
  };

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
        <div className="mt-5 flex gap-1 rounded-xl border border-[#E8DDD3] bg-white p-1 dark:border-[#39312C] dark:bg-[#24201D]">
          <button
            type="button"
            onClick={() => handleModeChange('atelier')}
            className={`flex-1 rounded-lg py-2 text-xs font-medium ${
              mode === 'atelier'
                ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                : 'text-[#756A64] dark:text-[#B9ACA3]'
            }`}
          >
            Demo accounts
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('login')}
            className={`flex-1 rounded-lg py-2 text-xs font-medium ${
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
            className={`flex-1 rounded-lg py-2 text-xs font-medium ${
              mode === 'register'
                ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                : 'text-[#756A64] dark:text-[#B9ACA3]'
            }`}
          >
            Create account
          </button>
        </div>

        {mode === 'atelier' && (
          <div className="mt-5 space-y-2.5">
            {demoProfiles.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={busy}
                onClick={() => handleSwitchDemo(p.id)}
                className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  currentUser?.id === p.id
                    ? 'border-[#F04432] bg-white dark:border-[#FF624C] dark:bg-[#24201D]'
                    : 'border-[#E8DDD3] bg-white hover:border-[#211816]/40 dark:border-[#39312C] dark:bg-[#24201D]'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold">{p.displayName}</div>
                  <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                    @{p.username}
                    {p.location ? ` · ${p.location}` : ''}
                  </div>
                </div>
                <span className="text-xs font-medium text-[#F04432] dark:text-[#FF624C]">
                  {currentUser?.id === p.id ? 'Active' : 'Use account'}
                </span>
              </button>
            ))}

            {currentUser && (
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="mt-2 w-full rounded-xl border border-[#E8DDD3] py-2.5 text-xs font-medium text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
              >
                Sign out of {currentUser.displayName}
              </button>
            )}
          </div>
        )}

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
