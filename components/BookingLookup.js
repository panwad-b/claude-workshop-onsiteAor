'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';

import ShopHeader from '@/components/ShopHeader';
import { cancelBooking, lookupBooking } from '@/lib/api-client';
import { dateFromKey, fmtDate, money } from '@/lib/data';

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

const inputClass =
  'w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 dark:ring-brand-900/40 outline-none transition';

export default function BookingLookup() {
  const params = useSearchParams();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [phone4, setPhone4] = useState(params.get('phone4') ?? '');
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  async function handleLookup(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setBooking(null);
    setConfirmingCancel(false);

    const result = await lookupBooking(code.trim().toUpperCase(), phone4.trim());
    setBusy(false);

    if (result.ok) { setBooking(result.data); return; }
    // A wrong code and a wrong phone suffix are answered identically by the API,
    // so there is only one message to show here.
    if (result.status === 404) setError('ไม่พบคิวที่ตรงกับเลขที่การจองและเบอร์โทร 4 ตัวท้ายนี้');
    else if (result.status === 0) setError('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    else setError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
  }

  async function handleCancel() {
    setBusy(true);
    setError(null);

    const result = await cancelBooking(booking.bookingCode, phone4.trim());
    setBusy(false);
    setConfirmingCancel(false);

    if (result.ok) { setBooking(result.data); return; }
    if (result.data?.error === 'too_late') setError('คิวนี้ถึงเวลานัดหมายแล้ว ไม่สามารถยกเลิกได้ กรุณาติดต่อร้านโดยตรง');
    else if (result.data?.error === 'already_cancelled') setError('คิวนี้ถูกยกเลิกไปแล้ว');
    else if (result.status === 404) setError('ไม่พบคิวนี้');
    else setError('ยกเลิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-6 sm:py-10">
      <ShopHeader subtitle="ตรวจสอบ / ยกเลิกคิว" />

      <main className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-5 sm:p-8">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">ตรวจสอบคิวของคุณ</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
          กรอกเลขที่การจองและเบอร์โทร 4 ตัวท้ายที่ใช้จอง
        </p>

        <form onSubmit={handleLookup} className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">เลขที่การจอง</label>
            <input
              type="text"
              value={code}
              onChange={e => setCode(e.target.value)}
              placeholder="เช่น BK-1A2B3C"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">เบอร์โทร 4 ตัวท้าย</label>
            <input
              type="tel"
              value={phone4}
              onChange={e => setPhone4(e.target.value)}
              maxLength={4}
              placeholder="เช่น 5678"
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={busy || !code.trim() || phone4.trim().length !== 4}
            className={`w-full px-6 py-3 rounded-xl font-medium text-white transition ${
              busy || !code.trim() || phone4.trim().length !== 4
                ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed'
                : 'bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20'
            }`}
          >
            {busy ? 'กำลังค้นหา...' : 'ค้นหาคิว'}
          </button>
        </form>

        {error && (
          <p className="text-sm text-red-500 dark:text-red-400 mb-4">{error}</p>
        )}

        {booking && (
          <div className="fade-in rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden">
            <div className="flex justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-sm text-slate-500 dark:text-slate-400">สถานะ</span>
              <span className={`text-sm font-medium ${booking.status === 'cancelled' ? 'text-red-500 dark:text-red-400' : 'text-mint-600 dark:text-mint-400'}`}>
                {booking.status === 'cancelled' ? 'ยกเลิกแล้ว' : 'ยืนยันแล้ว'}
              </span>
            </div>
            <div className="flex justify-between px-4 py-3">
              <span className="text-sm text-slate-500 dark:text-slate-400">บริการ</span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{SERVICE_NAMES[booking.serviceId] ?? booking.serviceId}</span>
            </div>
            <div className="flex justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-sm text-slate-500 dark:text-slate-400">ช่างตัดผม</span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{BARBER_NAMES[booking.barberId] ?? booking.barberId}</span>
            </div>
            <div className="flex justify-between px-4 py-3">
              <span className="text-sm text-slate-500 dark:text-slate-400">วัน-เวลา</span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {fmtDate(dateFromKey(booking.dateKey))} เวลา {booking.time} น.
              </span>
            </div>
            <div className="flex justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-sm text-slate-500 dark:text-slate-400">ชื่อผู้จอง</span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{booking.name}</span>
            </div>

            {booking.status === 'confirmed' && (
              <div className="px-4 py-4">
                {confirmingCancel ? (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      ยืนยันยกเลิกคิวนี้? ช่วงเวลานี้จะถูกปล่อยให้ลูกค้าคนอื่นจองได้ทันที
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={handleCancel}
                        disabled={busy}
                        className={`px-5 py-2.5 rounded-xl font-medium text-white bg-red-500 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 transition ${busy ? 'opacity-60 cursor-not-allowed' : ''}`}
                      >
                        {busy ? 'กำลังยกเลิก...' : 'ยืนยันยกเลิก'}
                      </button>
                      <button
                        onClick={() => setConfirmingCancel(false)}
                        className="px-5 py-2.5 rounded-xl font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                      >
                        เก็บคิวไว้
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmingCancel(true)}
                    className="text-sm font-medium text-red-500 dark:text-red-400 hover:underline"
                  >
                    ยกเลิกคิวนี้
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-6">
        ราคาบริการเริ่มต้น {money(150)} บาท · เวลาทำการ 10:00–18:00 น.
      </p>
    </div>
  );
}
