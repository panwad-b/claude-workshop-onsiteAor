import { Suspense } from 'react';

import BookingLookup from '@/components/BookingLookup';

export const metadata = {
  title: 'ตรวจสอบ / ยกเลิกคิว | The Gentleman Barber',
  description: 'ตรวจสอบหรือยกเลิกคิวด้วยเลขที่การจองและเบอร์โทร 4 ตัวท้าย',
};

export default function LookupPage() {
  // BookingLookup reads the prefill from the query string, so it needs a
  // Suspense boundary above it.
  return (
    <Suspense fallback={null}>
      <BookingLookup />
    </Suspense>
  );
}
