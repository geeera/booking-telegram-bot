import type { Update } from 'grammy/types';
import { expect, it } from 'vitest';
import { BookingAssistant } from '../conversation/assistant';
import { demoShop } from '../domain/catalog';
import { MemoryBookingRepository } from '../storage/memory-booking-repository';
import { createBot } from './create-bot';

const anna = { id: 7, is_bot: false, first_name: 'Anna', language_code: 'uk' };
const chat = { id: 7, type: 'private' as const, first_name: 'Anna' };

function setUp() {
  const assistant = new BookingAssistant({
    shop: demoShop, bookings: new MemoryBookingRepository(), now: Date.now, ownerIds: new Set(),
  });
  const bot = createBot('1:test', assistant);
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Bot', username: 'test_bot' } as typeof bot.botInfo;
  const calls: { method: string; payload: unknown }[] = [];
  bot.api.config.use(async (_previous, method, payload) => {
    calls.push({ method, payload });
    return { ok: true, result: true } as never;
  });
  return { bot, calls };
}

it('answers /start with the menu in the language of the customer', async () => {
  const { bot, calls } = setUp();
  const update: Update = {
    update_id: 1,
    message: {
      message_id: 1, date: 0, chat, from: anna, text: '/start',
      entities: [{ type: 'bot_command', offset: 0, length: 6 }],
    },
  };
  await bot.handleUpdate(update);
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ method: 'sendMessage', payload: { text: expect.stringContaining('Вітаю, Anna') } });
});

it('acknowledges a button press and edits the message in place', async () => {
  const { bot, calls } = setUp();
  await bot.handleUpdate({
    update_id: 2,
    callback_query: {
      id: 'q', chat_instance: 'c', from: anna, data: 'services', message: { message_id: 1, date: 1, chat, text: 'menu' },
    },
  } as Update);
  expect(calls.map(({ method }) => method)).toEqual(['answerCallbackQuery', 'editMessageText']);
});
