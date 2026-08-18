'use client';

import { useEffect, useState } from 'react';
import ThemeToggle from '@/components/ThemeToggle';
import Stepper from '@/components/Stepper';
import ServiceStep from '@/components/steps/ServiceStep';
import DateTimeStep from '@/components/steps/DateTimeStep';
import InfoStep from '@/components/steps/InfoStep';
import ConfirmStep from '@/components/steps/ConfirmStep';
import SuccessStep from '@/components/steps/SuccessStep';
import { fetchServices, fetchBarbers, fetchDates } from '@/lib/api-client';

const INITIAL_STATE = {
  step: 1,
  serviceId: null,
  barberId: 'any',
  dateKey: null,
  time: null,
  name: '',
  phone: '',
  note: '',
  bookingCode: null,
  // Filled in from the API response: with 'any' the server picks the barber, so
  // the customer only learns who they got after confirming.
  assignedBarberId: null,
};

function scrollTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export default function BookingFlow() {
  const [state, setState] = useState(INITIAL_STATE);
  const [catalog, setCatalog] = useState(null); // { services, barbers, dateKeys, today } | null while loading
  const [catalogError, setCatalogError] = useState(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchServices(), fetchBarbers(), fetchDates()])
      .then(([services, barbers, { dateKeys, today }]) => {
        if (!cancelled) setCatalog({ services, barbers, dateKeys, today });
      })
      .catch(err => { if (!cancelled) setCatalogError(err); });
    return () => { cancelled = true; };
  }, [retryTick]);

  function goStep(n, extra) {
    setState(prev => ({ ...prev, ...extra, step: n }));
    scrollTop();
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10">
      <header className="flex items-center gap-3 mb-8">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-600 to-mint-500 flex items-center justify-center text-white text-xl shadow-lg shadow-brand-600/20">
          ✂️
        </div>
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">The Gentleman Barber</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">ระบบจองคิวออนไลน์</p>
        </div>
        <ThemeToggle />
      </header>

      {catalog && state.step <= 4 && <Stepper step={state.step} />}

      <main className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-5 sm:p-8 min-h-[420px]">
        {catalogError ? (
          <div className="fade-in flex flex-col items-center justify-center text-center h-full py-16">
            <p className="text-slate-600 dark:text-slate-300 mb-4">โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</p>
            <button
              onClick={() => {
                setCatalogError(null);
                setRetryTick(t => t + 1);
              }}
              className="px-6 py-3 rounded-xl font-medium text-white bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-600/20 transition"
            >
              ลองใหม่
            </button>
          </div>
        ) : !catalog ? (
          <div className="animate-pulse space-y-3">
            <div className="h-6 w-40 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-4 w-64 bg-slate-200 dark:bg-slate-700 rounded mb-4"></div>
            <div className="grid sm:grid-cols-2 gap-3 mb-8">
              <div className="h-20 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
              <div className="h-20 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
              <div className="h-20 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
              <div className="h-20 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
            </div>
            <div className="h-6 w-40 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-4 w-64 bg-slate-200 dark:bg-slate-700 rounded mb-4"></div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
              <div className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
            </div>
          </div>
        ) : (
          <>
            {state.step === 1 && (
              <ServiceStep
                services={catalog.services}
                barbers={catalog.barbers}
                serviceId={state.serviceId}
                barberId={state.barberId}
                // A time chosen for one service or barber may not be available
                // for another, so both selections clear it.
                onSelectService={id => setState(prev => ({ ...prev, serviceId: id, time: null }))}
                onSelectBarber={id => setState(prev => ({ ...prev, barberId: id, time: null }))}
                onNext={() => state.serviceId && goStep(2)}
              />
            )}

            {state.step === 2 && (
              <DateTimeStep
                dateKeys={catalog.dateKeys}
                dateKey={state.dateKey}
                time={state.time}
                barberId={state.barberId}
                serviceId={state.serviceId}
                onSelectDate={key => setState(prev => ({ ...prev, dateKey: key, time: null }))}
                onSelectTime={time => setState(prev => ({ ...prev, time }))}
                onBack={() => goStep(1)}
                onNext={() => state.dateKey && state.time && goStep(3)}
              />
            )}

            {state.step === 3 && (
              <InfoStep
                services={catalog.services}
                barbers={catalog.barbers}
                serviceId={state.serviceId}
                barberId={state.barberId}
                dateKey={state.dateKey}
                time={state.time}
                name={state.name}
                phone={state.phone}
                note={state.note}
                onBack={fields => goStep(2, fields)}
                onNext={fields => goStep(4, fields)}
              />
            )}

            {state.step === 4 && (
              <ConfirmStep
                services={catalog.services}
                barbers={catalog.barbers}
                serviceId={state.serviceId}
                barberId={state.barberId}
                dateKey={state.dateKey}
                time={state.time}
                name={state.name}
                phone={state.phone}
                note={state.note}
                onBack={() => goStep(3)}
                onConfirmed={booking => goStep(5, {
                  bookingCode: booking.bookingCode,
                  assignedBarberId: booking.barberId,
                })}
              />
            )}

            {state.step === 5 && (
              <SuccessStep
                services={catalog.services}
                barbers={catalog.barbers}
                serviceId={state.serviceId}
                requestedBarberId={state.barberId}
                assignedBarberId={state.assignedBarberId}
                dateKey={state.dateKey}
                time={state.time}
                phone={state.phone}
                bookingCode={state.bookingCode}
                onReset={() => goStep(1, {
                  serviceId: null,
                  barberId: 'any',
                  dateKey: null,
                  time: null,
                  name: '',
                  phone: '',
                  note: '',
                  bookingCode: null,
                  assignedBarberId: null,
                })}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
