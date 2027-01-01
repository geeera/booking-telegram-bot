export type Locale = 'en' | 'uk';
export type Localized = Readonly<Record<Locale, string>>;

export interface Service {
  readonly id: string;
  readonly name: Localized;
  readonly durationMinutes: number;
  readonly priceUah: number;
}

export interface Barber {
  readonly id: string;
  readonly name: Localized;
  readonly serviceIds: readonly string[];
  /** ISO weekdays (1 = Monday) on which the barber works. */
  readonly workdays: readonly number[];
}

export interface Shop {
  readonly name: string;
  readonly timeZone: string;
  readonly opensAtMinute: number;
  readonly closesAtMinute: number;
  readonly slotStepMinutes: number;
  readonly bookingHorizonDays: number;
  readonly services: readonly Service[];
  readonly barbers: readonly Barber[];
}

export const demoShop: Shop = {
  name: 'Shpyl Barbers',
  timeZone: 'Europe/Kyiv',
  opensAtMinute: 10 * 60,
  closesAtMinute: 19 * 60,
  slotStepMinutes: 30,
  bookingHorizonDays: 14,
  services: [
    { id: 'cut', name: { en: 'Haircut', uk: 'Стрижка' }, durationMinutes: 60, priceUah: 700 },
    { id: 'beard', name: { en: 'Beard trim', uk: 'Борода' }, durationMinutes: 30, priceUah: 450 },
    { id: 'combo', name: { en: 'Haircut + beard', uk: 'Стрижка + борода' }, durationMinutes: 90, priceUah: 1000 },
    { id: 'shave', name: { en: 'Hot towel shave', uk: 'Гоління' }, durationMinutes: 60, priceUah: 600 },
  ],
  barbers: [
    { id: 'olha', name: { en: 'Olha', uk: 'Ольга' }, serviceIds: ['cut', 'beard', 'combo'], workdays: [1, 2, 3, 4, 5] },
    { id: 'taras', name: { en: 'Taras', uk: 'Тарас' }, serviceIds: ['cut', 'beard', 'combo', 'shave'], workdays: [2, 3, 4, 5, 6] },
    { id: 'marko', name: { en: 'Marko', uk: 'Марко' }, serviceIds: ['cut', 'shave'], workdays: [1, 3, 5, 6, 7] },
  ],
};

export const findService = (shop: Shop, id: string): Service | undefined =>
  shop.services.find((service) => service.id === id);

export const findBarber = (shop: Shop, id: string): Barber | undefined =>
  shop.barbers.find((barber) => barber.id === id);
