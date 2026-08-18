'use client';

import { useState } from 'react';
import { dateFromKey, fmtDate, money } from '@/lib/data';
import { createBooking } from '@/lib/api-client';

export default function ConfirmStep({ services, barbers, serviceId, barberId, dateKey, time, name, phone, note, onBack, onConfirmed }) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const service = services.find(s => s.id === serviceId);
  const barber = barbers.find(b => b.id === barberId);
  const dateObj = dateFromKey(dateKey);

  async function handleConfirm() {
    setSubmitting(true);
    setSubmitError(null);
    const result = await createBooking({ serviceId, barberId, dateKey, time, name, phone, note });
    setSubmitting(false);
    if (result.ok) { onConfirmed(result.data); return; }
    if (result.status === 409) setSubmitError('ช่วงเวลานี้เพิ่งถูกจองไปแล้ว กรุณาย้อนกลับไปเลือกวัน-เวลาใหม่');
    else if (result.status === 429) setSubmitError('เบอร์นี้มีคิวที่จองไว้ครบตามจำนวนที่กำหนดแล้ว กรุณายกเลิกคิวเดิมก่อนจองใหม่');
    else if (result.status === 400) setSubmitError('ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบและลองใหม่อีกครั้ง');
    else setSubmitError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
  }

  return (
    <div className="fade-in">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">ยืนยันการจอง</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">ตรวจสอบข้อมูลก่อนยืนยันการจองคิว</p>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden mb-6">
        <div className="flex justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/40"><span className="text-sm text-slate-500 dark:text-slate-400">บริการ</span><span className="text-sm font-medium">{service.icon} {service.name} ({service.duration} นาที)</span></div>
        <div className="flex justify-between px-4 py-3"><span className="text-sm text-slate-500 dark:text-slate-400">ช่างตัดผม</span><span className="text-sm font-medium">{barber.avatar} {barber.name}{barber.id === 'any' && <span className="text-slate-400 dark:text-slate-500"> (ระบบจะจัดช่างที่ว่างให้)</span>}</span></div>
        <div className="flex justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/40"><span className="text-sm text-slate-500 dark:text-slate-400">วัน-เวลา</span><span className="text-sm font-medium">{fmtDate(dateObj)} เวลา {time} น.</span></div>
        <div className="flex justify-between px-4 py-3"><span className="text-sm text-slate-500 dark:text-slate-400">ชื่อผู้จอง</span><span className="text-sm font-medium">{name}</span></div>
        <div className="flex justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/40"><span className="text-sm text-slate-500 dark:text-slate-400">เบอร์โทร</span><span className="text-sm font-medium">{phone}</span></div>
        {note && (
          <div className="flex justify-between px-4 py-3 gap-4"><span className="text-sm text-slate-500 dark:text-slate-400 shrink-0">หมายเหตุ</span><span className="text-sm font-medium text-right">{note}</span></div>
        )}
        <div className="flex justify-between px-4 py-3 bg-brand-50 dark:bg-brand-900/30"><span className="text-sm font-medium text-slate-700 dark:text-slate-200">ราคารวมทั้งหมด</span><span className="text-base font-bold text-brand-700 dark:text-brand-300">{money(service.price)} บาท</span></div>
      </div>

      <div className="flex justify-between">
        <button onClick={onBack} className="px-6 py-3 rounded-xl font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition">← แก้ไขข้อมูล</button>
        <button
          onClick={handleConfirm}
          disabled={submitting}
          className={`px-6 py-3 rounded-xl font-medium text-white bg-mint-500 hover:bg-mint-600 shadow-lg shadow-mint-500/30 transition ${submitting ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          {submitting ? 'กำลังบันทึก...' : '✓ ยืนยันการจอง'}
        </button>
      </div>
      {submitError && <p className="text-xs text-red-500 dark:text-red-400 mt-2 text-right">{submitError}</p>}
    </div>
  );
}
