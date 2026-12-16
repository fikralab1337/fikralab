import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import {
  FORMAT_GROUPS,
  findGroupForFormat,
  type FormatGroupId,
} from '../core/formatCatalog';
import { useI18n } from '../i18n';

interface FormatPickerPopoverProps {
  value: string;
  onChange: (format: string) => void;
  label?: string;
  allowedGroups?: FormatGroupId[];
}

export function FormatPickerPopover({
  value,
  onChange,
  label,
  allowedGroups,
}: FormatPickerPopoverProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const availableGroups = useMemo(() => {
    if (!allowedGroups || allowedGroups.length === 0) return FORMAT_GROUPS;
    const allowedSet = new Set(allowedGroups);
    return FORMAT_GROUPS.filter((g) => allowedSet.has(g.id));
  }, [allowedGroups]);

  const [activeGroup, setActiveGroup] = useState<FormatGroupId>(() => {
    const inferred = findGroupForFormat(value);
    if (allowedGroups && allowedGroups.length > 0 && !allowedGroups.includes(inferred)) {
      return allowedGroups[0];
    }
    return inferred;
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const inferred = findGroupForFormat(value);
    if (availableGroups.some((g) => g.id === inferred)) {
      setActiveGroup(inferred);
    } else if (availableGroups[0]) {
      setActiveGroup(availableGroups[0].id);
    }
  }, [value, availableGroups]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);

    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const query = search.trim().toLowerCase();

  const matchingGroups = useMemo(() => {
    if (!query) return availableGroups;
    return availableGroups
      .map((g) => ({
        ...g,
        formats: g.formats.filter(
          (fmt) =>
            fmt.toLowerCase().includes(query) ||
            g.id.toLowerCase().includes(query) ||
            t.imageStudio.formatPicker.groups[g.id].toLowerCase().includes(query)
        ),
      }))
      .filter((g) => g.formats.length > 0);
  }, [availableGroups, query, t.imageStudio.formatPicker.groups]);

  const displayedGroup = useMemo(() => {
    if (matchingGroups.length === 0) return null;
    return (
      matchingGroups.find((g) => g.id === activeGroup) ?? matchingGroups[0]
    );
  }, [matchingGroups, activeGroup]);

  const currentGroupId = findGroupForFormat(value);
  const singleGroupMode = availableGroups.length === 1;

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label && (
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
          {label}
        </label>
      )}

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 hover:border-blue-600 dark:hover:border-amber-500 flex items-center justify-between gap-2 text-start transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-xs font-mono font-bold uppercase tracking-wide shrink-0">
            {value === 'jpeg' ? 'JPG' : value.toUpperCase()}
          </span>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate capitalize">
            {t.imageStudio.formatPicker.groups[currentGroupId]}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t.imageStudio.common.format}
          className={`absolute start-0 lg:start-auto lg:end-0 z-50 mt-1.5 w-full ${
            singleGroupMode ? 'sm:w-[19rem]' : 'sm:w-[22rem]'
          } max-w-[calc(100vw-2rem)] bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden`}
        >
          {/* Search Bar */}
          <div className="relative flex items-center border-b border-slate-200 dark:border-slate-800">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.imageStudio.formatPicker.searchFormat}
              autoComplete="off"
              spellCheck={false}
              className="w-full ps-9 pe-8 py-2.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.imageStudio.common.clear}
                className="absolute end-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {matchingGroups.length === 0 ? (
            <div className="h-52 flex items-center justify-center p-4 text-xs text-slate-500 dark:text-slate-400">
              {t.imageStudio.formatPicker.noMatches}
            </div>
          ) : singleGroupMode && displayedGroup ? (
            <div className="p-2.5 space-y-2 max-h-72 overflow-y-auto">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-amber-400">
                  {t.imageStudio.formatPicker.groups[displayedGroup.id]}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  {displayedGroup.formats.length}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {displayedGroup.formats.map((fmt) => {
                  const selected = value.toLowerCase() === fmt.toLowerCase();
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => {
                        onChange(fmt);
                        setOpen(false);
                      }}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-mono font-semibold uppercase tracking-wide truncate transition-colors border ${
                        selected
                          ? 'bg-blue-600 text-white border-blue-600 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                          : 'bg-[#FAF9F6] dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-amber-500/70'
                      }`}
                      title={fmt.toUpperCase()}
                    >
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex h-72 min-h-0">
              {/* Left Category List */}
              <ul className="w-[8.75rem] sm:w-[10rem] shrink-0 overflow-y-auto border-e border-slate-200 dark:border-slate-800 py-1 bg-[#FAF9F6]/60 dark:bg-slate-950/40">
                {matchingGroups.map((group) => {
                  const isActive = displayedGroup?.id === group.id;
                  return (
                    <li key={group.id}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveGroup(group.id)}
                        onClick={() => setActiveGroup(group.id)}
                        className={`group/item flex w-full items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm transition-colors text-start ${
                          isActive
                            ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-slate-800 dark:text-amber-400'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="truncate capitalize">
                          {t.imageStudio.formatPicker.groups[group.id]}
                        </span>
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 transition-opacity rtl:rotate-180 ${
                            isActive
                              ? 'opacity-100 text-blue-600 dark:text-amber-400'
                              : 'opacity-0 group-hover/item:opacity-50'
                          }`}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Right Format Matrix */}
              <div className="flex-1 min-w-0 overflow-y-auto p-2.5">
                {displayedGroup && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {displayedGroup.formats.map((fmt) => {
                      const selected =
                        value.toLowerCase() === fmt.toLowerCase();
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            onChange(fmt);
                            setOpen(false);
                          }}
                          className={`px-2 py-1.5 rounded-md text-[11px] font-mono font-semibold uppercase tracking-wide truncate transition-colors border ${
                            selected
                              ? 'bg-blue-600 text-white border-blue-600 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                              : 'bg-[#FAF9F6] dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-amber-500/70'
                          }`}
                          title={fmt.toUpperCase()}
                        >
                          {fmt}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
