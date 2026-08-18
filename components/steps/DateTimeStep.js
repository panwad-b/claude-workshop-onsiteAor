'use client';

import { useEffect, useState } from 'react';
import { DAY_NAMES, MONTH_NAMES, dateFromKey, fmtDateShort } from '@/lib/data';
import { fetchAvailability } from '@/lib/api-client';

export default function DateTimeStep({ dateKeys, dateKey, time, barberId, serviceId, onSelectDate, onSelectTime, onBack, onNext }) {
  // Keyed by the whole triple, not by date alone: availability depends on which
  // barber and which service is being asked about, so a date's grid is not
  // reusable across a different barber or a longer service.
  const [slotsCache, setSlotsCache] = useState({}); // { [cacheKey]: slots[] | 'error' }
  const cacheKey = dateKey ? `${dateKey}|${barberId}|${serviceId}` : null;

  useEffect(() => {
    if (!cacheKey || slotsCache[cacheKey]) return;
    let cancelled = false;
    fetchAvailability(dateKey, { barberId, serviceId })
      .then(({ slots }) => { if (!cancelled) setSlotsCache(prev => ({ ...prev, [cacheKey]: slots })); })
      .catch(() => { if (!cancelled) setSlotsCache(prev => ({ ...prev, [cacheKey]: 'error' })); });
    return () => { cancelled = true; };
  }, [cacheKey, dateKey, barberId, serviceId, slotsCache]);

  const slots = cacheKey ? slotsCache[cacheKey] : undefined;
  const selectedDate = dateKey ? dateFromKey(dateKey) : null;

  return (
    <div className="fade-in">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">เลือกวันที่</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">เลือกวันที่สะดวกเข้ารับบริการ</p>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 mb-6 -mx-1 px-1">
        {dateKeys.map(key => {
          const d = dateFromKey(key);
          const isSelected = dateKey === key;
          return (
            <button
              key={key}
              onClick={() => onSelectDate(key)}
              className={`shrink-0 w-16 sm:w-[72px] py-3 rounded-xl border-2 text-center transition ${isSelected ? 'border-brand-600 bg-brand-600 text-white shadow-lg shadow-brand-600/20' : 'border-slate-200 dark:border-slate-700 hover:border-brand-300 text-slate-700 dark:text-slate-200'}`}
            >
              <div className={`text-[11px] ${isSelected ? 'text-brand-100' : 'text-slate-400 dark:text-slate-500'}`}>{DAY_NAMES[d.getDay()]}</div>
              <div className="text-lg font-semibold">{d.getDate()}</div>
              <div className={`text-[11px] ${isSelected ? 'text-brand-100' : 'text-slate-400 dark:text-slate-500'}`}>{MONTH_NAMES[d.getMonth()]}</div>
            </button>
          );
        })}
      </div>

      {dateKey ? (
        <>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">เลือกเวลา</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{fmtDateShort(selectedDate)}</p>
          {slots === undefined ? (
            <div className="animate-pulse grid grid-cols-3 sm:grid-cols-4 gap-2 mb-8">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="h-10 bg-slate-200 dark:bg-slate-700 rounded-lg"></div>
              ))}
            </div>
          ) : slots === 'error' ? (
            <div className="mb-8 flex items-center gap-3 text-sm text-red-500 dark:text-red-400">
              <span>โหลดช่วงเวลาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</span>
              <button
                onClick={() => setSlotsCache(prev => {
                  const next = { ...prev };
                  delete next[cacheKey];
                  return next;
                })}
                className="px-3 py-1.5 rounded-lg font-medium text-white bg-brand-600 hover:bg-brand-700 dark:bg-brand-600 dark:hover:bg-brand-700 transition"
              >
                ลองใหม่
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-8">
              {slots.map(s => {
                const isSelected = time === s.label;
                const base = !s.available
                  ? 'bg-slate-100 dark:bg-slate-700 text-slate-300 dark:text-slate-600 cursor-not-allowed line-through'
                  : isSelected
                    ? 'bg-mint-500 text-white shadow-md'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-mint-400';
                return (
                  <button
                    key={s.label}
                    disabled={!s.available}
                    onClick={() => onSelectTime(s.label)}
                    className={`py-2.5 rounded-lg text-sm font-medium transition ${base}`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="mb-8 text-sm text-slate-400 dark:text-slate-500 italic">กรุณาเลือกวันที่ก่อน เพื่อดูช่วงเวลาที่ว่าง</div>
      )}

      <div className="flex justify-between">
        <button onClick={onBack} className="px-6 py-3 rounded-xl font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition">← ย้อนกลับ</button>
        <button
          disabled={!(dateKey && time)}
          onClick={onNext}
          className={`px-6 py-3 rounded-xl font-medium text-white transition ${!(dateKey && time) ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed' : 'bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20'}`}
        >
          ถัดไป →
        </button>
      </div>
    </div>
  );
}
