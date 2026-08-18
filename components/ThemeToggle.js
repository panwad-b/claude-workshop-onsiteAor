'use client';

import { useState } from 'react';

const THEME_KEY = 'barbershop-theme';

export default function ThemeToggle() {
  // Read synchronously so the icon is correct on first client render, matching
  // the class the blocking theme-init script already applied before hydration.
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  function toggle() {
    const next = !isDark;
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    setIsDark(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="สลับธีมสว่าง/มืด"
      className="ml-auto w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-lg hover:border-brand-300 transition shrink-0"
    >
      <span suppressHydrationWarning>{isDark ? '☀️' : '🌙'}</span>
    </button>
  );
}
