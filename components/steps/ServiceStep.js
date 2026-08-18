import { money } from '@/lib/data';

export default function ServiceStep({ services, barbers, serviceId, barberId, onSelectService, onSelectBarber, onNext }) {
  return (
    <div className="fade-in">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">เลือกบริการ</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">เลือกบริการที่ต้องการ</p>
      <div className="grid sm:grid-cols-2 gap-3 mb-8">
        {services.map(s => (
          <button
            key={s.id}
            onClick={() => onSelectService(s.id)}
            className={`text-left p-4 rounded-xl border-2 transition ${serviceId === s.id ? 'border-brand-600 bg-brand-50 dark:bg-brand-900/30' : 'border-slate-200 dark:border-slate-700 hover:border-brand-300'}`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{s.icon}</span>
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{s.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{s.desc}</p>
                </div>
              </div>
              {serviceId === s.id && <span className="text-brand-600 dark:text-brand-400">●</span>}
            </div>
            <div className="flex items-center gap-3 mt-3 text-sm">
              <span className="font-semibold text-brand-700 dark:text-brand-300">{money(s.price)} บาท</span>
              <span className="text-slate-400 dark:text-slate-500">•</span>
              <span className="text-slate-500 dark:text-slate-400">{s.duration} นาที</span>
            </div>
          </button>
        ))}
      </div>

      <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">เลือกช่างตัดผม</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">เลือกช่างที่คุณต้องการ หรือให้ทางร้านจัดให้</p>
      <div className="grid sm:grid-cols-2 gap-3 mb-8">
        {barbers.map(b => (
          <button
            key={b.id}
            onClick={() => onSelectBarber(b.id)}
            className={`text-left p-4 rounded-xl border-2 transition flex items-center gap-3 ${barberId === b.id ? 'border-mint-500 bg-mint-50/60 dark:bg-mint-900/20' : 'border-slate-200 dark:border-slate-700 hover:border-mint-300'}`}
          >
            <span className="text-2xl">{b.avatar}</span>
            <div className="flex-1">
              <p className="font-medium text-slate-900 dark:text-white">{b.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{b.desc}</p>
            </div>
            {b.rating && <span className="text-xs text-amber-500 font-medium whitespace-nowrap">★ {b.rating}</span>}
          </button>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          disabled={!serviceId}
          onClick={onNext}
          className={`px-6 py-3 rounded-xl font-medium text-white transition ${!serviceId ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed' : 'bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20'}`}
        >
          ถัดไป →
        </button>
      </div>
    </div>
  );
}
