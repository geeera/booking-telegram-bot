import { type Booking, type BookingRepository, type NewBooking, overlaps, SlotTakenError } from '../domain/booking';

const byStart = (a: Booking, b: Booking): number => a.startsAt - b.startsAt;

export class MemoryBookingRepository implements BookingRepository {
  private bookings: Booking[] = [];
  private readonly reminded = new Set<number>();
  private nextId = 1;

  async findInRange(from: number, to: number): Promise<readonly Booking[]> {
    return this.bookings.filter((booking) => overlaps(booking, { startsAt: from, endsAt: to })).sort(byStart);
  }

  async findUpcomingByUser(userId: number, now: number): Promise<readonly Booking[]> {
    return this.bookings.filter((booking) => booking.userId === userId && booking.startsAt > now).sort(byStart);
  }

  async insert(candidate: NewBooking): Promise<Booking> {
    const isTaken = this.bookings.some(
      (booking) => booking.barberId === candidate.barberId && overlaps(booking, candidate),
    );
    if (isTaken) throw new SlotTakenError();
    const booking = { ...candidate, id: this.nextId };
    this.nextId += 1;
    this.bookings.push(booking);
    return booking;
  }

  async cancel(bookingId: number, userId: number): Promise<boolean> {
    const before = this.bookings.length;
    this.bookings = this.bookings.filter((booking) => booking.id !== bookingId || booking.userId !== userId);
    return this.bookings.length < before;
  }

  async claimDueReminders(now: number, leadTime: number): Promise<readonly Booking[]> {
    const due = this.bookings.filter(
      ({ id, startsAt }) => startsAt > now && startsAt <= now + leadTime && !this.reminded.has(id),
    );
    for (const { id } of due) this.reminded.add(id);
    return due.sort(byStart);
  }
}
