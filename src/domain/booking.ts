import type { Locale } from './catalog';

export interface NewBooking {
  readonly userId: number;
  readonly customerName: string;
  /** Kept with the booking so the reminder speaks the customer's language. */
  readonly locale: Locale;
  readonly serviceId: string;
  readonly barberId: string;
  readonly startsAt: number;
  readonly endsAt: number;
}

export interface Booking extends NewBooking {
  readonly id: number;
}

export class SlotTakenError extends Error {
  override readonly name = 'SlotTakenError';
  constructor() {
    super('The requested time overlaps an existing booking');
  }
}

export interface BookingRepository {
  /** Bookings that overlap the half-open interval [from, to). */
  findInRange(from: number, to: number): Promise<readonly Booking[]>;
  findUpcomingByUser(userId: number, now: number): Promise<readonly Booking[]>;
  /** Checks for overlap and inserts atomically. Throws SlotTakenError on conflict. */
  insert(booking: NewBooking): Promise<Booking>;
  /** Returns false when the booking does not exist or belongs to someone else. */
  cancel(bookingId: number, userId: number): Promise<boolean>;
  /** Claims bookings whose reminder is due, so that each one is returned only once. */
  claimDueReminders(now: number, leadTime: number): Promise<readonly Booking[]>;
}

export const overlaps = (
  a: { startsAt: number; endsAt: number },
  b: { startsAt: number; endsAt: number },
): boolean => a.startsAt < b.endsAt && b.startsAt < a.endsAt;
