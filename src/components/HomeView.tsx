import { ArrowRight, ArrowUpRight, Heart, Plus } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { StaticLivingCanvasFallback } from './LivingCanvas3D';
import { ArtistGridSkeleton, ArtworkGridSkeleton } from './AtelierSkeletons';
import { ArtworkVisual } from './ArtworkVisual';
import { BrandMark } from './BrandMark';
import type {
  Artwork,
  CollaborationRequest,
  CommunityPost,
  Discipline,
  DisciplineSlug,
  Opportunity,
  Profile,
} from '../types/artelia';
import type { AppView } from './Navbar';

interface HomeViewProps {
  isDark: boolean;
  artworks: Artwork[];
  profiles: Profile[];
  disciplines: Discipline[];
  opportunities: Opportunity[];
  communityPosts?: CommunityPost[];
  collaborationRequests?: CollaborationRequest[];
  likedArtworkIds: string[];
  onNavigate: (view: AppView) => void;
  onExploreDiscipline: (slug: DisciplineSlug) => void;
  onSelectArtwork: (artwork: Artwork) => void;
  onSelectArtist: (profileId: string) => void;
  onToggleLike: (artworkId: string) => void;
  onOpenPublish: () => void;
  onToggleTheme: () => void;
  isLoading?: boolean;
  showStaticCanvasFallback?: boolean;
}

const AVAILABILITY_LABEL: Record<Profile['availabilityStatus'], string> = {
  open_to_commissions: 'Open to commissions',
  available_for_hire: 'Available for hire',
  curating_and_hiring: 'Curating & hiring',
  studio_focus: 'In studio',
};

export function HomeView({
  isDark,
  artworks,
  profiles,
  disciplines,
  opportunities,
  communityPosts = [],
  collaborationRequests = [],
  likedArtworkIds,
  onNavigate,
  onExploreDiscipline,
  onSelectArtwork,
  onSelectArtist,
  onToggleLike,
  onOpenPublish,
  onToggleTheme,
  isLoading = false,
  showStaticCanvasFallback = false,
}: HomeViewProps) {
  const publicArtworks = artworks.filter((a) => a.visibility === 'public');
  const curatedGallery = publicArtworks.slice(0, 6);
  const featuredArtists = profiles.slice(0, 3);
  const emergingTalent = profiles.filter((p) => p.isEmerging);
  const featuredOpportunities = opportunities.slice(0, 3);
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="pb-16 md:pb-0">
      {/* 1. HERO SECTION */}
      <section className="mx-auto max-w-7xl px-4 pt-10 pb-16 sm:px-6 lg:px-8 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-between lg:col-span-6 lg:py-4"
          >
            <div>
              <motion.h1
                initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{
                  duration: 0.7,
                  delay: 0.12,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="font-editorial text-5xl leading-[1.02] tracking-tight text-[#211816] sm:text-6xl lg:text-[4.5rem] dark:text-[#F7EFE6]"
              >
                A world without creative limits.
              </motion.h1>

              <p className="mt-6 max-w-lg text-base leading-relaxed text-[#756A64] sm:text-lg dark:text-[#B9ACA3]">
                Discover extraordinary work. Meet the minds behind it. Find your place in a world of creativity.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('discover')}
                  className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-[#F04432] px-6 text-sm font-medium text-white transition-colors hover:bg-[#d93928] dark:bg-[#FF624C] dark:text-[#171412] dark:hover:bg-[#ff7966]"
                >
                  <span>Explore the world</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#211816]/20 bg-white px-6 text-sm font-medium text-[#211816] transition-colors hover:border-[#211816] dark:border-[#F7EFE6]/20 dark:bg-[#24201D] dark:text-[#F7EFE6] dark:hover:border-[#F7EFE6]"
                >
                  <span>Discover creators</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenPublish}
                  className="inline-flex h-12 items-center gap-1.5 px-2 text-sm font-medium text-[#756A64] underline underline-offset-4 transition-colors hover:text-[#F04432] dark:text-[#B9ACA3] dark:hover:text-[#FF624C]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Share work</span>
                </button>
              </div>
            </div>

            <div className="mt-14 grid grid-cols-3 gap-6 border-t border-[#E8DDD3] pt-6 dark:border-[#39312C]">
              <div>
                <div className="text-2xl font-semibold tabular-nums text-[#211816] dark:text-[#F7EFE6]">
                  {publicArtworks.length}
                </div>
                <div className="mt-0.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  Works
                </div>
              </div>
              <div>
                <div className="text-2xl font-semibold tabular-nums text-[#211816] dark:text-[#F7EFE6]">
                  {profiles.length}
                </div>
                <div className="mt-0.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  Creators
                </div>
              </div>
              <div>
                <div className="text-2xl font-semibold tabular-nums text-[#211816] dark:text-[#F7EFE6]">
                  {opportunities.length}
                </div>
                <div className="mt-0.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  Open calls
                </div>
              </div>
            </div>
          </motion.div>

          {/* Right: Open Stage for The Living Canvas or Static Fallback */}
          <div className="relative flex min-h-[280px] items-center justify-center lg:col-span-6 lg:min-h-[480px]">
            {showStaticCanvasFallback ? (
              <StaticLivingCanvasFallback isDark={isDark} />
            ) : (
              <div className="sr-only">
                The Living Canvas interactive generative particle artwork
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. CURATED ARTWORK GALLERY */}
      <section className="border-t border-[#E8DDD3] bg-white py-20 dark:border-[#39312C] dark:bg-[#24201D]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-editorial text-3xl text-[#211816] sm:text-4xl dark:text-[#F7EFE6]">
                Selected Works
              </h2>
              <p className="mt-1.5 text-sm text-[#756A64] dark:text-[#B9ACA3]">
                Recent pieces shared across disciplines.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
            >
              <span>Browse all work</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          {isLoading ? (
            <div className="mt-10">
              <ArtworkGridSkeleton count={6} surfaceTone="paper" />
            </div>
          ) : curatedGallery.length === 0 ? (
            <div className="mt-10 rounded-xl border border-dashed border-[#E8DDD3] bg-white p-10 text-center dark:border-[#39312C] dark:bg-[#24201D]">
              <p className="font-editorial text-2xl text-[#211816] dark:text-[#F7EFE6]">
                No works published yet
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#756A64] dark:text-[#B9ACA3]">
                Be the first to share a piece with the atelier. Create an account and publish your work.
              </p>
            </div>
          ) : (
            <div className="mt-10 columns-1 gap-7 space-y-7 sm:columns-2 lg:columns-3">
              {curatedGallery.map((artwork) => {
                const artist = profiles.find((p) => p.id === artwork.artistId);
                const liked = likedArtworkIds.includes(artwork.id);
                return (
                  <article
                    key={artwork.id}
                    className="group break-inside-avoid overflow-hidden rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] transition-colors hover:border-[#211816]/30 dark:border-[#39312C] dark:bg-[#171412] dark:hover:border-[#F7EFE6]/30"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectArtwork(artwork)}
                      className="block w-full text-left focus-visible:outline-2 focus-visible:outline-[#F04432]"
                    >
                      <ArtworkVisual artwork={artwork} />
                    </button>

                    <div className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectArtwork(artwork)}
                          className="block truncate text-left text-base font-medium text-[#211816] hover:text-[#F04432] dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                        >
                          {artwork.title}
                        </button>
                        <div className="mt-1 truncate text-xs text-[#756A64] dark:text-[#B9ACA3]">
                          <button
                            type="button"
                            onClick={() => artist && onSelectArtist(artist.id)}
                            className="hover:underline"
                          >
                            {artist?.displayName}
                          </button>
                          <span aria-hidden="true"> · </span>
                          <span className="capitalize">
                            {artwork.disciplineName || artwork.disciplineSlug.replace(/-/g, ' ')}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleLike(artwork.id)}
                        aria-label={`Like ${artwork.title}`}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs tabular-nums transition-colors ${
                          liked
                            ? 'text-[#F04432] dark:text-[#FF624C]'
                            : 'text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
                        }`}
                      >
                        <Heart
                          className="h-3.5 w-3.5"
                          fill={liked ? 'currentColor' : 'none'}
                        />
                        <span>{artwork.likeCount}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. FEATURED ARTISTS */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-editorial text-3xl text-[#211816] sm:text-4xl dark:text-[#F7EFE6]">
              Featured Creators
            </h2>
            <p className="mt-1.5 text-sm text-[#756A64] dark:text-[#B9ACA3]">
              Independent studios, designers, makers, and performers open for work.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
          >
            <span>See all creators</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="mt-10">
            <ArtistGridSkeleton count={3} compact />
          </div>
        ) : featuredArtists.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-[#E8DDD3] bg-white p-10 text-center dark:border-[#39312C] dark:bg-[#24201D]">
            <p className="font-editorial text-2xl text-[#211816] dark:text-[#F7EFE6]">
              No creators yet
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#756A64] dark:text-[#B9ACA3]">
              Creator profiles appear here as the community grows. Join and set up your profile to be discovered.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {featuredArtists.map((artist) => (
              <div
                key={artist.id}
                className="flex flex-col justify-between rounded-xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
              >
                <div>
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#211816] text-sm font-semibold text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]">
                      {artist.avatarUrl ? (
                        <img
                          src={artist.avatarUrl}
                          alt={artist.displayName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        artist.displayName.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-semibold text-[#211816] dark:text-[#F7EFE6]">
                        {artist.displayName}
                      </h3>
                      <p className="truncate text-xs text-[#756A64] dark:text-[#B9ACA3]">
                        {artist.location} · {AVAILABILITY_LABEL[artist.availabilityStatus]}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                    {artist.bio}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#E8DDD3] pt-4 text-xs dark:border-[#39312C]">
                  <span className="capitalize text-[#756A64] dark:text-[#B9ACA3]">
                    {artist.disciplineItems && artist.disciplineItems.length > 0
                      ? artist.disciplineItems.map((d) => d.name).join(' · ')
                      : artist.disciplines.map((d) => d.replace(/-/g, ' ')).join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectArtist(artist.id)}
                    className="font-medium text-[#211816] hover:text-[#F04432] dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                  >
                    View profile
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {emergingTalent.length > 0 && (
          <div className="mt-8 flex flex-col justify-between gap-3 border-t border-[#E8DDD3] pt-6 sm:flex-row sm:items-center dark:border-[#39312C]">
            <p className="text-sm text-[#756A64] dark:text-[#B9ACA3]">
              <span className="font-medium text-[#211816] dark:text-[#F7EFE6]">
                Emerging voices:
              </span>{' '}
              {emergingTalent.map((e, i) => (
                <span key={e.id}>
                  <button
                    type="button"
                    onClick={() => onSelectArtist(e.id)}
                    className="font-medium text-[#211816] underline underline-offset-4 hover:text-[#F04432] dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                  >
                    {e.displayName}
                  </button>
                  {i < emergingTalent.length - 1 ? ', ' : ''}
                </span>
              ))}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="shrink-0 self-start text-xs font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
            >
              Meet emerging creators
            </button>
          </div>
        )}
      </section>

      {/* 4. CREATIVE DISCIPLINES */}
      <section className="border-y border-[#E8DDD3] bg-white/90 py-20 dark:border-[#39312C] dark:bg-[#24201D]/90">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-editorial text-3xl text-[#211816] sm:text-4xl dark:text-[#F7EFE6]">
            Explore by Discipline
          </h2>

          <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
            {disciplines.map((disc) => (
              <button
                key={disc.id}
                type="button"
                onClick={() => onExploreDiscipline(disc.slug)}
                className="group border-t border-[#E8DDD3] pt-4 text-left transition-colors dark:border-[#39312C]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-medium text-[#211816] group-hover:text-[#F04432] dark:text-[#F7EFE6] dark:group-hover:text-[#FF624C]">
                    {disc.name}
                  </span>
                  <span className="text-xs tabular-nums text-[#756A64] dark:text-[#B9ACA3]">
                    {disc.artworkCount ?? 0}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                  {disc.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 5. OPPORTUNITIES & COLLECTIONS */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-end justify-between">
              <h2 className="font-editorial text-3xl text-[#211816] dark:text-[#F7EFE6]">
                Open Calls & Roles
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('opportunities')}
                className="text-sm font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
              >
                See all
              </button>
            </div>

            <div className="mt-6 divide-y divide-[#E8DDD3] rounded-xl border border-[#E8DDD3] bg-white dark:divide-[#39312C] dark:border-[#39312C] dark:bg-[#24201D]">
              {featuredOpportunities.length === 0 && (
                <p className="p-5 text-sm text-[#756A64] dark:text-[#B9ACA3]">
                  No open calls right now. Check back soon or post the first brief.
                </p>
              )}
              {featuredOpportunities.map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => onNavigate('opportunities')}
                  className="flex w-full flex-col justify-between gap-3 p-5 text-left transition-colors hover:bg-[#F7EFE6]/60 sm:flex-row sm:items-center dark:hover:bg-[#171412]/50"
                >
                  <div>
                    <div className="text-xs capitalize text-[#756A64] dark:text-[#B9ACA3]">
                      {opp.kind} · {opp.organization}
                    </div>
                    <div className="mt-1 text-base font-medium text-[#211816] dark:text-[#F7EFE6]">
                      {opp.title}
                    </div>
                    <div className="mt-1 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      {opp.locationLabel} · Due{' '}
                      {new Date(opp.deadline).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="shrink-0 text-left sm:text-right">
                    <div className="text-sm font-semibold tabular-nums text-[#211816] dark:text-[#F7EFE6]">
                      {opp.budgetLabel}
                    </div>
                    <div className="mt-0.5 text-xs text-[#F04432] dark:text-[#FF624C]">
                      Read brief
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-6 lg:col-span-5">
            <div className="rounded-xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-3xl text-[#211816] dark:text-[#F7EFE6]">
                  The Creative Exchange
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('community')}
                  className="text-xs font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                >
                  Open exchange
                </button>
              </div>
              <p className="mt-1.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                Peer discussions, questions, and live collaboration requests across disciplines.
              </p>
              <div className="mt-5 space-y-3">
                {communityPosts.length === 0 &&
                  !collaborationRequests.some((c) => c.status === 'open') && (
                    <p className="text-sm text-[#756A64] dark:text-[#B9ACA3]">
                      No discussions yet. Start a thread or share a collaboration brief.
                    </p>
                  )}
                {communityPosts.slice(0, 2).map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onNavigate('community')}
                    className="flex w-full items-center justify-between gap-3 border-b border-[#E8DDD3] pb-3 text-left last:border-b-0 last:pb-0 hover:text-[#F04432] dark:border-[#39312C] dark:hover:text-[#FF624C]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{post.title}</div>
                      <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                        {post.topic} · {post.commentCount}{' '}
                        {post.commentCount === 1 ? 'reply' : 'replies'}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                ))}
                {collaborationRequests
                  .filter((c) => c.status === 'open')
                  .slice(0, 1)
                  .map((collab) => (
                    <button
                      key={collab.id}
                      type="button"
                      onClick={() => onNavigate('community')}
                      className="flex w-full items-center justify-between gap-3 border-b border-[#E8DDD3] pb-3 text-left last:border-b-0 last:pb-0 hover:text-[#F04432] dark:border-[#39312C] dark:hover:text-[#FF624C]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{collab.title}</div>
                        <div className="text-xs text-[#F04432] dark:text-[#FF624C]">
                          Open collaboration · {collab.location}
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FOOTER */}
      <footer className="border-t border-[#E8DDD3] bg-white py-14 dark:border-[#39312C] dark:bg-[#171412]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <BrandMark size="lg" />
              <p className="mt-4 max-w-sm font-editorial text-2xl leading-snug text-[#211816] dark:text-[#F7EFE6]">
                A shared home for artists, collectors, and studios looking for original work.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3 md:col-span-7">
              <div>
                <div className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                  Explore
                </div>
                <ul className="mt-3 space-y-2 text-[#211816] dark:text-[#F7EFE6]">
                  <li>
                    <button type="button" onClick={() => onNavigate('discover')} className="hover:text-[#F04432]">
                      Discover
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('explore')} className="hover:text-[#F04432]">
                      Creators
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('opportunities')} className="hover:text-[#F04432]">
                      Opportunities
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('community')} className="hover:text-[#F04432]">
                      Community
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                  Disciplines
                </div>
                <ul className="mt-3 space-y-2 text-[#211816] dark:text-[#F7EFE6]">
                  {disciplines.slice(0, 4).map((d) => (
                    <li key={d.id}>
                      <button
                        type="button"
                        onClick={() => onExploreDiscipline(d.slug)}
                        className="hover:text-[#F04432]"
                      >
                        {d.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                  Account
                </div>
                <ul className="mt-3 space-y-2 text-[#211816] dark:text-[#F7EFE6]">
                  <li>
                    <button type="button" onClick={onOpenPublish} className="hover:text-[#F04432]">
                      Share work
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('messages')} className="hover:text-[#F04432]">
                      Messages
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={onToggleTheme} className="hover:text-[#F04432]">
                      {isDark ? 'Light mode' : 'Dark mode'}
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#E8DDD3] pt-6 text-xs text-[#756A64] sm:flex-row sm:items-center dark:border-[#39312C] dark:text-[#B9ACA3]">
            <span>© {new Date().getFullYear()} ARTÉLIA. Creators keep full rights to their work.</span>
            <span>Independent portfolios · Direct commissions · Open dialogue</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
