import { MapPin, Search, UserCheck, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { sanitizeClientUrl } from '../lib/api';
import { ArtistGridSkeleton } from './AtelierSkeletons';
import type { AvailabilityStatus, Discipline, Profile } from '../types/artelia';

interface ExploreArtistsViewProps {
  profiles: Profile[];
  disciplines: Discipline[];
  followingIds: string[];
  currentUserId: string | null;
  onSelectArtist: (profileId: string) => void;
  onToggleFollow: (profileId: string) => void;
  onStartMessage: (profileId: string) => void;
  isLoading?: boolean;
}

const STATUS_LABELS: Record<AvailabilityStatus, string> = {
  open_to_commissions: 'Open to commissions',
  available_for_hire: 'Available for hire',
  curating_and_hiring: 'Curating & hiring',
  studio_focus: 'In studio focus',
};

export function ExploreArtistsView({
  profiles,
  disciplines,
  followingIds,
  currentUserId,
  onSelectArtist,
  onToggleFollow,
  onStartMessage,
  isLoading = false,
}: ExploreArtistsViewProps) {
  const [query, setQuery] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | AvailabilityStatus>('all');
  const [emergingOnly, setEmergingOnly] = useState(false);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (availabilityFilter !== 'all' && p.availabilityStatus !== availabilityFilter) {
        return false;
      }
      if (emergingOnly && !p.isEmerging) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.bio.toLowerCase().includes(q) ||
        p.skills.some((s) => s.toLowerCase().includes(q)) ||
        (p.materials || []).some((m) => m.toLowerCase().includes(q)) ||
        (p.tools || []).some((t) => t.toLowerCase().includes(q)) ||
        p.disciplines.some((d) => d.toLowerCase().includes(q)) ||
        (p.disciplineItems || []).some((d) => d.name.toLowerCase().includes(q))
      );
    });
  }, [profiles, query, availabilityFilter, emergingOnly]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="border-b border-[#E8DDD3] pb-8 dark:border-[#39312C]">
        <h1 className="font-editorial text-4xl text-[#211816] sm:text-5xl dark:text-[#F7EFE6]">
          Creators & Studios
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
          Connect with artists, designers, models, photographers, filmmakers, musicians, and craftspeople across every field.
        </p>
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756A64] dark:text-[#B9ACA3]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, city, skill, or discipline..."
            className="h-11 w-full rounded-xl border border-[#E8DDD3] bg-white pl-10 pr-4 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by availability"
            value={availabilityFilter}
            onChange={(e) =>
              setAvailabilityFilter(e.target.value as 'all' | AvailabilityStatus)
            }
            className="h-10 rounded-xl border border-[#E8DDD3] bg-white px-3 text-xs font-medium outline-none dark:border-[#39312C] dark:bg-[#24201D]"
          >
            <option value="all">All Availability</option>
            <option value="open_to_commissions">Open to Commissions</option>
            <option value="available_for_hire">Available for Hire</option>
            <option value="curating_and_hiring">Curating & Hiring</option>
            <option value="studio_focus">In Studio Focus</option>
          </select>

          <button
            type="button"
            onClick={() => setEmergingOnly((v) => !v)}
            className={`h-10 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
              emergingOnly
                ? 'border-[#211816] bg-[#D7F36A] text-[#211816]'
                : 'border-[#E8DDD3] bg-white text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]'
            }`}
          >
            Emerging Talent
          </button>
        </div>
      </div>

      {/* Cards Grid */}
      {isLoading ? (
        <div className="mt-8">
          <ArtistGridSkeleton count={6} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-[#E8DDD3] bg-white p-12 text-center dark:border-[#39312C] dark:bg-[#24201D]">
          <h2 className="font-editorial text-3xl text-[#211816] dark:text-[#F7EFE6]">
            No creators found
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#756A64] dark:text-[#B9ACA3]">
            No profiles match your current search or availability filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setAvailabilityFilter('all');
              setEmergingOnly(false);
            }}
            className="mt-5 rounded-lg border border-[#211816] px-4 py-2 text-xs font-medium dark:border-[#F7EFE6]"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((person) => {
            const isFollowing = followingIds.includes(person.id);
            const isSelf = currentUserId === person.id;
            const disciplineNames =
              person.disciplineItems && person.disciplineItems.length > 0
                ? person.disciplineItems.map((d) => d.name).join(' · ')
                : person.disciplines
                    .map((slug) => disciplines.find((d) => d.slug === slug)?.name || slug)
                    .join(' · ');
            const safeAvatarUrl = sanitizeClientUrl(person.avatarUrl);
            const showAvatar = Boolean(safeAvatarUrl) && !brokenAvatars[person.id];

            return (
              <div
                key={person.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#E8DDD3] bg-white dark:border-[#39312C] dark:bg-[#24201D]"
              >
                <div className="p-6 pb-5">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectArtist(person.id)}
                      className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E8DDD3] bg-[#211816] text-base font-semibold text-[#F7EFE6] dark:border-[#39312C] dark:bg-[#F7EFE6] dark:text-[#171412]"
                    >
                      {showAvatar ? (
                        <img
                          src={safeAvatarUrl}
                          alt={person.displayName}
                          onError={() =>
                            setBrokenAvatars((prev) => ({ ...prev, [person.id]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        person.displayName.slice(0, 2).toUpperCase() || 'AR'
                      )}
                    </button>

                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => onToggleFollow(person.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          isFollowing
                            ? 'border-[#211816] bg-[#211816] text-[#F7EFE6] dark:border-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                            : 'border-[#E8DDD3] bg-white text-[#211816] hover:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectArtist(person.id)}
                    className="mt-4 block text-left text-xl font-semibold text-[#211816] hover:text-[#F04432] dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                  >
                    {person.displayName}
                  </button>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                    {person.location.trim() && (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          <span>{person.location}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{STATUS_LABELS[person.availabilityStatus]}</span>
                  </div>

                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                    {person.bio.trim() || 'No bio added yet.'}
                  </p>

                  {disciplineNames && (
                    <div className="mt-3 text-xs font-medium text-[#211816] dark:text-[#F7EFE6]">
                      {disciplineNames}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[#E8DDD3] px-6 py-3.5 text-xs dark:border-[#39312C]">
                  <span className="tabular-nums text-[#756A64] dark:text-[#B9ACA3]">
                    {person.followerCount.toLocaleString()}{' '}
                    {person.followerCount === 1 ? 'follower' : 'followers'}
                  </span>
                  <div className="flex items-center gap-3">
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => onStartMessage(person.id)}
                        className="font-medium text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]"
                      >
                        Message
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectArtist(person.id)}
                      className="font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                    >
                      View profile
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
