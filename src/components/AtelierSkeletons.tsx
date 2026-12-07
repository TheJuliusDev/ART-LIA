interface SkeletonBlockProps {
  className?: string;
}

function SkeletonBlock({ className = '' }: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-[#E8DDD3]/80 dark:bg-[#2F2925] ${className}`}
    />
  );
}

const MASONRY_ASPECTS = [
  'aspect-[3/4]',
  'aspect-[4/3]',
  'aspect-[3/4]',
  'aspect-square',
  'aspect-video',
  'aspect-square',
] as const;

export function ArtworkCardSkeleton({
  aspectClass = 'aspect-[4/3]',
  surfaceTone = 'white',
}: {
  aspectClass?: string;
  surfaceTone?: 'white' | 'paper';
}) {
  const cardBg =
    surfaceTone === 'paper'
      ? 'bg-[#F7EFE6] dark:bg-[#171412]'
      : 'bg-white dark:bg-[#24201D]';

  return (
    <div
      aria-hidden="true"
      className={`break-inside-avoid overflow-hidden rounded-xl border border-[#E8DDD3] dark:border-[#39312C] ${cardBg}`}
    >
      <div
        className={`w-full animate-pulse bg-[#EAE0D5] dark:bg-[#2B2522] ${aspectClass}`}
      />
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <SkeletonBlock className="h-4 w-3/4" />
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-3 w-20" />
            </div>
          </div>
          <SkeletonBlock className="h-6 w-12 shrink-0 rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function ArtworkGridSkeleton({
  count = 6,
  surfaceTone = 'white',
  layout = 'masonry',
}: {
  count?: number;
  surfaceTone?: 'white' | 'paper';
  layout?: 'masonry' | 'grid' | 'list';
}) {
  if (layout === 'list') {
    return (
      <div role="status" aria-label="Loading works" className="space-y-4">
        {Array.from({ length: Math.min(count, 5) }).map((_, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            className="flex flex-col overflow-hidden rounded-xl border border-[#E8DDD3] bg-white sm:flex-row dark:border-[#39312C] dark:bg-[#24201D]"
          >
            <div className="aspect-[4/3] w-full shrink-0 animate-pulse bg-[#EAE0D5] sm:w-60 dark:bg-[#2B2522]" />
            <div className="flex-1 space-y-3 p-5">
              <SkeletonBlock className="h-3 w-40" />
              <SkeletonBlock className="h-6 w-2/3" />
              <SkeletonBlock className="h-4 w-full" />
              <SkeletonBlock className="h-4 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label="Loading works"
      className={
        layout === 'grid'
          ? 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3'
          : 'columns-1 gap-6 space-y-6 sm:columns-2 lg:columns-3'
      }
    >
      {Array.from({ length: count }).map((_, idx) => (
        <ArtworkCardSkeleton
          key={idx}
          aspectClass={
            layout === 'grid'
              ? 'aspect-[4/3]'
              : MASONRY_ASPECTS[idx % MASONRY_ASPECTS.length]
          }
          surfaceTone={surfaceTone}
        />
      ))}
    </div>
  );
}

export function ArtistCardSkeleton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div
        aria-hidden="true"
        className="flex flex-col justify-between rounded-xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
      >
        <div>
          <div className="flex items-center gap-4">
            <SkeletonBlock className="h-14 w-14 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-5 w-36" />
              <SkeletonBlock className="h-3 w-44" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <SkeletonBlock className="h-3.5 w-full" />
            <SkeletonBlock className="h-3.5 w-11/12" />
            <SkeletonBlock className="h-3.5 w-3/4" />
          </div>
        </div>
        <div className="mt-6 flex items-center justify-between border-t border-[#E8DDD3] pt-4 dark:border-[#39312C]">
          <SkeletonBlock className="h-3 w-28" />
          <SkeletonBlock className="h-3.5 w-20" />
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#E8DDD3] bg-white dark:border-[#39312C] dark:bg-[#24201D]"
    >
      <div className="p-6 pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-14 w-14 shrink-0 animate-pulse rounded-full border border-[#E8DDD3] bg-[#D8CBBF] dark:border-[#39312C] dark:bg-[#39312C]" />
          <SkeletonBlock className="h-8 w-20 rounded-lg" />
        </div>
        <SkeletonBlock className="mt-4 h-5 w-44" />
        <div className="mt-2 flex items-center gap-2">
          <SkeletonBlock className="h-3 w-28" />
          <SkeletonBlock className="h-3 w-24" />
        </div>
        <div className="mt-4 space-y-2">
          <SkeletonBlock className="h-3.5 w-full" />
          <SkeletonBlock className="h-3.5 w-11/12" />
          <SkeletonBlock className="h-3.5 w-4/5" />
        </div>
        <SkeletonBlock className="mt-4 h-3 w-36" />
      </div>
      <div className="flex items-center justify-between border-t border-[#E8DDD3] px-6 py-3.5 dark:border-[#39312C]">
        <SkeletonBlock className="h-3 w-24" />
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-3 w-14" />
          <SkeletonBlock className="h-3 w-14" />
        </div>
      </div>
    </div>
  );
}

export function ArtistGridSkeleton({
  count = 6,
  compact = false,
}: {
  count?: number;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      aria-label="Loading artists"
      className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <ArtistCardSkeleton key={idx} compact={compact} />
      ))}
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div className="pb-16 md:pb-0">
      {/* Hero Split Skeleton */}
      <section className="mx-auto max-w-7xl px-4 pt-10 pb-16 sm:px-6 lg:px-8 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6 lg:py-4">
            <div>
              <div className="space-y-3">
                <SkeletonBlock className="h-14 w-11/12 rounded-lg" />
                <SkeletonBlock className="h-14 w-3/4 rounded-lg" />
              </div>
              <div className="mt-6 space-y-2.5">
                <SkeletonBlock className="h-4 w-full max-w-lg" />
                <SkeletonBlock className="h-4 w-5/6 max-w-md" />
              </div>
              <div className="mt-9 flex flex-wrap items-center gap-4">
                <SkeletonBlock className="h-12 w-44 rounded-xl" />
                <SkeletonBlock className="h-12 w-40 rounded-xl" />
                <SkeletonBlock className="h-10 w-24 rounded-lg" />
              </div>
            </div>

            <div className="mt-14 grid grid-cols-3 gap-6 border-t border-[#E8DDD3] pt-6 dark:border-[#39312C]">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-2">
                  <SkeletonBlock className="h-7 w-12" />
                  <SkeletonBlock className="h-3 w-16" />
                </div>
              ))}
            </div>
          </div>

          <div className="flex min-h-[280px] items-center justify-center lg:col-span-6 lg:min-h-[480px]">
            <div className="h-64 w-64 animate-pulse rounded-full bg-[#EFE5DA] dark:bg-[#24201D]" />
          </div>
        </div>
      </section>

      {/* Curated Artwork Grid Skeleton */}
      <section className="border-t border-[#E8DDD3] bg-white py-20 dark:border-[#39312C] dark:bg-[#24201D]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2.5">
              <SkeletonBlock className="h-9 w-56" />
              <SkeletonBlock className="h-4 w-64" />
            </div>
            <SkeletonBlock className="h-4 w-28" />
          </div>
          <div className="mt-10">
            <ArtworkGridSkeleton count={6} surfaceTone="paper" />
          </div>
        </div>
      </section>

      {/* Featured Artists Skeleton */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2.5">
            <SkeletonBlock className="h-9 w-56" />
            <SkeletonBlock className="h-4 w-72" />
          </div>
          <SkeletonBlock className="h-4 w-28" />
        </div>
        <div className="mt-10">
          <ArtistGridSkeleton count={3} compact />
        </div>
      </section>
    </div>
  );
}

export function DiscoverSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 border-b border-[#E8DDD3] pb-8 md:flex-row md:items-end dark:border-[#39312C]">
        <div className="space-y-3">
          <SkeletonBlock className="h-3.5 w-44" />
          <SkeletonBlock className="h-11 w-80 sm:w-96" />
        </div>
        <SkeletonBlock className="h-11 w-40 rounded-xl" />
      </div>

      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <SkeletonBlock className="h-11 w-full max-w-md rounded-xl" />
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-10 w-72 rounded-xl" />
          <SkeletonBlock className="h-10 w-36 rounded-xl" />
        </div>
      </div>

      <div className="mt-5 flex items-center gap-2 overflow-hidden pb-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <SkeletonBlock key={i} className="h-9 w-28 shrink-0 rounded-lg" />
        ))}
      </div>

      <div className="mt-8">
        <ArtworkGridSkeleton count={9} surfaceTone="white" />
      </div>
    </div>
  );
}

export function ExploreArtistsSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="border-b border-[#E8DDD3] pb-8 dark:border-[#39312C]">
        <SkeletonBlock className="h-3.5 w-40" />
        <SkeletonBlock className="mt-3 h-11 w-80 sm:w-[440px]" />
        <SkeletonBlock className="mt-3 h-4 w-full max-w-xl" />
      </div>

      <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <SkeletonBlock className="h-11 w-full max-w-md rounded-xl" />
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-10 w-40 rounded-xl" />
          <SkeletonBlock className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      <div className="mt-8">
        <ArtistGridSkeleton count={6} />
      </div>
    </div>
  );
}

export function OpportunitiesSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 border-b border-[#E8DDD3] pb-8 md:flex-row md:items-end dark:border-[#39312C]">
        <div className="space-y-3">
          <SkeletonBlock className="h-3.5 w-48" />
          <SkeletonBlock className="h-11 w-72 sm:w-96" />
        </div>
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-10 w-56 rounded-xl" />
          <SkeletonBlock className="h-10 w-36 rounded-xl" />
        </div>
      </div>

      <div className="mt-8 space-y-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
          >
            <div className="flex flex-col justify-between gap-4 md:flex-row">
              <div className="space-y-2.5">
                <SkeletonBlock className="h-3 w-44" />
                <SkeletonBlock className="h-8 w-80" />
                <SkeletonBlock className="h-3.5 w-64" />
              </div>
              <div className="space-y-2 md:text-right">
                <SkeletonBlock className="h-5 w-32" />
                <SkeletonBlock className="h-3 w-24" />
              </div>
            </div>
            <div className="mt-5 space-y-2">
              <SkeletonBlock className="h-4 w-full max-w-3xl" />
              <SkeletonBlock className="h-4 w-4/5 max-w-2xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CommunitySkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 border-b border-[#E8DDD3] pb-8 lg:flex-row lg:items-end dark:border-[#39312C]">
        <div className="space-y-3">
          <SkeletonBlock className="h-3.5 w-36" />
          <SkeletonBlock className="h-11 w-72 sm:w-96" />
          <SkeletonBlock className="h-4 w-full max-w-xl" />
        </div>
        <div className="flex gap-3">
          <SkeletonBlock className="h-11 w-44 rounded-xl" />
          <SkeletonBlock className="h-11 w-32 rounded-xl" />
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4">
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-9 w-28 shrink-0 rounded-xl" />
          ))}
        </div>
        <SkeletonBlock className="h-10 w-36 rounded-xl" />
      </div>

      <div className="mt-8 space-y-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
          >
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-5 w-44" />
              <SkeletonBlock className="h-4 w-16" />
            </div>
            <SkeletonBlock className="mt-4 h-7 w-3/4" />
            <div className="mt-3 space-y-2">
              <SkeletonBlock className="h-4 w-full" />
              <SkeletonBlock className="h-4 w-5/6" />
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#E8DDD3] pt-4 dark:border-[#39312C]">
              <div className="flex gap-2">
                <SkeletonBlock className="h-8 w-16 rounded-lg" />
                <SkeletonBlock className="h-8 w-24 rounded-lg" />
              </div>
              <SkeletonBlock className="h-7 w-20 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
