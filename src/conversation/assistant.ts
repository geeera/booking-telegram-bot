import { availableStarts, bookableDates, dayBounds } from '../domain/availability';
import { type Booking, type BookingRepository, SlotTakenError } from '../domain/booking';
import { type Barber, findBarber, findService, type Locale, type Service, type Shop } from '../domain/catalog';
import { formatMinute, type LocalDate, toInstant, toLocal } from '../domain/zoned-time';
import { type Action, decodeAction, encodeAction } from './action';
import { messages } from './messages';

export interface Button {
  readonly label: string;
  readonly payload: string;
}

/** Transport-neutral reply: the Telegram adapter and the browser demo both render it. */
export interface Reply {
  readonly text: string;
  readonly keyboard: readonly (readonly Button[])[];
}

export interface Customer {
  readonly id: number;
  readonly name: string;
  readonly locale: Locale;
}

export interface AssistantDeps {
  readonly shop: Shop;
  readonly bookings: BookingRepository;
  readonly now: () => number;
  readonly ownerIds: ReadonlySet<number>;
}

interface Selection {
  readonly service: Service;
  readonly barber: Barber;
}

const button = (label: string, action: Action): Button => ({ label, payload: encodeAction(action) });

function inRows<T>(items: readonly T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += perRow) rows.push(items.slice(index, index + perRow));
  return rows;
}

export class BookingAssistant {
  constructor(private readonly deps: AssistantDeps) {}

  menu({ name, locale }: Customer): Reply {
    const t = messages[locale];
    return {
      text: t.greeting(this.deps.shop.name, name),
      keyboard: [[button(t.book, { type: 'services' })], [button(t.myBookings, { type: 'mine' })]],
    };
  }

  async press(customer: Customer, payload: string): Promise<Reply> {
    const action = decodeAction(payload);
    if (!action) return this.outdated(customer);

    switch (action.type) {
      case 'menu':
        return this.menu(customer);
      case 'services':
        return this.chooseService(customer.locale);
      case 'mine':
        return this.listBookings(customer);
      case 'cancel':
        return this.cancelBooking(customer, action.bookingId);
      case 'barbers': {
        const service = findService(this.deps.shop, action.serviceId);
        return service ? this.chooseBarber(customer.locale, service) : this.outdated(customer);
      }
      case 'dates':
      case 'times':
      case 'review':
      case 'confirm': {
        const selection = this.resolveSelection(action.serviceId, action.barberId);
        if (!selection) return this.outdated(customer);
        if (action.type === 'dates') return this.chooseDate(customer.locale, selection);
        if (!bookableDates(this.deps.shop, selection.barber, this.deps.now()).includes(action.date)) {
          return this.outdated(customer);
        }
        if (action.type === 'times') return this.chooseTime(customer.locale, selection, action.date);
        return action.type === 'review'
          ? this.review(customer.locale, selection, action.date, action.minute)
          : this.confirm(customer, selection, action.date, action.minute);
      }
    }
  }

  async ownerSchedule(customer: Customer): Promise<Reply> {
    const t = messages[customer.locale];
    if (!this.deps.ownerIds.has(customer.id)) return { text: t.ownerOnly, keyboard: [] };

    const { shop } = this.deps;
    const date = toLocal(this.deps.now(), shop.timeZone).date;
    const { from, to } = dayBounds(shop, date);
    const bookings = await this.deps.bookings.findInRange(from, to);
    const label = this.formatDate(date, customer.locale);
    if (bookings.length === 0) return { text: t.ownerEmpty(label), keyboard: [] };
    const lines = bookings.map((booking) => `${this.describe(booking, customer.locale)}, ${booking.customerName}`);
    return { text: [t.ownerDay(label), ...lines].join('\n'), keyboard: [] };
  }

  reminder(booking: Booking): Reply {
    const { locale } = booking;
    return { text: `${messages[locale].reminder}\n${this.describe(booking, locale)}`, keyboard: [] };
  }

  private outdated(customer: Customer): Reply {
    return { ...this.menu(customer), text: messages[customer.locale].outdated };
  }

  private resolveSelection(serviceId: string, barberId: string): Selection | null {
    const service = findService(this.deps.shop, serviceId);
    const barber = findBarber(this.deps.shop, barberId);
    return service && barber?.serviceIds.includes(service.id) ? { service, barber } : null;
  }

  private chooseService(locale: Locale): Reply {
    const t = messages[locale];
    return {
      text: t.chooseService,
      keyboard: [
        ...this.deps.shop.services.map((service) => [
          button(`${service.name[locale]}, ${service.priceUah} ${t.currency}`, { type: 'barbers', serviceId: service.id }),
        ]),
        [button(t.back, { type: 'menu' })],
      ],
    };
  }

  private chooseBarber(locale: Locale, service: Service): Reply {
    const t = messages[locale];
    const barbers = this.deps.shop.barbers.filter((barber) => barber.serviceIds.includes(service.id));
    return {
      text: t.chooseBarber,
      keyboard: [
        barbers.map((barber) => button(barber.name[locale], { type: 'dates', serviceId: service.id, barberId: barber.id })),
        [button(t.back, { type: 'services' })],
      ],
    };
  }

  private chooseDate(locale: Locale, { service, barber }: Selection): Reply {
    const t = messages[locale];
    const buttons = bookableDates(this.deps.shop, barber, this.deps.now()).map((date) =>
      button(this.formatDate(date, locale), { type: 'times', serviceId: service.id, barberId: barber.id, date }),
    );
    return {
      text: t.chooseDate(barber.name[locale]),
      keyboard: [...inRows(buttons, 3), [button(t.back, { type: 'barbers', serviceId: service.id })]],
    };
  }

  private async chooseTime(locale: Locale, selection: Selection, date: LocalDate): Promise<Reply> {
    const t = messages[locale];
    const starts = await this.freeStarts(selection, date);
    const ids = { serviceId: selection.service.id, barberId: selection.barber.id };
    const label = this.formatDate(date, locale);
    const buttons = starts.map((minute) => button(formatMinute(minute), { type: 'review', ...ids, date, minute }));
    return {
      text: buttons.length > 0 ? t.chooseTime(label) : t.noTimes(label),
      keyboard: [...inRows(buttons, 4), [button(t.back, { type: 'dates', ...ids })]],
    };
  }

  private review(locale: Locale, { service, barber }: Selection, date: LocalDate, minute: number): Reply {
    const t = messages[locale];
    const ids = { serviceId: service.id, barberId: barber.id, date };
    return {
      text: [
        t.review,
        `${service.name[locale]}, ${t.minutes(service.durationMinutes)}`,
        `${barber.name[locale]}, ${this.formatDate(date, locale)}, ${formatMinute(minute)}`,
        `${service.priceUah} ${t.currency}`,
      ].join('\n'),
      keyboard: [
        [button(t.confirm, { type: 'confirm', ...ids, minute })],
        [button(t.back, { type: 'times', ...ids })],
      ],
    };
  }

  private async confirm(customer: Customer, selection: Selection, date: LocalDate, minute: number): Promise<Reply> {
    const t = messages[customer.locale];
    const { service, barber } = selection;
    const isFree = (await this.freeStarts(selection, date)).includes(minute);
    if (!isFree) return this.slotTaken(customer.locale, selection, date);

    const startsAt = toInstant(date, minute, this.deps.shop.timeZone);
    try {
      const booking = await this.deps.bookings.insert({
        userId: customer.id,
        customerName: customer.name,
        locale: customer.locale,
        serviceId: service.id,
        barberId: barber.id,
        startsAt,
        endsAt: startsAt + service.durationMinutes * 60_000,
      });
      return {
        text: `${t.confirmed}\n${this.describe(booking, customer.locale)}`,
        keyboard: [[button(t.myBookings, { type: 'mine' })], [button(t.book, { type: 'services' })]],
      };
    } catch (error) {
      // Another customer can win the slot between the check above and the insert.
      if (error instanceof SlotTakenError) return this.slotTaken(customer.locale, selection, date);
      throw error;
    }
  }

  private async slotTaken(locale: Locale, selection: Selection, date: LocalDate): Promise<Reply> {
    return { ...(await this.chooseTime(locale, selection, date)), text: messages[locale].slotTaken };
  }

  private async listBookings({ id, locale }: Customer, notice?: string): Promise<Reply> {
    const t = messages[locale];
    const bookings = await this.deps.bookings.findUpcomingByUser(id, this.deps.now());
    const summary =
      bookings.length > 0
        ? [t.upcoming, ...bookings.map((booking) => this.describe(booking, locale))]
        : [t.noBookings];
    return {
      text: [...(notice ? [notice] : []), ...summary].join('\n'),
      keyboard: [
        ...bookings.map((booking) => [
          button(t.cancel(this.formatWhen(booking.startsAt, locale)), { type: 'cancel', bookingId: booking.id }),
        ]),
        [button(t.back, { type: 'menu' })],
      ],
    };
  }

  private async cancelBooking(customer: Customer, bookingId: number): Promise<Reply> {
    const t = messages[customer.locale];
    const isCancelled = await this.deps.bookings.cancel(bookingId, customer.id);
    return this.listBookings(customer, isCancelled ? t.cancelled : t.cancelFailed);
  }

  private async freeStarts({ service, barber }: Selection, date: LocalDate): Promise<number[]> {
    const { shop, now } = this.deps;
    const { from, to } = dayBounds(shop, date);
    const bookings = await this.deps.bookings.findInRange(from, to);
    return availableStarts({ shop, barber, service, date, bookings, now: now() });
  }

  private describe(booking: Booking, locale: Locale): string {
    const service = findService(this.deps.shop, booking.serviceId)?.name[locale] ?? booking.serviceId;
    const barber = findBarber(this.deps.shop, booking.barberId)?.name[locale] ?? booking.barberId;
    return `${this.formatWhen(booking.startsAt, locale)}, ${service}, ${barber}`;
  }

  private formatWhen(instant: number, locale: Locale): string {
    const { date, minute } = toLocal(instant, this.deps.shop.timeZone);
    return `${this.formatDate(date, locale)} ${formatMinute(minute)}`;
  }

  private formatDate(date: LocalDate, locale: Locale): string {
    return new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', {
      timeZone: 'UTC',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(Date.parse(`${date}T00:00:00Z`));
  }
}
