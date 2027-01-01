import { describe, expect, it } from 'vitest';
import { availableStarts, bookableDates } from './availability';
import { demoShop, findBarber, findService } from './catalog';
import { toInstant, toLocal } from './zoned-time';

const zone = demoShop.timeZone;
const olha = findBarber(demoShop, 'olha')!;
const cut = findService(demoShop, 'cut')!;
const combo = findService(demoShop, 'combo')!;
const monday = '2027-01-04';
const beforeOpening = toInstant(monday, 8 * 60, zone);

const booking = (startMinute: number, endMinute: number, barberId = 'olha') => ({
  id: 1,
  userId: 1,
  customerName: 'Test',
  locale: 'en' as const,
  serviceId: 'cut',
  barberId,
  startsAt: toInstant(monday, startMinute, zone),
  endsAt: toInstant(monday, endMinute, zone),
});

describe('availableStarts', () => {
  it('never offers a visit that would end after closing time', () => {
    const starts = availableStarts({ shop: demoShop, barber: olha, service: combo, date: monday, bookings: [], now: beforeOpening });
    expect(starts.at(-1)).toBe(17 * 60 + 30);
  });

  it('hides every start that would overlap an existing booking', () => {
    const starts = availableStarts({
      shop: demoShop, barber: olha, service: cut, date: monday, bookings: [booking(12 * 60, 13 * 60)], now: beforeOpening,
    });
    expect(starts).toContain(11 * 60);
    expect(starts).not.toContain(11 * 60 + 30);
    expect(starts).not.toContain(12 * 60 + 30);
    expect(starts).toContain(13 * 60);
  });

  it('ignores bookings of other barbers', () => {
    const starts = availableStarts({
      shop: demoShop, barber: olha, service: cut, date: monday, bookings: [booking(12 * 60, 13 * 60, 'marko')], now: beforeOpening,
    });
    expect(starts).toContain(12 * 60);
  });

  it('hides times that have already passed', () => {
    const now = toInstant(monday, 15 * 60, zone);
    const starts = availableStarts({ shop: demoShop, barber: olha, service: cut, date: monday, bookings: [], now });
    expect(starts[0]).toBe(15 * 60 + 30);
  });

  it('returns nothing on a day off', () => {
    const sunday = '2027-01-03';
    expect(availableStarts({ shop: demoShop, barber: olha, service: cut, date: sunday, bookings: [], now: 0 })).toEqual([]);
    expect(bookableDates(demoShop, olha, beforeOpening)).not.toContain('2027-01-10');
  });
});

it('stops offering today once the shop has closed', () => {
  const afterClosing = toInstant(monday, demoShop.closesAtMinute, zone);
  expect(bookableDates(demoShop, olha, afterClosing)[0]).toBe('2027-01-05');
});

describe('zoned time', () => {
  it.each(['2027-01-04', '2027-07-05', '2027-03-28', '2027-10-31'])('round-trips 10:00 in Kyiv on %s', (date) => {
    expect(toLocal(toInstant(date, 600, zone), zone)).toEqual({ date, minute: 600 });
  });
});
