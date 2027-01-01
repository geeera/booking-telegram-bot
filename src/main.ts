import { readEnv } from './config/env';
import { BookingAssistant } from './conversation/assistant';
import { demoShop } from './domain/catalog';
import { SqliteBookingRepository } from './storage/sqlite-booking-repository';
import { createBot } from './telegram/create-bot';
import { sendDueReminders } from './telegram/reminder-job';

const REMINDER_LEAD_TIME = 2 * 60 * 60_000;
const REMINDER_INTERVAL = 60_000;

const env = readEnv(process.env);
const bookings = new SqliteBookingRepository(env.DATABASE_PATH);
const assistant = new BookingAssistant({
  shop: demoShop,
  bookings,
  now: Date.now,
  ownerIds: new Set(env.OWNER_IDS),
});
const bot = createBot(env.BOT_TOKEN, assistant);

const logError = (event: string, error: unknown, details: object = {}): void =>
  console.error(JSON.stringify({ event, ...details, error: String(error) }));

async function runReminders(): Promise<void> {
  try {
    await sendDueReminders({
      assistant,
      bookings,
      now: Date.now,
      leadTime: REMINDER_LEAD_TIME,
      send: async (userId, reply) => {
        await bot.api.sendMessage(userId, reply.text);
      },
      onError: (bookingId, error) => logError('reminder_failed', error, { bookingId }),
    });
  } catch (error) {
    logError('reminder_job_failed', error);
  }
}

const reminderTimer = setInterval(() => void runReminders(), REMINDER_INTERVAL);

async function shutDown(): Promise<void> {
  clearInterval(reminderTimer);
  await bot.stop();
}
process.once('SIGINT', () => void shutDown());
process.once('SIGTERM', () => void shutDown());

try {
  await bot.start({ onStart: ({ username }) => console.info(JSON.stringify({ event: 'bot_started', username })) });
} finally {
  clearInterval(reminderTimer);
  bookings.close();
}
