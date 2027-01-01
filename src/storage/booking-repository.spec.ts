import { describe, expect, it } from 'vitest';
import { type BookingRepository, type NewBooking, SlotTakenError } from '../domain/booking';
import { MemoryBookingRepository } from './memory-booking-repository';
import { SqliteBookingRepository } from './sqlite-booking-repository';

const draft = (overrides: Partial<NewBooking> = {}): NewBooking => ({
  userId: 1, customerName: 'Anna', locale: 'en', serviceId: 'cut', barberId: 'olha', startsAt: 1000, endsAt: 2000, ...overrides,
});

const implementations: [string, () => BookingRepository][] = [
  ['memory', () => new MemoryBookingRepository()],
  ['sqlite', () => new SqliteBookingRepository(':memory:')],
];

describe.each(implementations)('%s booking repository', (_name, create) => {
  it('rejects overlapping bookings for the same barber', async () => {
    const repository = create();
    await repository.insert(draft());
    await expect(repository.insert(draft({ startsAt: 1500, endsAt: 2500 }))).rejects.toThrow(SlotTakenError);
  });

  it('accepts back-to-back bookings and other barbers', async () => {
    const repository = create();
    await repository.insert(draft());
    await repository.insert(draft({ startsAt: 2000, endsAt: 3000 }));
    await repository.insert(draft({ barberId: 'taras' }));
    expect(await repository.findInRange(0, 5000)).toHaveLength(3);
  });

  it('cancels only for the booking owner', async () => {
    const repository = create();
    const { id } = await repository.insert(draft());
    expect(await repository.cancel(id, 2)).toBe(false);
    expect(await repository.cancel(id, 1)).toBe(true);
    expect(await repository.cancel(id, 1)).toBe(false);
  });

  it('hands out each due reminder once', async () => {
    const repository = create();
    await repository.insert(draft());
    await repository.insert(draft({ startsAt: 9000, endsAt: 9500 }));
    expect(await repository.claimDueReminders(500, 1000)).toHaveLength(1);
    expect(await repository.claimDueReminders(500, 1000)).toHaveLength(0);
  });
});
