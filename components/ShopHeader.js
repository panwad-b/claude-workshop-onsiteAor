import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

// Shared between the booking flow's own header markup and the standalone pages
// (lookup, Shop Console) so they don't drift apart.
export default function ShopHeader({ subtitle, href = '/' }) {
  return (
    <header className="flex items-center gap-3 mb-8">
      <Link
        href={href}
        className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-600 to-mint-500 flex items-center justify-center text-white text-xl shadow-lg shadow-brand-600/20"
      >
        ✂️
      </Link>
      <div>
        <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">The Gentleman Barber</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
      <ThemeToggle />
    </header>
  );
}
