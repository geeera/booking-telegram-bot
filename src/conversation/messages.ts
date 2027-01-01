import type { Locale } from '../domain/catalog';

const en = {
  greeting: (shop: string, name: string) =>
    `Hi ${name}! This is ${shop}. Booking takes six taps, and I'll remind you two hours before.`,
  book: 'Book a visit',
  myBookings: 'My bookings',
  back: '‹ Back',
  chooseService: 'What are we doing?',
  chooseBarber: 'Who do you want to see?',
  chooseDate: (barber: string) => `${barber} works on these days:`,
  chooseTime: (date: string) => `Free times on ${date}:`,
  noTimes: (date: string) => `Nothing is free on ${date}. Try another day.`,
  review: 'Check the details:',
  confirm: 'Confirm booking',
  confirmed: 'Booked. See you!',
  slotTaken: 'Someone took that time a moment ago. Here is what is still free:',
  noBookings: 'You have no upcoming visits.',
  upcoming: 'Your upcoming visits:',
  cancel: (when: string) => `Cancel ${when}`,
  cancelled: 'Cancelled. The time is free again.',
  cancelFailed: 'That booking is already gone.',
  outdated: 'That button is out of date. Let\'s start again.',
  reminder: 'Reminder: you have a visit soon.',
  ownerOnly: 'This command is for the shop owner.',
  ownerDay: (date: string) => `Schedule for ${date}:`,
  ownerEmpty: (date: string) => `No bookings on ${date}.`,
  minutes: (count: number) => `${count} min`,
  currency: 'UAH',
};

export type Messages = typeof en;

const uk: Messages = {
  greeting: (shop, name) => `Вітаю, ${name}! Це ${shop}. Запис займе шість натискань, а за дві години до візиту я нагадаю.`,
  book: 'Записатися',
  myBookings: 'Мої записи',
  back: '‹ Назад',
  chooseService: 'Що робимо?',
  chooseBarber: 'До кого записати?',
  chooseDate: (barber) => `${barber} працює в ці дні:`,
  chooseTime: (date) => `Вільний час, ${date}:`,
  noTimes: (date) => `${date} вільного часу немає. Оберіть інший день.`,
  review: 'Перевірте деталі:',
  confirm: 'Підтвердити запис',
  confirmed: 'Записано. До зустрічі!',
  slotTaken: 'Цей час щойно зайняли. Ось що ще вільно:',
  noBookings: 'Майбутніх візитів немає.',
  upcoming: 'Ваші майбутні візити:',
  cancel: (when) => `Скасувати ${when}`,
  cancelled: 'Скасовано. Час знову вільний.',
  cancelFailed: 'Цього запису вже немає.',
  outdated: 'Ця кнопка застаріла. Почнімо спочатку.',
  reminder: 'Нагадування: скоро ваш візит.',
  ownerOnly: 'Ця команда лише для власника.',
  ownerDay: (date) => `Розклад на ${date}:`,
  ownerEmpty: (date) => `На ${date} записів немає.`,
  minutes: (count) => `${count} хв`,
  currency: 'грн',
};

export const messages: Readonly<Record<Locale, Messages>> = { en, uk };

export const resolveLocale = (languageCode: string | undefined): Locale =>
  languageCode?.toLowerCase().startsWith('uk') ? 'uk' : 'en';
