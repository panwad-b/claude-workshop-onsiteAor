'use client';

import { useEffect, useState } from 'react';

import ShopHeader from '@/components/ShopHeader';
import { adminCancelBooking, adminLogin, adminLogout, fetchAdminBookings, fetchDates } from '@/lib/api-client';
import { DAY_NAMES, MONTH_NAMES, dateFromKey, fmtDateShort } from '@/lib/data';

const SERVICE_NAMES = {
  cut: 'ตัดผม',
  cutwash: 'ตัดผม + สระ',
  shave: 'โกนหนวด',
  color: 'ทำสีผม',
};

const BARBER_NAMES = {
  b1: 'ช่างเอ็ม',
  b2: 'ช่างบอส',
  b3: 'ช่างนัท',
};

export default function ShopConsole() {
  // 'unknown' until the first bookings fetch tells us whether the session cookie
  // is still valid — there is no separate "am I logged in" endpoint.
  const [authState, setAuthState] = useState('unknown');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(null);

  const [dateKeys, setDateKeys] = useState([]);
  const [dateKey, setDateKey] = useState(null);
  const [bookings, setBookings] = useState(null);
  const [listError, setListError] = useState(null);
  const [busyCode, setBusyCode] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchDates()
      .then(({ dateKeys: keys, today }) => {
        if (cancelled) return;
        setDateKeys(keys);
        setDateKey(prev => prev ?? today);
      })
      .catch(() => { if (!cancelled) setListError('โหลดรายการวันที่ไม่สำเร็จ'); });
    return () => { cancelled = true; };
    // reloadTick so the retry button above can re-run this too, not just the
    // bookings fetch; re-reading the window is cheap and keeps it fresh across a
    // day boundary.
  }, [reloadTick]);

  // Same shape as BookingFlow's catalog fetch: the request lives in the effect and
  // a tick counter re-runs it, rather than an imperative loader the effect calls.
  useEffect(() => {
    if (!dateKey) return;
    let cancelled = false;
    fetchAdminBookings(dateKey).then(result => {
      if (cancelled) return;
      if (result.status === 401) { setAuthState('anonymous'); setBookings(null); return; }
      if (!result.ok) { setListError('โหลดรายการคิวไม่สำเร็จ'); return; }
      setListError(null);
      setAuthState('authenticated');
      setBookings(result.data.bookings);
    });
    return () => { cancelled = true; };
  }, [dateKey, reloadTick]);

  async function handleLogin(event) {
    event.preventDefault();
    setLoginError(null);
    const result = await adminLogin(password);
    if (!result.ok) {
      setLoginError(result.status === 401 ? 'รหัสผ่านไม่ถูกต้อง' : 'เข้าสู่ระบบไม่สำเร็จ');
      return;
    }
    setPassword('');
    setAuthState('authenticated');
    setReloadTick(t => t + 1);
  }

  async function handleLogout() {
    await adminLogout();
    setAuthState('anonymous');
    setBookings(null);
  }

  async function handleCancel(code) {
    setBusyCode(code);
    const result = await adminCancelBooking(code);
    setBusyCode(null);
    if (result.status === 401) { setAuthState('anonymous'); return; }
    if (!result.ok) { setListError('ยกเลิกคิวไม่สำเร็จ'); return; }
    setReloadTick(t => t + 1);
  }

  if (authState === 'unknown') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10">
        <ShopHeader subtitle="ระบบจัดการคิว (พนักงาน)" />
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-5 sm:p-8">
          {/* If /api/dates fails there is no dateKey, so the bookings effect never
              runs and authState never resolves — show the error here rather than
              leaving a skeleton spinning forever. */}
          {listError ? (
            <div className="text-center py-8">
              <p className="text-slate-600 dark:text-slate-300 mb-4">{listError}</p>
              <button
                onClick={() => { setListError(null); setReloadTick(t => t + 1); }}
                className="px-6 py-3 rounded-xl font-medium text-white bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20 transition"
              >
                ลองใหม่
              </button>
            </div>
          ) : (
            <div className="animate-pulse space-y-3">
              <div className="h-6 w-40 bg-slate-200 dark:bg-slate-700 rounded"></div>
              <div className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
              <div className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (authState === 'anonymous') {
    return (
      <div className="max-w-md mx-auto px-4 py-6 sm:py-10">
        <ShopHeader subtitle="ระบบจัดการคิว (พนักงาน)" />
        <main className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-5 sm:p-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">เข้าสู่ระบบพนักงาน</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">กรอกรหัสผ่านของร้านเพื่อดูคิว</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="รหัสผ่านร้าน"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 dark:ring-brand-900/40 outline-none transition"
            />
            {loginError && <p className="text-xs text-red-500 dark:text-red-400">{loginError}</p>}
            <button
              type="submit"
              disabled={!password}
              className={`w-full px-6 py-3 rounded-xl font-medium text-white transition ${!password ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed' : 'bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20'}`}
            >
              เข้าสู่ระบบ
            </button>
          </form>
        </main>
      </div>
    );
  }

  const confirmed = (bookings ?? []).filter(b => b.status === 'confirmed');

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10">
      <ShopHeader subtitle="ระบบจัดการคิว (พนักงาน)" />

      <main className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-5 sm:p-8">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">{dateKey ? fmtDateShort(dateFromKey(dateKey)) : 'คิวทั้งหมด'}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              ยืนยันแล้ว {confirmed.length} คิว จากทั้งหมด {(bookings ?? []).length} รายการ
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="shrink-0 px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
          >
            ออกจากระบบ
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 mb-6 -mx-1 px-1">
          {dateKeys.map(key => {
            const d = dateFromKey(key);
            const isSelected = dateKey === key;
            return (
              <button
                key={key}
                onClick={() => setDateKey(key)}
                className={`shrink-0 w-16 sm:w-[72px] py-3 rounded-xl border-2 text-center transition ${isSelected ? 'border-brand-600 bg-brand-600 text-white shadow-lg shadow-brand-600/20' : 'border-slate-200 dark:border-slate-700 hover:border-brand-300 text-slate-700 dark:text-slate-200'}`}
              >
                <div className={`text-[11px] ${isSelected ? 'text-brand-100' : 'text-slate-400 dark:text-slate-500'}`}>{DAY_NAMES[d.getDay()]}</div>
                <div className="text-lg font-semibold">{d.getDate()}</div>
                <div className={`text-[11px] ${isSelected ? 'text-brand-100' : 'text-slate-400 dark:text-slate-500'}`}>{MONTH_NAMES[d.getMonth()]}</div>
              </button>
            );
          })}
        </div>

        {listError && <p className="text-sm text-red-500 dark:text-red-400 mb-4">{listError}</p>}

        {bookings === null ? (
          <div className="animate-pulse space-y-2">
            <div className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
            <div className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
          </div>
        ) : bookings.length === 0 ? (
          <p className="text-sm text-slate-400 dark:text-slate-500 italic py-8 text-center">ยังไม่มีคิวในวันนี้</p>
        ) : (
          <ul className="space-y-2">
            {bookings.map(b => {
              const isCancelled = b.status === 'cancelled';
              return (
                <li
                  key={b.bookingCode}
                  className={`rounded-xl border p-4 ${isCancelled ? 'border-slate-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-900/30' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className={isCancelled ? 'opacity-60' : ''}>
                      <p className={`font-semibold text-slate-900 dark:text-white ${isCancelled ? 'line-through' : ''}`}>
                        {b.time} น. · {BARBER_NAMES[b.barberId] ?? b.barberId}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {SERVICE_NAMES[b.serviceId] ?? b.serviceId}
                        {b.slotCount > 1 && <span className="text-slate-400 dark:text-slate-500"> · {b.slotCount * 30} นาที</span>}
                        {b.requestedBarberId === 'any' && <span className="text-slate-400 dark:text-slate-500"> · ลูกค้าเลือก &quot;คนไหนก็ได้&quot;</span>}
                      </p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {b.name} · <a href={`tel:${b.phone}`} className="hover:underline">{b.phone}</a>
                      </p>
                      {b.note && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">หมายเหตุ: {b.note}</p>}
                      <p className="text-xs font-mono text-slate-400 dark:text-slate-500 mt-1">{b.bookingCode}</p>
                    </div>

                    {isCancelled ? (
                      <span className="shrink-0 text-xs font-medium text-red-500 dark:text-red-400">ยกเลิกแล้ว</span>
                    ) : (
                      <button
                        onClick={() => handleCancel(b.bookingCode)}
                        disabled={busyCode === b.bookingCode}
                        className={`shrink-0 px-4 py-2 rounded-xl text-sm font-medium text-red-500 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-900/20 transition ${busyCode === b.bookingCode ? 'opacity-60 cursor-not-allowed' : ''}`}
                      >
                        {busyCode === b.bookingCode ? 'กำลังยกเลิก...' : 'ยกเลิกคิว'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
