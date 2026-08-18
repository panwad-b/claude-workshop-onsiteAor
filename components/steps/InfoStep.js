'use client';

import { useState } from 'react';
import { dateFromKey, fmtDateShort, money } from '@/lib/data';

export default function InfoStep({ services, barbers, serviceId, barberId, dateKey, time, name, phone, note, onBack, onNext }) {
  const [nameValue, setNameValue] = useState(name);
  const [phoneValue, setPhoneValue] = useState(phone);
  const [noteValue, setNoteValue] = useState(note);
  const [errName, setErrName] = useState(false);
  const [errPhone, setErrPhone] = useState(false);

  const service = services.find(s => s.id === serviceId);
  const barber = barbers.find(b => b.id === barberId);
  const dateObj = dateFromKey(dateKey);

  function handleBack() {
    onBack({ name: nameValue, phone: phoneValue, note: noteValue });
  }

  function handleNext() {
    const trimmedName = nameValue.trim();
    const trimmedPhone = phoneValue.trim();
    const trimmedNote = noteValue.trim();
    let valid = true;

    if (!trimmedName) {
      setErrName(true);
      valid = false;
    } else {
      setErrName(false);
    }

    const phoneValid = /^0\d{9}$/.test(trimmedPhone);
    if (!phoneValid) {
      setErrPhone(true);
      valid = false;
    } else {
      setErrPhone(false);
    }

    if (!valid) return;

    onNext({ name: trimmedName, phone: trimmedPhone, note: trimmedNote });
  }

  return (
    <div className="fade-in grid md:grid-cols-5 gap-8">
      <div className="md:col-span-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">ข้อมูลผู้จอง</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">กรอกชื่อและเบอร์โทรเพื่อยืนยันการจอง</p>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">ชื่อ-นามสกุล <span className="text-red-500">*</span></label>
            <input
              type="text"
              value={nameValue}
              onChange={e => setNameValue(e.target.value)}
              placeholder="เช่น สมชาย ใจดี"
              className={`w-full px-4 py-2.5 rounded-xl border ${errName ? 'border-red-400' : 'border-slate-200 dark:border-slate-700'} bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 dark:ring-brand-900/40 outline-none transition`}
            />
            {errName && <p className="text-xs text-red-500 mt-1">กรุณากรอกชื่อ-นามสกุล</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">เบอร์โทรศัพท์ <span className="text-red-500">*</span></label>
            <input
              type="tel"
              value={phoneValue}
              onChange={e => setPhoneValue(e.target.value)}
              placeholder="เช่น 0812345678"
              maxLength={10}
              className={`w-full px-4 py-2.5 rounded-xl border ${errPhone ? 'border-red-400' : 'border-slate-200 dark:border-slate-700'} bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 dark:ring-brand-900/40 outline-none transition`}
            />
            {errPhone && <p className="text-xs text-red-500 mt-1">กรุณากรอกเบอร์โทร 10 หลักให้ถูกต้อง</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">หมายเหตุเพิ่มเติม <span className="text-slate-400 dark:text-slate-500">(ถ้ามี)</span></label>
            <textarea
              rows={3}
              value={noteValue}
              onChange={e => setNoteValue(e.target.value)}
              placeholder="เช่น แพ้สารเคมี, ทรงที่ต้องการเป็นพิเศษ"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 dark:ring-brand-900/40 outline-none transition resize-none"
            />
          </div>
        </div>

        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          ข้อมูลชื่อและเบอร์โทรของคุณจะถูกใช้เพื่อยืนยันการจองเท่านั้น และจะถูกลบออกจากระบบภายใน 90 วันหลังวันนัดหมาย
        </p>

        <div className="flex justify-between mt-8">
          <button onClick={handleBack} className="px-6 py-3 rounded-xl font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition">← ย้อนกลับ</button>
          <button onClick={handleNext} className="px-6 py-3 rounded-xl font-medium text-white bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20 transition">ถัดไป →</button>
        </div>
      </div>

      <div className="md:col-span-2">
        <div className="bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sticky top-4">
          <p className="text-xs font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">สรุปการจอง</p>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">บริการ</span><span className="font-medium text-slate-800 dark:text-slate-100">{service.icon} {service.name}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">ช่าง</span><span className="font-medium text-slate-800 dark:text-slate-100">{barber.name}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">วันที่</span><span className="font-medium text-slate-800 dark:text-slate-100">{fmtDateShort(dateObj)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">เวลา</span><span className="font-medium text-slate-800 dark:text-slate-100">{time} น.</span></div>
            <div className="h-px bg-slate-200 dark:bg-slate-700 my-2"></div>
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">ราคารวม</span><span className="font-semibold text-brand-700 dark:text-brand-300">{money(service.price)} บาท</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
