import { Clock, Heart, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { getArtworkReadTime } from '../lib/readTime';
import { ArtworkGridSkeleton } from './AtelierSkeletons';
import { ArtworkVisual } from './ArtworkVisual';
import { FeedLayoutSwitcher } from './FeedLayoutSwitcher';
import type {
  Artwork,
  Discipline,
  DisciplineSlug,
  DiscoverLayout,
  Profile,
} from '../types/artelia';

interface DiscoverViewProps {
  artworks: Artwork[];
  profiles: Profile[];
  disciplines: Discipline[];
  likedArtworkIds: string[];
  selectedDiscipline: DisciplineSlug;
  layout: DiscoverLayout;
  onChangeLayout: (next: DiscoverLayout) => void;
  onChangeDiscipline: (slug: DisciplineSlug) => void;
  onSelectArtwork: (artwork: Artwork) => void;
  onSelectArtist: (profileId: string) => void;
  onToggleLike: (artworkId: string) => void;
  onOpenPublish: () => void;
  isLoading?: boolean;
}

type GalleryTab = 'all' | 'featured' | 'curated' | 'recent' | 'emerging';
type SortMode = 'newest' | 'appreciated' | 'title';

const DISCOVER_LAYOUT_OPTIONS: Array<{
  value: DiscoverLayout;
  label: string;
  icon: 'masonry' | 'grid' | 'list';
}> = [
  { value: 'masonry', label: 'Masonry', icon: 'masonry' },
  { value: 'grid', label: 'Grid', icon: 'grid' },
  { value: 'list', label: 'List', icon: 'list' },
];

export function DiscoverView({
  artworks,
  profiles,
  disciplines,
  likedArtworkIds,
  selectedDiscipline,
  layout,
  onChangeLayout,
  onChangeDiscipline,
  onSelectArtwork,
  onSelectArtist,
  onToggleLike,
  onOpenPublish,
  isLoading = false,
}: DiscoverViewProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<GalleryTab>('all');
  const [sort, setSort] = useState<SortMode>('newest');
  const [visibleCount, setVisibleCount] = useState(9);
  const prefersReducedMotion = useReducedMotion();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return artworks
      .filter((art) => {
        if (art.visibility !== 'public') return false;
        if (selectedDiscipline !== 'all') {
          const matchesPrimary = art.disciplineSlug === selectedDiscipline;
          const matchesCatSlugs = (art.categories || []).includes(selectedDiscipline);
          const matchesCatItems = (art.categoryItems || []).some(
            (c) => c.slug === selectedDiscipline,
          );
          if (!matchesPrimary && !matchesCatSlugs && !matchesCatItems) {
            return false;
          }
        }
        const artist = profiles.find((p) => p.id === art.artistId);
        if (tab === 'featured' && !art.isFeatured) return false;
        if (tab === 'curated' && !art.isCurated) return false;
        if (tab === 'emerging' && !artist?.isEmerging) return false;

        if (!q) return true;
        return (
          art.title.toLowerCase().includes(q) ||
          art.description.toLowerCase().includes(q) ||
          art.disciplineSlug.toLowerCase().includes(q) ||
          (art.disciplineName?.toLowerCase().includes(q) ?? false) ||
          (art.categories || []).some((c) => c.toLowerCase().includes(q)) ||
          (art.categoryItems || []).some(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              c.slug.toLowerCase().includes(q),
          ) ||
          art.tags.some((t) => t.toLowerCase().includes(q)) ||
          (art.materialsUsed || []).some((m) => m.toLowerCase().includes(q)) ||
          (art.toolsUsed || []).some((t) => t.toLowerCase().includes(q)) ||
          (artist?.displayName.toLowerCase().includes(q) ?? false) ||
          (artist?.username.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (sort === 'appreciated') return b.likeCount - a.likeCount;
        if (sort === 'title') return a.title.localeCompare(b.title);
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [artworks, profiles, selectedDiscipline, tab, query, sort]);

  const paginated = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > visibleCount;

  const handleSwitchLayout = (next: DiscoverLayout) => {
    const currentScrollY = window.scrollY;
    onChangeLayout(next);
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: currentScrollY });
    });
  };

  const getCategoryLabel = (art: Artwork): string => {
    if (art.categoryItems && art.categoryItems.length > 0) {
      return art.categoryItems.map((c) => c.name).join(' · ');
    }
    return art.disciplineName || art.disciplineSlug.replace(/-/g, ' ');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 border-b border-[#E8DDD3] pb-8 md:flex-row md:items-end dark:border-[#39312C]">
        <div>
          <h1 className="font-editorial text-4xl text-[#211816] sm:text-5xl dark:text-[#F7EFE6]">
            Discover Work
          </h1>
          <p className="mt-2 text-sm text-[#756A64] dark:text-[#B9ACA3]">
            Browse photography, fashion, illustration, film, architecture, sound, and tactile craft.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPublish}
          className="inline-flex h-11 items-center gap-2 self-start rounded-xl bg-[#F04432] px-5 text-sm font-medium text-white transition-colors hover:bg-[#d93928] dark:bg-[#FF624C] dark:text-[#171412]"
        >
          <Plus className="h-4 w-4" />
          <span>Share work</span>
        </button>
      </div>

      {/* Search + Segmented View Controls + Layout Switcher */}
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756A64] dark:text-[#B9ACA3]" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(9);
            }}
            placeholder="Search creators, works, tags, or categories..."
            className="h-11 w-full rounded-xl border border-[#E8DDD3] bg-white pl-10 pr-4 text-sm text-[#211816] outline-none transition-colors focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6] dark:focus:border-[#FF624C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E8DDD3] bg-white p-1 dark:border-[#39312C] dark:bg-[#24201D]">
            {(
              [
                ['all', 'All'],
                ['featured', 'Featured'],
                ['curated', 'Curated'],
                ['recent', 'Recent'],
                ['emerging', 'Emerging'],
              ] as Array<[GalleryTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === key
                    ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                    : 'text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#756A64] dark:text-[#B9ACA3]" />
            <select
              aria-label="Sort works"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortMode)}
              className="bg-transparent text-xs font-medium text-[#211816] outline-none dark:text-[#F7EFE6]"
            >
              <option value="newest">Newest First</option>
              <option value="appreciated">Most Appreciated</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>

          <FeedLayoutSwitcher
            value={layout}
            options={DISCOVER_LAYOUT_OPTIONS}
            onChange={handleSwitchLayout}
            ariaLabel="Discover feed layout"
          />
        </div>
      </div>

      {/* Discipline Filter Rail */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => onChangeDiscipline('all')}
          className={`relative rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            selectedDiscipline === 'all'
              ? 'border-[#F04432] text-white dark:border-[#FF624C] dark:text-[#171412]'
              : 'border-[#E8DDD3] bg-white text-[#756A64] hover:text-[#211816] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
          }`}
        >
          {selectedDiscipline === 'all' && (
            <motion.span
              layoutId="discover-active-discipline"
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 420, damping: 34 }
              }
              className="absolute inset-0 rounded-[7px] bg-[#F04432] dark:bg-[#FF624C]"
            />
          )}
          <span className="relative z-10">All Disciplines</span>
        </button>
        {disciplines.map((d) => {
          const isActive = selectedDiscipline === d.slug;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onChangeDiscipline(d.slug)}
              className={`relative rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-[#F04432] text-white dark:border-[#FF624C] dark:text-[#171412]'
                  : 'border-[#E8DDD3] bg-white text-[#756A64] hover:text-[#211816] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="discover-active-discipline"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 420, damping: 34 }
                  }
                  className="absolute inset-0 rounded-[7px] bg-[#F04432] dark:bg-[#FF624C]"
                />
              )}
              <span className="relative z-10">{d.name}</span>
            </button>
          );
        })}
      </div>

      {/* Results, Skeleton, or Empty State */}
      {isLoading ? (
        <div className="mt-8">
          <ArtworkGridSkeleton count={9} surfaceTone="white" layout={layout} />
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {paginated.length === 0 ? (
            <motion.div
              key={`empty-${selectedDiscipline}-${layout}`}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: prefersReducedMotion ? 0.12 : 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="mt-12 rounded-2xl border border-[#E8DDD3] bg-white p-12 text-center dark:border-[#39312C] dark:bg-[#24201D]"
            >
              <h2 className="font-editorial text-3xl text-[#211816] dark:text-[#F7EFE6]">
                No works found
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#756A64] dark:text-[#B9ACA3]">
                Try clearing your filters or searching for another category, tag, or creator.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setTab('all');
                  onChangeDiscipline('all');
                }}
                className="mt-5 rounded-lg border border-[#211816] px-4 py-2 text-xs font-medium dark:border-[#F7EFE6]"
              >
                Clear filters
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={`${selectedDiscipline}-${layout}`}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: prefersReducedMotion ? 0.1 : 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {layout === 'list' ? (
                <div className="mt-8 space-y-4">
                  {paginated.map((artwork, index) => {
                    const artist = profiles.find((p) => p.id === artwork.artistId);
                    const liked = likedArtworkIds.includes(artwork.id);
                    const readTime = getArtworkReadTime(artwork);

                    return (
                      <motion.article
                        key={artwork.id}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 12 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.1 }
                            : {
                                duration: 0.28,
                                delay: Math.min(index * 0.03, 0.22),
                                ease: [0.16, 1, 0.3, 1],
                              }
                        }
                        className="group flex flex-col overflow-hidden rounded-xl border border-[#E8DDD3] bg-white transition-colors hover:border-[#211816]/30 sm:flex-row dark:border-[#39312C] dark:bg-[#24201D] dark:hover:border-[#F7EFE6]/30"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectArtwork(artwork)}
                          className="block w-full shrink-0 text-left sm:w-56 md:w-64"
                        >
                          <ArtworkVisual artwork={artwork} forcedAspectClass="aspect-[4/3]" />
                        </button>

                        <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                              <span className="capitalize">
                                {getCategoryLabel(artwork)} · {artwork.yearCreated}
                              </span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="h-3 w-3 text-[#F04432] dark:text-[#FF624C]" />
                                {readTime.label}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => onSelectArtwork(artwork)}
                              className="mt-1.5 block text-left font-editorial text-2xl leading-snug text-[#211816] hover:text-[#F04432] dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                            >
                              {artwork.title}
                            </button>

                            {artwork.description && (
                              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                                {artwork.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8DDD3] pt-3 text-xs dark:border-[#39312C]">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => artist && onSelectArtist(artist.id)}
                                className="font-medium text-[#211816] hover:text-[#F04432] hover:underline dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                              >
                                {artist?.displayName}
                              </button>
                              {artwork.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded border border-[#E8DDD3] bg-[#F7EFE6] px-2 py-0.5 text-[11px] text-[#756A64] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#B9ACA3]"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => onToggleLike(artwork.id)}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs tabular-nums ${
                                liked
                                  ? 'text-[#F04432] dark:text-[#FF624C]'
                                  : 'text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
                              }`}
                            >
                              <Heart className="h-3.5 w-3.5" fill={liked ? 'currentColor' : 'none'} />
                              <span>{artwork.likeCount}</span>
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              ) : (
                <div
                  className={
                    layout === 'grid'
                      ? 'mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3'
                      : 'mt-8 columns-1 gap-6 space-y-6 sm:columns-2 lg:columns-3'
                  }
                >
                  {paginated.map((artwork, index) => {
                    const artist = profiles.find((p) => p.id === artwork.artistId);
                    const liked = likedArtworkIds.includes(artwork.id);
                    return (
                      <motion.article
                        key={artwork.id}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 18, scale: 0.985 }
                        }
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.12 }
                            : {
                                duration: 0.34,
                                delay: Math.min((index % 9) * 0.04, 0.28),
                                ease: [0.16, 1, 0.3, 1],
                              }
                        }
                        className={`group overflow-hidden rounded-xl border border-[#E8DDD3] bg-white transition-colors hover:border-[#211816]/30 dark:border-[#39312C] dark:bg-[#24201D] dark:hover:border-[#F7EFE6]/30 ${
                          layout === 'masonry' ? 'break-inside-avoid' : 'flex flex-col justify-between'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectArtwork(artwork)}
                          className="block w-full text-left"
                        >
                          <ArtworkVisual
                            artwork={artwork}
                            forcedAspectClass={layout === 'grid' ? 'aspect-[4/3]' : undefined}
                          />
                        </button>

                        <div className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => onSelectArtwork(artwork)}
                              className="truncate text-left text-base font-medium text-[#211816] hover:text-[#F04432] dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                            >
                              {artwork.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleLike(artwork.id)}
                              className={`inline-flex shrink-0 items-center gap-1 text-xs tabular-nums ${
                                liked
                                  ? 'text-[#F04432] dark:text-[#FF624C]'
                                  : 'text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
                              }`}
                            >
                              <Heart className="h-3.5 w-3.5" fill={liked ? 'currentColor' : 'none'} />
                              <span>{artwork.likeCount}</span>
                            </button>
                          </div>

                          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                            <button
                              type="button"
                              onClick={() => artist && onSelectArtist(artist.id)}
                              className="truncate hover:underline"
                            >
                              {artist?.displayName}
                            </button>
                            <span className="max-w-[55%] truncate text-right capitalize">
                              {getCategoryLabel(artwork)} · {artwork.yearCreated}
                            </span>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              )}

              {hasMore && (
                <div className="mt-10 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 6)}
                    className="rounded-xl border border-[#E8DDD3] bg-white px-6 py-3 text-sm font-medium text-[#211816] transition-colors hover:border-[#211816] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
                  >
                    Load more works ({filtered.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
