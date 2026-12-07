import { Columns3, LayoutGrid, List } from 'lucide-react';

export type LayoutIconKind = 'masonry' | 'grid' | 'list';

export interface FeedLayoutOption<T extends string> {
  value: T;
  label: string;
  icon: LayoutIconKind;
}

interface FeedLayoutSwitcherProps<T extends string> {
  value: T;
  options: Array<FeedLayoutOption<T>>;
  onChange: (next: T) => void;
  ariaLabel?: string;
}

function LayoutIcon({ kind }: { kind: LayoutIconKind }) {
  if (kind === 'masonry') return <Columns3 className="h-3.5 w-3.5" />;
  if (kind === 'grid') return <LayoutGrid className="h-3.5 w-3.5" />;
  return <List className="h-3.5 w-3.5" />;
}

export function FeedLayoutSwitcher<T extends string>({
  value,
  options,
  onChange,
  ariaLabel = 'Choose feed layout',
}: FeedLayoutSwitcherProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-0.5 rounded-xl border border-[#E8DDD3] bg-white p-1 dark:border-[#39312C] dark:bg-[#24201D]"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            title={`${opt.label} view`}
            onClick={() => {
              if (opt.value !== value) onChange(opt.value);
            }}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              active
                ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                : 'text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
            }`}
          >
            <LayoutIcon kind={opt.icon} />
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
