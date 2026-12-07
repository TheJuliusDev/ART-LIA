interface BrandMarkProps {
  showWordmark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandMark({ showWordmark = true, size = 'md' }: BrandMarkProps) {
  const iconSize = size === 'sm' ? 24 : size === 'lg' ? 36 : 28;
  const textSize =
    size === 'sm'
      ? 'text-base'
      : size === 'lg'
        ? 'text-2xl'
        : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Architectural A-monogram with acute accent stroke */}
        <path
          d="M18 6.5L7.5 30H12.2L14.5 24.4H21.5L23.8 30H28.5L18 6.5ZM15.9 20.8L18 15.2L20.1 20.8H15.9Z"
          className="fill-[#211816] dark:fill-[#F7EFE6]"
        />
        {/* Acute É sculptural wedge in primary vermilion */}
        <path
          d="M17.4 4.2L23.6 1.8L22.2 5.4L17.4 4.2Z"
          className="fill-[#F04432] dark:fill-[#FF624C]"
        />
      </svg>
      {showWordmark && (
        <span
          className={`${textSize} font-semibold tracking-[0.14em] text-[#211816] dark:text-[#F7EFE6]`}
        >
          ARTÉLIA
        </span>
      )}
    </span>
  );
}
