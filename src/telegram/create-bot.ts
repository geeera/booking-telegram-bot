import { Bot, type Context, GrammyError, InlineKeyboard } from 'grammy';
import type { BookingAssistant, Customer, Reply } from '../conversation/assistant';
import { resolveLocale } from '../conversation/messages';

function toInlineKeyboard(reply: Reply): InlineKeyboard {
  return InlineKeyboard.from(
    reply.keyboard.map((row) => row.map(({ label, payload }) => InlineKeyboard.text(label, payload))),
  );
}

function toCustomer(context: Context): Customer | null {
  const { from } = context;
  if (!from || from.is_bot) return null;
  return { id: from.id, name: from.first_name.slice(0, 64), locale: resolveLocale(from.language_code) };
}

/** Telegram answers 400 when a double tap asks for the text that is already shown. */
const isUnchangedMessage = (error: unknown): boolean =>
  error instanceof GrammyError && error.description.includes('message is not modified');

export function createBot(token: string, assistant: BookingAssistant): Bot {
  const bot = new Bot(token);
  const privateChat = bot.chatType('private');

  privateChat.command('start', async (context) => {
    const customer = toCustomer(context);
    if (!customer) return;
    const reply = assistant.menu(customer);
    await context.reply(reply.text, { reply_markup: toInlineKeyboard(reply) });
  });

  privateChat.command('today', async (context) => {
    const customer = toCustomer(context);
    if (!customer) return;
    const reply = await assistant.ownerSchedule(customer);
    await context.reply(reply.text);
  });

  privateChat.on('callback_query:data', async (context) => {
    const customer = toCustomer(context);
    // Answering first stops the button's spinner even if the database is slow.
    await context.answerCallbackQuery();
    if (!customer) return;
    const reply = await assistant.press(customer, context.callbackQuery.data);
    try {
      await context.editMessageText(reply.text, { reply_markup: toInlineKeyboard(reply) });
    } catch (error) {
      if (!isUnchangedMessage(error)) throw error;
    }
  });

  bot.catch(({ error, ctx }) => {
    console.error(JSON.stringify({ event: 'update_failed', updateId: ctx.update.update_id, error: String(error) }));
  });

  return bot;
}
