import { type Booking, overlaps } from './booking';
import type { Barber, Service, Shop } from './catalog';
import { addDays, isoWeekday, type LocalDate, toInstant, toLocal } from './zoned-time';

export interface AvailabilityQuery {
  readonly shop: Shop;
  readonly barber: Barber;
  readonly service: Service;
  readonly date: LocalDate;
  readonly bookings: readonly Booking[];
  readonly now: number;
}

/** Free start times as minutes since local midnight. */
export function availableStarts(query: AvailabilityQuery): number[] {
  const { shop, barber, service, date, bookings, now } = query;
  if (!barber.workdays.includes(isoWeekday(date))) return [];

  const busy = bookings.filter((booking) => booking.barberId === barber.id);
  const starts: number[] = [];
  const lastStart = shop.closesAtMinute - service.durationMinutes;
  for (let minute = shop.opensAtMinute; minute <= lastStart; minute += shop.slotStepMinutes) {
    const startsAt = toInstant(date, minute, shop.timeZone);
    const candidate = { startsAt, endsAt: startsAt + service.durationMinutes * 60_000 };
    if (startsAt > now && !busy.some((booking) => overlaps(booking, candidate))) starts.push(minute);
  }
  return starts;
}

export function bookableDates(shop: Shop, barber: Barber, now: number): LocalDate[] {
  const today = toLocal(now, shop.timeZone).date;
  return Array.from({ length: shop.bookingHorizonDays }, (_, offset) => addDays(today, offset)).filter(
    (date) => barber.workdays.includes(isoWeekday(date)) && toInstant(date, shop.closesAtMinute, shop.timeZone) > now,
  );
}

export function dayBounds(shop: Shop, date: LocalDate): { from: number; to: number } {
  return {
    from: toInstant(date, 0, shop.timeZone),
    to: toInstant(addDays(date, 1), 0, shop.timeZone),
  };
}
