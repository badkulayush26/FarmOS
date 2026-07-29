'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { fieldNames } from '@/lib/farmos-data';

type PaletteItem = {
  icon: string;
  label: string;
  hint: string;
  category: string;
  iconColor: string;
  iconBg?: boolean;
  sublabel?: string;
  href?: string;
  action?: () => void;
};

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener('open-command-palette', handler);
    return () => window.removeEventListener('open-command-palette', handler);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const navigateTo = useCallback(
    (href: string) => {
      router.push(href);
      setOpen(false);
    },
    [router, setOpen]
  );

  const items: PaletteItem[] = [
    {
      icon: 'add_circle',
      label: 'Create New Activity',
      hint: '⌘ N',
      category: 'Actions',
      iconColor: 'text-farm-primary',
      href: '/operations',
    },
    {
      icon: 'calendar_today',
      label: 'Open Daily Planner',
      hint: '⌘ G',
      category: 'Actions',
      iconColor: 'text-farm-tertiary',
      href: '/operations',
    },
    {
      icon: 'assignment',
      label: 'Go to Operations',
      hint: 'G O',
      category: 'Navigation',
      iconColor: 'text-farm-on-surface-variant',
      href: '/operations',
    },
    {
      icon: 'map',
      label: 'Go to Fields',
      hint: 'G F',
      category: 'Navigation',
      iconColor: 'text-farm-on-surface-variant',
      href: '/fields',
    },
    {
      icon: 'agriculture',
      label: 'Go to Resources',
      hint: 'G R',
      category: 'Navigation',
      iconColor: 'text-farm-on-surface-variant',
      href: '/resources',
    },
    {
      icon: 'leaderboard',
      label: 'Go to Reports',
      hint: 'G S',
      category: 'Navigation',
      iconColor: 'text-farm-on-surface-variant',
      href: '/reports',
    },
    ...fieldNames.slice(0, 5).map((field) => ({
      icon: 'grid_view',
      label: field,
      hint: 'Enter',
      category: 'Fields',
      iconColor: 'text-farm-primary',
      iconBg: true,
      sublabel: 'Open field workspace',
      href: '/fields',
    })),
  ];

  const filtered = query
    ? items.filter((i) => i.label.toLowerCase().includes(query.toLowerCase()))
    : items;

  const categories = Array.from(new Set(filtered.map((i) => i.category)));

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((p) => Math.min(p + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((p) => Math.max(p - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = filtered[activeIndex];
      if (item?.href) navigateTo(item.href);
      else setOpen(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-farm-on-background/40 backdrop-blur-sm z-[100] flex items-start justify-center p-lg pt-32 transition-opacity duration-300 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full max-w-2xl bg-farm-surface-container-lowest rounded-xl shadow-2xl border border-farm-outline-variant overflow-hidden flex flex-col animate-zoom-in">
        <div className="p-md flex items-center gap-md border-b border-farm-outline-variant">
          <span className="material-symbols-outlined text-farm-on-surface-variant">
            search
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1 bg-transparent border-none focus:ring-0 outline-none text-farm-on-surface text-base"
            placeholder="Search fields, activities, machinery, or commands..."
          />
          <kbd className="px-2 py-1 bg-farm-surface-container rounded text-xs text-farm-on-surface-variant border border-farm-outline-variant/30">
            ESC
          </kbd>
        </div>
        <div className="max-h-[480px] overflow-y-auto custom-scrollbar p-sm">
          {categories.map((cat) => (
            <div key={cat} className="mb-md">
              <h4 className="px-md py-sm text-farm-on-secondary-fixed-variant text-xs uppercase tracking-widest opacity-60">
                {cat}
              </h4>
              <div className="space-y-1">
                {filtered
                  .filter((i) => i.category === cat)
                  .map((item) => {
                    const idx = filtered.indexOf(item);
                    return (
                      <div
                        key={item.label}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          if (item.href) navigateTo(item.href);
                          else setOpen(false);
                        }}
                        className={`flex items-center justify-between px-md py-lg rounded-lg cursor-pointer transition-colors group ${
                          activeIndex === idx
                            ? 'bg-farm-surface-container'
                            : 'hover:bg-farm-surface-container'
                        }`}
                      >
                        <div className="flex items-center gap-md">
                          {item.iconBg ? (
                            <div className="h-8 w-8 rounded bg-farm-surface-container flex items-center justify-center">
                              <span
                                className={`material-symbols-outlined text-xl ${item.iconColor}`}
                              >
                                {item.icon}
                              </span>
                            </div>
                          ) : (
                            <span
                              className={`material-symbols-outlined ${item.iconColor}`}
                            >
                              {item.icon}
                            </span>
                          )}
                          <div>
                            <span className="text-sm text-farm-on-surface block">
                              {item.label}
                            </span>
                            {item.sublabel && (
                              <span className="text-xs text-farm-on-surface-variant">
                                {item.sublabel}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-xs text-farm-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity">
                          {item.hint}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-farm-on-surface-variant">
              No results found
            </div>
          )}
        </div>
        <div className="p-md bg-farm-surface-container-low border-t border-farm-outline-variant flex items-center justify-between">
          <div className="flex items-center gap-lg">
            <div className="flex items-center gap-xs">
              <span className="material-symbols-outlined text-base text-farm-on-surface-variant">
                keyboard_arrow_up
              </span>
              <span className="material-symbols-outlined text-base text-farm-on-surface-variant">
                keyboard_arrow_down
              </span>
              <span className="text-xs text-farm-on-surface-variant">Navigate</span>
            </div>
            <div className="flex items-center gap-xs">
              <span className="material-symbols-outlined text-base text-farm-on-surface-variant">
                keyboard_return
              </span>
              <span className="text-xs text-farm-on-surface-variant">Select</span>
            </div>
          </div>
          <div className="text-xs text-farm-on-surface-variant flex items-center gap-xs">
            <span className="material-symbols-outlined text-base">
              tips_and_updates
            </span>
            Tip: Use ⌘+K anywhere to open
          </div>
        </div>
      </div>
    </div>
  );
}
