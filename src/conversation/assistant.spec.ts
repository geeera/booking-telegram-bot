import { beforeEach, describe, expect, it } from 'vitest';
import type { BookingRepository } from '../domain/booking';
import { demoShop } from '../domain/catalog';
import { toInstant } from '../domain/zoned-time';
import { MemoryBookingRepository } from '../storage/memory-booking-repository';
import { MAX_PAYLOAD_BYTES } from './action';
import { BookingAssistant, type Customer, type Reply } from './assistant';

const now = toInstant('2027-01-04', 9 * 60, demoShop.timeZone);
const anna: Customer = { id: 1, name: 'Anna', locale: 'en' };
const petro: Customer = { id: 2, name: 'Petro', locale: 'uk' };
const CONFIRM = 'confirm|cut|olha|2027-01-04|720';

let bookings: BookingRepository;
let assistant: BookingAssistant;

const payloads = (reply: Reply): string[] => reply.keyboard.flat().map(({ payload }) => payload);

beforeEach(() => {
  bookings = new MemoryBookingRepository();
  assistant = new BookingAssistant({ shop: demoShop, bookings, now: () => now, ownerIds: new Set([petro.id]) });
});

describe('BookingAssistant', () => {
  it('books a visit by following the first button of every step', async () => {
    let reply = assistant.menu(anna);
    for (let step = 0; step < 6; step += 1) reply = await assistant.press(anna, payloads(reply)[0]!);
    expect(reply.text).toContain('Booked');
    expect(await bookings.findUpcomingByUser(anna.id, now)).toHaveLength(1);
  });

  it('keeps every reachable payload within the Telegram limit', async () => {
    const queue = payloads(assistant.menu(anna));
    const seen = new Set(queue);
    while (queue.length > 0) {
      const payload = queue.pop()!;
      expect(new TextEncoder().encode(payload).length).toBeLessThanOrEqual(MAX_PAYLOAD_BYTES);
      if (payload.startsWith('review') || payload.startsWith('confirm')) continue;
      for (const next of payloads(await assistant.press(anna, payload))) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBeGreaterThan(100);
  });

  it('offers other times when the slot was taken first', async () => {
    await assistant.press(anna, CONFIRM);
    const reply = await assistant.press(petro, CONFIRM);
    expect(reply.text).toContain('щойно зайняли');
    expect(payloads(reply)).not.toContain('review|cut|olha|2027-01-04|720');
    expect(await bookings.findUpcomingByUser(petro.id, now)).toHaveLength(0);
  });

  it('lets only one of two simultaneous confirmations through', async () => {
    await Promise.all([assistant.press(anna, CONFIRM), assistant.press(petro, CONFIRM)]);
    expect(await bookings.findInRange(0, Number.MAX_SAFE_INTEGER)).toHaveLength(1);
  });

  it('does not let a customer cancel someone else\'s booking', async () => {
    await assistant.press(anna, CONFIRM);
    const reply = await assistant.press(petro, 'cancel|1');
    expect(reply.text).toContain('вже немає');
    expect(await bookings.findUpcomingByUser(anna.id, now)).toHaveLength(1);
  });

  it.each([
    'garbage',
    'confirm|cut|olha|2027-01-04|9999999',
    'confirm|cut|olha|2027-02-31|720',
    'confirm|shave|olha|2027-01-04|720',
    'confirm|cut|olha|2028-01-04|720',
    'cancel|-1',
    'menu|extra',
  ])('falls back to the menu for the forged payload %s', async (payload) => {
    expect((await assistant.press(anna, payload)).text).toContain('out of date');
  });

  it('refuses a forged start time outside the slot grid', async () => {
    const reply = await assistant.press(anna, 'confirm|cut|olha|2027-01-04|721');
    expect(reply.text).toContain('Someone took that time');
  });

  it('shows the schedule to owners only', async () => {
    await assistant.press(anna, CONFIRM);
    expect((await assistant.ownerSchedule(anna)).text).toContain('for the shop owner');
    expect((await assistant.ownerSchedule(petro)).text).toContain('Anna');
  });
});
