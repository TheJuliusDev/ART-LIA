import { Check, Plus, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CatalogOption } from '../types/artelia';

interface CreatableMultiSelectProps {
  label: string;
  helperText?: string;
  placeholder?: string;
  options: CatalogOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  maxItems?: number;
  singleSelect?: boolean;
  normalizeLowercase?: boolean;
  allowCustom?: boolean;
  isLoading?: boolean;
  emptyMessage?: string;
}

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function normalizeKey(value: string): string {
  return normalizeWhitespace(value)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function CreatableMultiSelect({
  label,
  helperText,
  placeholder = 'Search or type to add...',
  options,
  selected,
  onChange,
  maxItems = 20,
  singleSelect = false,
  normalizeLowercase = false,
  allowCustom = true,
  isLoading = false,
  emptyMessage = 'No matching suggestions yet.',
}: CreatableMultiSelectProps) {
  const inputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const selectedKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of selected) {
      keys.add(item.trim().toLowerCase());
      const nk = normalizeKey(item);
      if (nk) keys.add(nk);
    }
    return keys;
  }, [selected]);

  const findCatalogMatch = (raw: string): CatalogOption | undefined => {
    const trimmedLower = raw.trim().toLowerCase();
    const nk = normalizeKey(raw);
    return options.find(
      (opt) =>
        opt.name.trim().toLowerCase() === trimmedLower ||
        opt.slug.trim().toLowerCase() === trimmedLower ||
        (nk && normalizeKey(opt.name) === nk) ||
        (nk && opt.slug === nk),
    );
  };

  const isSelectedValue = (raw: string): boolean => {
    const trimmedLower = raw.trim().toLowerCase();
    const nk = normalizeKey(raw);
    return (
      selectedKeys.has(trimmedLower) ||
      (nk ? selectedKeys.has(nk) : false)
    );
  };

  const filteredSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((opt) => {
      if (!q) return !isSelectedValue(opt.name);
      const matches =
        opt.name.toLowerCase().includes(q) ||
        opt.slug.toLowerCase().includes(q) ||
        (opt.description || '').toLowerCase().includes(q);
      return matches;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, query, selectedKeys]);

  const exactCatalogMatch = useMemo(
    () => (query.trim() ? findCatalogMatch(query) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, options],
  );

  const canAddCustom =
    allowCustom &&
    query.trim().length >= 1 &&
    !exactCatalogMatch &&
    !isSelectedValue(query);

  const addValue = (rawInput: string) => {
    const trimmed = normalizeWhitespace(rawInput);
    if (!trimmed) return;

    const matched = findCatalogMatch(trimmed);
    if (!allowCustom && !matched) return;

    const resolvedName = matched
      ? normalizeLowercase
        ? matched.name.toLowerCase()
        : matched.name
      : normalizeLowercase
        ? trimmed.toLowerCase()
        : trimmed;

    if (singleSelect) {
      onChange([resolvedName]);
      setQuery('');
      setOpen(false);
      return;
    }

    if (isSelectedValue(resolvedName) || selected.length >= maxItems) {
      setQuery('');
      return;
    }

    onChange([...selected, resolvedName]);
    setQuery('');
  };

  const removeValue = (valueToRemove: string) => {
    const targetKey = normalizeKey(valueToRemove);
    const targetLower = normalizeWhitespace(valueToRemove).toLowerCase();
    onChange(
      selected.filter((item) => {
        const itemLower = normalizeWhitespace(item).toLowerCase();
        const itemKey = normalizeKey(item);
        return itemLower !== targetLower && (!targetKey || itemKey !== targetKey);
      }),
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (query.trim()) {
        if (exactCatalogMatch) {
          addValue(exactCatalogMatch.name);
        } else if (allowCustom) {
          addValue(query);
        } else if (filteredSuggestions[0]) {
          addValue(filteredSuggestions[0].name);
        }
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Backspace' && !query && selected.length > 0 && !singleSelect) {
      removeValue(selected[selected.length - 1]);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="block text-xs font-semibold">
          {label}
        </label>
        {!singleSelect && (
          <span className="text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
            {selected.length}/{maxItems}
          </span>
        )}
      </div>

      {helperText && (
        <p className="mt-0.5 text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
          {helperText}
        </p>
      )}

      {/* Selected chips */}
      {selected.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selected.map((val) => {
            const match = findCatalogMatch(val);
            const isCustom = !match || match.isCustom;
            return (
              <span
                key={val}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-2.5 py-1 text-xs font-medium text-[#211816] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
              >
                <span>{match?.name || val}</span>
                {isCustom && (
                  <span className="text-[10px] font-normal text-[#F04432] dark:text-[#FF624C]">
                    custom
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removeValue(val)}
                  aria-label={`Remove ${match?.name || val}`}
                  className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded text-[#756A64] transition-colors hover:bg-[#E8DDD3] hover:text-[#F04432] dark:text-[#B9ACA3] dark:hover:bg-[#39312C] dark:hover:text-[#FF624C]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Search + Add bar */}
      <div className="mt-2 flex items-stretch gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#756A64] dark:text-[#B9ACA3]" />
          <input
            id={inputId}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-expanded={open}
            aria-autocomplete="list"
            className="min-h-[44px] w-full rounded-lg border border-[#E8DDD3] bg-white pl-9 pr-3 py-2 text-sm text-[#211816] outline-none transition-colors focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6] dark:focus:border-[#FF624C]"
          />
        </div>
        {allowCustom && (
          <button
            type="button"
            disabled={
              !query.trim() ||
              (!singleSelect && selected.length >= maxItems) ||
              isSelectedValue(query)
            }
            onClick={() => addValue(exactCatalogMatch?.name || query)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-[#E8DDD3] bg-white px-4 text-xs font-semibold text-[#211816] transition-colors hover:border-[#F04432] hover:text-[#F04432] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6] dark:hover:border-[#FF624C] dark:hover:text-[#FF624C]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        )}
      </div>

      {/* Dropdown suggestions */}
      {open && (isLoading || filteredSuggestions.length > 0 || canAddCustom || query.trim().length > 0) && (
        <div
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-[#E8DDD3] bg-white p-1.5 shadow-xl dark:border-[#39312C] dark:bg-[#24201D]"
        >
          {isLoading ? (
            <div className="px-3 py-3 text-xs text-[#756A64] dark:text-[#B9ACA3]">
              Loading options...
            </div>
          ) : (
            <>
              {canAddCustom && (
                <button
                  type="button"
                  onClick={() => addValue(query)}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#F04432] transition-colors hover:bg-[#F7EFE6] dark:text-[#FF624C] dark:hover:bg-[#171412]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add custom: “{normalizeWhitespace(query)}”</span>
                  </span>
                  <span className="text-[11px] font-normal text-[#756A64] dark:text-[#B9ACA3]">
                    Press Enter
                  </span>
                </button>
              )}

              {filteredSuggestions.length === 0 && !canAddCustom && (
                <div className="px-3 py-2.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  {emptyMessage}
                </div>
              )}

              {filteredSuggestions.slice(0, 24).map((opt) => {
                const already = isSelectedValue(opt.name);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={already && !singleSelect}
                    onClick={() => addValue(opt.name)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-[#F7EFE6] disabled:opacity-45 dark:hover:bg-[#171412]"
                  >
                    <span className="font-medium text-[#211816] dark:text-[#F7EFE6]">
                      {opt.name}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
                      {opt.isCustom && <span>custom</span>}
                      {already && <Check className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
