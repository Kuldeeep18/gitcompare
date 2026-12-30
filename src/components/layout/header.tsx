'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ThemeToggle } from './theme-toggle';
import { isActiveNavPath } from './nav-path';

const navLinks = [
  { href: '/compare', label: 'Compare' },
  { href: '/repositories', label: 'Repositories' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/leaderboard', label: 'Leaderboard' },
];

const MOBILE_NAV_ID = 'mobile-nav';

function navLinkClassName(active: boolean, mobile: boolean): string {
  const size = mobile ? 'px-4 py-3' : 'px-4 py-2';
  const tone = active
    ? 'text-foreground bg-accent'
    : 'text-muted-foreground hover:text-foreground hover:bg-accent';
  return `${size} rounded-lg text-sm font-medium transition-colors ${tone}`;
}

export function Header() {
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const mobileMenuOpen = menuPath !== null && menuPath === pathname;
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuPath(null);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border dark:border-white/10 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 max-[400px]:px-3">
        <Link href="/" className="flex items-center gap-2 transition-opacity hover:opacity-80">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="18" r="3" />
              <circle cx="6" cy="6" r="3" />
              <path d="M13 6h3a2 2 0 0 1 2 2v7" />
              <path d="M11 18H8a2 2 0 0 1-2-2V9" />
            </svg>
          </div>
          <span className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
            GitCompare
          </span>
        </Link>

        {/* Desktop Navigation */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => {
            const active = isActiveNavPath(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={navLinkClassName(active, false)}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2 max-[400px]:gap-1">
          <ThemeToggle />
          
          {/* Mobile menu button */}
          <button
            ref={menuButtonRef}
            type="button"
            className="inline-flex size-9 items-center justify-center md:hidden rounded-lg hover:bg-accent transition-colors"
            onClick={() => setMenuPath(mobileMenuOpen ? null : pathname)}
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
            aria-controls={MOBILE_NAV_ID}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation */}
      {mobileMenuOpen && (
        <div
          id={MOBILE_NAV_ID}
          className="md:hidden border-t border-border dark:border-white/10 bg-background/95 backdrop-blur-xl"
        >
          <nav aria-label="Mobile navigation" className="container mx-auto px-4 py-4 flex flex-col gap-1">
            {navLinks.map((link) => {
              const active = isActiveNavPath(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={navLinkClassName(active, true)}
                  onClick={() => setMenuPath(null)}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
