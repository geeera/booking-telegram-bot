import { DatabaseSync, type SQLOutputValue } from 'node:sqlite';
import { z } from 'zod';
import { type Booking, type BookingRepository, type NewBooking, SlotTakenError } from '../domain/booking';

const rowSchema = z.object({
  id: z.number(),
  userId: z.number(),
  customerName: z.string(),
  locale: z.enum(['en', 'uk']),
  serviceId: z.string(),
  barberId: z.string(),
  startsAt: z.number(),
  endsAt: z.number(),
});

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    locale TEXT NOT NULL,
    service_id TEXT NOT NULL,
    barber_id TEXT NOT NULL,
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL CHECK (ends_at > starts_at),
    reminded INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE INDEX IF NOT EXISTS bookings_barber_time ON bookings (barber_id, starts_at);
  CREATE INDEX IF NOT EXISTS bookings_user_time ON bookings (user_id, starts_at);
`;

const COLUMNS = `id, user_id AS userId, customer_name AS customerName, locale, service_id AS serviceId,
  barber_id AS barberId, starts_at AS startsAt, ends_at AS endsAt`;

export class SqliteBookingRepository implements BookingRepository {
  private readonly database: DatabaseSync;

  constructor(path: string) {
    this.database = new DatabaseSync(path);
    this.database.exec(SCHEMA);
  }

  async findInRange(from: number, to: number): Promise<readonly Booking[]> {
    return this.parse(
      this.database
        .prepare(`SELECT ${COLUMNS} FROM bookings WHERE starts_at < ? AND ends_at > ? ORDER BY starts_at`)
        .all(to, from),
    );
  }

  async findUpcomingByUser(userId: number, now: number): Promise<readonly Booking[]> {
    return this.parse(
      this.database
        .prepare(`SELECT ${COLUMNS} FROM bookings WHERE user_id = ? AND starts_at > ? ORDER BY starts_at`)
        .all(userId, now),
    );
  }

  /** One conditional INSERT, so the overlap check and the write cannot be separated by another writer. */
  async insert(booking: NewBooking): Promise<Booking> {
    const { userId, customerName, locale, serviceId, barberId, startsAt, endsAt } = booking;
    const result = this.database
      .prepare(
        `INSERT INTO bookings (user_id, customer_name, locale, service_id, barber_id, starts_at, ends_at)
         SELECT ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE barber_id = ? AND starts_at < ? AND ends_at > ?)`,
      )
      .run(userId, customerName, locale, serviceId, barberId, startsAt, endsAt, barberId, endsAt, startsAt);
    if (result.changes === 0) throw new SlotTakenError();
    return { ...booking, id: Number(result.lastInsertRowid) };
  }

  async cancel(bookingId: number, userId: number): Promise<boolean> {
    const result = this.database.prepare('DELETE FROM bookings WHERE id = ? AND user_id = ?').run(bookingId, userId);
    return result.changes > 0;
  }

  async claimDueReminders(now: number, leadTime: number): Promise<readonly Booking[]> {
    return this.parse(
      this.database
        .prepare(
          `UPDATE bookings SET reminded = 1
           WHERE reminded = 0 AND starts_at > ? AND starts_at <= ? RETURNING ${COLUMNS}`,
        )
        .all(now, now + leadTime),
    );
  }

  close(): void {
    this.database.close();
  }

  private parse(rows: Record<string, SQLOutputValue>[]): Booking[] {
    return rows.map((row) => rowSchema.parse(row));
  }
}
