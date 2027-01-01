import { encodeAction } from '../../src/conversation/action';
import { BookingAssistant, type Customer, type Reply } from '../../src/conversation/assistant';
import { availableStarts, bookableDates, dayBounds } from '../../src/domain/availability';
import { type Barber, demoShop, findService } from '../../src/domain/catalog';
import { formatMinute, type LocalDate, toLocal } from '../../src/domain/zoned-time';
import { MemoryBookingRepository } from '../../src/storage/memory-booking-repository';

const PASSERS_BY = ['Ivan', 'Sofiia', 'Dmytro', 'Maks', 'Yurii', 'Daryna', 'Roman', 'Nazar', 'Lev', 'Artem'];
const customers = {
  anna: { id: 1, name: 'Anna', locale: 'en' },
  petro: { id: 2, name: 'Петро', locale: 'uk' },
} as const satisfies Record<string, Customer>;

const bookings = new MemoryBookingRepository();
const assistant = new BookingAssistant({
  shop: demoShop,
  bookings,
  now: Date.now,
  ownerIds: new Set(Object.values(customers).map(({ id }) => id)),
});

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element;
}

const chat = requireElement('chat');
const schedule = requireElement('schedule');
const boardTitle = requireElement('board-title');
const status = requireElement('status');

const allDates = [...new Set(demoShop.barbers.flatMap((barber) => bookableDates(demoShop, barber, Date.now())))].sort();
const shopNow = toLocal(Date.now(), demoShop.timeZone);
const isTodayAlmostOver = allDates[0] === shopNow.date && shopNow.minute > demoShop.closesAtMinute - 180;
let dateIndex = isTodayAlmostOver ? 1 : 0;
let customer: Customer = customers.anna;
let nextPasserBy = 0;

const currentDate = (): LocalDate => allDates[dateIndex] ?? allDates[0]!;

function element(tag: string, className: string, text = ''): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function addBubble(text: string, isMine = false): HTMLElement {
  const bubble = element('div', isMine ? 'bubble mine' : 'bubble', text);
  chat.append(bubble);
  return bubble;
}

function showReply(reply: Reply, target = { bubble: addBubble(''), keys: element('div', 'keys') }): void {
  target.bubble.textContent = reply.text;
  target.keys.replaceChildren(
    ...reply.keyboard.map((row) => {
      const line = document.createElement('div');
      for (const { label, payload } of row) {
        const button = element('button', '', label);
        button.addEventListener('click', () => void press(payload, target));
        line.append(button);
      }
      return line;
    }),
  );
  if (!target.keys.isConnected) chat.append(target.keys);
  chat.scrollTop = chat.scrollHeight;
}

async function press(payload: string, target: { bubble: HTMLElement; keys: HTMLElement }): Promise<void> {
  const reply = await assistant.press(customer, payload);
  showReply(reply, target);
  const [type, , , date] = payload.split('|');
  if (date && allDates.includes(date)) dateIndex = allDates.indexOf(date);
  if (type === 'confirm' || type === 'cancel' || date) await renderSchedule();
}

const gridRow = (minute: number): number => (minute - demoShop.opensAtMinute) / demoShop.slotStepMinutes + 2;

async function renderSchedule(): Promise<void> {
  const date = currentDate();
  const { from, to } = dayBounds(demoShop, date);
  const visits = await bookings.findInRange(from, to);
  boardTitle.textContent = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

  const existing = new Map([...schedule.querySelectorAll<HTMLElement>('.visit')].map((node) => [node.dataset.id, node]));
  const nodes: HTMLElement[] = [];
  for (let minute = demoShop.opensAtMinute; minute < demoShop.closesAtMinute; minute += 60) {
    const hour = element('div', 'hour', formatMinute(minute));
    const line = element('div', 'line');
    hour.style.gridRow = line.style.gridRow = String(gridRow(minute));
    nodes.push(hour, line);
  }
  demoShop.barbers.forEach((barber, index) => {
    const name = element('div', 'name', barber.name.en);
    name.style.gridArea = `1 / ${index + 2}`;
    nodes.push(name);
    if (!bookableDates(demoShop, barber, Date.now()).includes(date)) {
      const dayOff = element('div', 'off');
      dayOff.style.gridArea = `2 / ${index + 2} / -1`;
      dayOff.title = `${barber.name.en} is off`;
      nodes.push(dayOff);
    }
  });
  for (const visit of visits) {
    // Reusing nodes keeps the drop-in animation for new visits only.
    const reused = existing.get(String(visit.id));
    if (reused) {
      nodes.push(reused);
      continue;
    }
    const start = toLocal(visit.startsAt, demoShop.timeZone).minute;
    const duration = (visit.endsAt - visit.startsAt) / 60_000;
    const column = demoShop.barbers.findIndex(({ id }) => id === visit.barberId) + 2;
    const isOwn = visit.userId < 100;
    const node = element('div', `visit${isOwn ? ' own' : ''}${duration <= 30 ? ' short' : ''}`);
    node.dataset.id = String(visit.id);
    node.style.gridArea = `${gridRow(start)} / ${column} / ${gridRow(start + duration)}`;
    const customerName = element('b', '', visit.customerName);
    customerName.lang = visit.locale;
    node.append(
      customerName,
      element('span', '', `${formatMinute(start)} ${findService(demoShop, visit.serviceId)?.name.en ?? ''}`),
    );
    nodes.push(node);
  }
  schedule.replaceChildren(...nodes);
}

const pick = <T>(items: readonly T[], seed: number): T | undefined => items[seed % items.length];

async function bookPasserBy(barber: Barber, date: LocalDate): Promise<boolean> {
  const seed = (nextPasserBy * 7 + 3) % 31;
  const service = findService(demoShop, pick(barber.serviceIds, seed) ?? '');
  if (!service) return false;
  const { from, to } = dayBounds(demoShop, date);
  const starts = availableStarts({
    shop: demoShop, barber, service, date, now: Date.now(), bookings: await bookings.findInRange(from, to),
  });
  const minute = pick(starts, seed);
  if (minute === undefined) return false;
  const passerBy: Customer = { id: 100 + nextPasserBy, name: pick(PASSERS_BY, nextPasserBy) ?? 'Guest', locale: 'en' };
  nextPasserBy += 1;
  // Goes through the same dialogue as a real customer, including the overlap check.
  await assistant.press(passerBy, encodeAction({ type: 'confirm', serviceId: service.id, barberId: barber.id, date, minute }));
  return true;
}

async function addRush(date: LocalDate, perBarber: number): Promise<number> {
  const working = demoShop.barbers.filter((barber) => bookableDates(demoShop, barber, Date.now()).includes(date));
  let added = 0;
  for (let round = 0; round < perBarber; round += 1) {
    for (const barber of working) if (await bookPasserBy(barber, date)) added += 1;
  }
  return added;
}

function selectCustomer(next: Customer, pressedId: string): void {
  customer = next;
  for (const id of ['customer-anna', 'customer-petro']) {
    requireElement(id).setAttribute('aria-pressed', String(id === pressedId));
  }
  chat.replaceChildren();
  chat.lang = next.locale;
  addBubble('/start', true);
  showReply(assistant.menu(customer));
}

function shiftDay(offset: number): void {
  dateIndex = Math.min(allDates.length - 1, Math.max(0, dateIndex + offset));
  void renderSchedule();
}

requireElement('customer-anna').addEventListener('click', () => selectCustomer(customers.anna, 'customer-anna'));
requireElement('customer-petro').addEventListener('click', () => selectCustomer(customers.petro, 'customer-petro'));
requireElement('previous-day').addEventListener('click', () => shiftDay(-1));
requireElement('next-day').addEventListener('click', () => shiftDay(1));
requireElement('rush').addEventListener('click', async () => {
  const added = await addRush(currentDate(), 2);
  status.textContent = added > 0 ? `${added} new visits. Their times are gone from the chat.` : 'This day is full.';
  await renderSchedule();
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-command]')) {
  button.addEventListener('click', async () => {
    addBubble(button.textContent, true);
    showReply(button.dataset.command === 'today' ? await assistant.ownerSchedule(customer) : assistant.menu(customer));
  });
}

selectCustomer(customers.anna, 'customer-anna');
for (const date of allDates.slice(0, 5)) await addRush(date, 2);
await renderSchedule();
