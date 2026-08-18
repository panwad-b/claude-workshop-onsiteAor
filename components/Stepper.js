import { STEPS } from '@/lib/data';

export default function Stepper({ step }) {
  return (
    <div className="mb-8">
      <div className="flex items-center justify-between">
        {STEPS.map((s, idx) => {
          const isDone = step > s.n;
          const isActive = step === s.n;
          const circleClasses = isDone
            ? 'bg-mint-500 text-white'
            : isActive
              ? 'bg-brand-600 text-white ring-4 ring-brand-100 dark:ring-brand-900/40'
              : 'bg-slate-100 dark:bg-slate-700 text-slate-400 dark:text-slate-500';
          const labelClasses = isActive
            ? 'text-brand-700 dark:text-brand-300 font-medium'
            : isDone
              ? 'text-slate-600 dark:text-slate-300'
              : 'text-slate-400 dark:text-slate-500';
          return (
            <div key={s.n} className={`flex items-center ${idx < STEPS.length - 1 ? 'flex-1' : ''}`}>
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-sm font-semibold transition ${circleClasses}`}>
                  {isDone ? '✓' : s.n}
                </div>
                <span className={`text-[11px] sm:text-xs ${labelClasses} whitespace-nowrap`}>{s.label}</span>
              </div>
              {idx < STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 mx-1 sm:mx-2 ${step > s.n ? 'bg-mint-500' : 'bg-slate-200 dark:bg-slate-700'}`}></div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
