import { useEffect, useState } from 'react';
import {
  Briefcase,
  Compass,
  MessageSquare,
  Moon,
  Plus,
  Sparkles,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { Profile } from '../types/artelia';

export type AppView =
  | 'home'
  | 'discover'
  | 'explore'
  | 'opportunities'
  | 'community'
  | 'messages'
  | 'profile';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  currentUser: Profile | null;
  unreadMessageCount: number;
  onOpenAuth: () => void;
  onOpenPublish: () => void;
  onOpenMyProfile: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'discover', label: 'Discover' },
  { id: 'explore', label: 'Creators' },
  { id: 'opportunities', label: 'Opportunities' },
  { id: 'community', label: 'Community' },
  { id: 'messages', label: 'Messages' },
];

const MOBILE_NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  icon: typeof Compass;
}> = [
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'explore', label: 'Creators', icon: Users },
  { id: 'community', label: 'Community', icon: Sparkles },
  { id: 'opportunities', label: 'Opportunities', icon: Briefcase },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
];

export function Navbar({
  activeView,
  onNavigate,
  isDark,
  onToggleTheme,
  currentUser,
  unreadMessageCount,
  onOpenAuth,
  onOpenPublish,
  onOpenMyProfile,
}: NavbarProps) {
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [currentUser?.avatarUrl]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E8DDD3] bg-[#F7EFE6] dark:border-[#39312C] dark:bg-[#171412]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6 lg:gap-8 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`relative shrink-0 rounded-lg px-1.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F04432] ${
              activeView === 'home' ? 'bg-[#F04432]/[0.06] dark:bg-[#FF624C]/[0.1]' : ''
            }`}
            aria-label="ARTÉLIA Home"
            aria-current={activeView === 'home' ? 'page' : undefined}
          >
            <BrandMark />
          </button>

          <nav
            className="hidden items-center gap-2 md:flex lg:gap-3"
            aria-label="Primary Navigation"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04432] ${
                    isActive
                      ? 'bg-[#F04432]/[0.09] text-[#F04432] dark:bg-[#FF624C]/[0.14] dark:text-[#FF624C]'
                      : 'text-[#756A64] hover:bg-[#211816]/[0.04] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:bg-[#F7EFE6]/[0.06] dark:hover:text-[#F7EFE6]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'messages' && unreadMessageCount > 0 && (
                    <span className="ml-1.5 inline-block text-xs font-semibold tabular-nums text-[#F04432] dark:text-[#FF624C]">
                      ({unreadMessageCount})
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#F04432] dark:bg-[#FF624C]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenPublish}
              aria-label="Share work"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8DDD3] bg-white text-[#F04432] transition-colors hover:border-[#F04432] md:hidden dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#FF624C]"
            >
              <Plus className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8DDD3] bg-white text-[#211816] transition-colors hover:border-[#211816]/30 sm:h-10 sm:w-10 dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6] dark:hover:border-[#F7EFE6]/30"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {currentUser ? (
              <button
                type="button"
                onClick={onOpenMyProfile}
                aria-current={activeView === 'profile' ? 'page' : undefined}
                className={`inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 text-sm font-medium tracking-[-0.01em] transition-colors sm:h-10 sm:gap-2.5 sm:px-3.5 ${
                  activeView === 'profile'
                    ? 'border-[#F04432]/50 bg-[#F04432]/[0.09] text-[#F04432] dark:border-[#FF624C]/50 dark:bg-[#FF624C]/[0.14] dark:text-[#FF624C]'
                    : 'border-[#E8DDD3] bg-white text-[#211816] hover:border-[#F04432]/60 dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6] dark:hover:border-[#FF624C]/60'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold ${
                    activeView === 'profile'
                      ? 'bg-[#F04432] text-white dark:bg-[#FF624C] dark:text-[#171412]'
                      : 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                  }`}
                >
                  {currentUser.avatarUrl && !avatarError ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.displayName}
                      onError={() => setAvatarError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    currentUser.displayName.slice(0, 2).toUpperCase()
                  )}
                </span>
                <span className="hidden max-w-[110px] truncate sm:inline">
                  {currentUser.displayName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#F04432] bg-[#F04432] px-3.5 text-sm font-medium tracking-[-0.01em] text-white transition-colors hover:bg-[#d83827] sm:h-10 sm:px-4 dark:border-[#FF624C] dark:bg-[#FF624C] dark:text-[#171412] dark:hover:bg-[#ff7461]"
              >
                <User className="h-4 w-4" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E8DDD3] bg-[#F7EFE6] md:hidden dark:border-[#39312C] dark:bg-[#171412]"
      >
        <div className="grid h-13 grid-cols-5 items-stretch px-1">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium tracking-[-0.01em] transition-colors ${
                  isActive
                    ? 'bg-[#F04432]/[0.08] text-[#F04432] dark:bg-[#FF624C]/[0.12] dark:text-[#FF624C]'
                    : 'text-[#756A64] dark:text-[#B9ACA3]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-2 right-2 h-[2px] rounded-full bg-[#F04432] dark:bg-[#FF624C]"
                  />
                )}
                <span className="relative">
                  <Icon className="h-4 w-4" />
                  {item.id === 'messages' && unreadMessageCount > 0 && (
                    <span
                      aria-label={`${unreadMessageCount} unread requests`}
                      className="absolute -right-2 -top-1 text-[9px] font-bold tabular-nums text-[#F04432] dark:text-[#FF624C]"
                    >
                      {unreadMessageCount}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
