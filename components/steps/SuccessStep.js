import Link from 'next/link';
import { dateFromKey, fmtDate } from '@/lib/data';

export default function SuccessStep({
  services,
  barbers,
  serviceId,
  requestedBarberId,
  assignedBarberId,
  dateKey,
  time,
  phone,
  bookingCode,
  onReset,
}) {
  const service = services.find(s => s.id === serviceId);
  const dateObj = dateFromKey(dateKey);
  // Only worth showing when the customer did not pick the barber themselves —
  // otherwise it just repeats what they already chose.
  const assignedBarber = requestedBarberId === 'any'
    ? barbers.find(b => b.id === assignedBarberId)
    : null;
  const phone4 = String(phone ?? '').slice(-4);

  return (
    <div className="fade-in text-center py-6">
      <div className="w-20 h-20 rounded-full bg-mint-50 dark:bg-mint-900/20 flex items-center justify-center mx-auto mb-5 pop-in">
        <span className="text-4xl text-mint-500">✓</span>
      </div>
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">จองคิวสำเร็จ!</h2>
      <p className="text-slate-500 dark:text-slate-400 mb-6">
        ขอบคุณที่ใช้บริการ {service.icon} {service.name}
        <br />
        วันที่ {fmtDate(dateObj)} เวลา {time} น.
      </p>

      {assignedBarber && (
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
          ช่างที่ได้รับมอบหมาย:{' '}
          <span className="font-medium text-slate-900 dark:text-white">
            {assignedBarber.avatar} {assignedBarber.name}
          </span>
        </p>
      )}

      <div className="inline-block px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 mb-6">
        <span className="text-xs text-slate-400 dark:text-slate-500">เลขที่การจอง</span>
        <p className="text-lg font-mono font-semibold text-brand-700 dark:text-brand-300">{bookingCode}</p>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 mb-8 max-w-sm mx-auto">
        เก็บเลขที่การจองนี้ไว้ ใช้ร่วมกับเบอร์โทร 4 ตัวท้ายเพื่อตรวจสอบหรือยกเลิกคิว
      </p>

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <button
          onClick={onReset}
          className="px-6 py-3 rounded-xl font-medium text-white bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20 transition"
        >
          จองคิวใหม่
        </button>
        <Link
          href={`/lookup?code=${encodeURIComponent(bookingCode)}&phone4=${encodeURIComponent(phone4)}`}
          className="px-6 py-3 rounded-xl font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
        >
          ดู / ยกเลิกคิวนี้
        </Link>
      </div>
    </div>
  );
}
