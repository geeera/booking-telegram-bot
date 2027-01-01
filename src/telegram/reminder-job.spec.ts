import { expect, it, vi } from 'vitest';
import { BookingAssistant } from '../conversation/assistant';
import { demoShop } from '../domain/catalog';
import { MemoryBookingRepository } from '../storage/memory-booking-repository';
import { sendDueReminders } from './reminder-job';

it('keeps sending after one customer has blocked the bot', async () => {
  const bookings = new MemoryBookingRepository();
  const shared = { customerName: 'X', locale: 'en' as const, serviceId: 'cut', startsAt: 1000, endsAt: 2000 };
  await bookings.insert({ ...shared, userId: 1, barberId: 'olha' });
  await bookings.insert({ ...shared, userId: 2, barberId: 'taras' });
  const now = () => 0;
  const assistant = new BookingAssistant({ shop: demoShop, bookings, now, ownerIds: new Set() });
  const send = vi.fn().mockRejectedValueOnce(new Error('403: bot was blocked')).mockResolvedValue(undefined);
  const onError = vi.fn();

  const sent = await sendDueReminders({ assistant, bookings, now, leadTime: 5000, send, onError });

  expect(sent).toBe(1);
  expect(onError).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledTimes(2);
});
