# Booking Telegram bot

A Telegram bot that books barbershop visits, with a browser playground that runs the same dialogue code as the bot.

Pet project. The shop is fictional.

## What is inside

- **No sessions.** The whole dialogue state travels in the button payload, so old messages keep working after a restart. Payloads are validated, because a client can forge them.
- **No double booking.** The overlap check and the insert are one SQL statement. If two people confirm the same time, the second one is offered what is still free.
- **Time zones.** Slots are computed in the shop's zone and survive daylight-saving switches.
- **Transport-neutral core.** `BookingAssistant` returns plain text and buttons. grammY renders them in Telegram, and the demo renders them in a page.
- English and Ukrainian, reminders two hours before the visit, and `/today` for the owner.

## Run the playground

```sh
npm install
npm run dev
```

## Run the bot

```sh
cp .env.example .env   # paste the token from @BotFather
npm start
```

Bookings are stored in SQLite through the built-in `node:sqlite` module, which Node 22 still marks as experimental. The bot uses long polling, so run a single instance per token.

## Stack

TypeScript, grammY, SQLite, Zod, Vite, Vitest
