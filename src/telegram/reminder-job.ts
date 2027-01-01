import type { BookingAssistant, Reply } from '../conversation/assistant';
import type { BookingRepository } from '../domain/booking';

export interface ReminderJobDeps {
  readonly assistant: BookingAssistant;
  readonly bookings: BookingRepository;
  readonly now: () => number;
  readonly leadTime: number;
  readonly send: (userId: number, reply: Reply) => Promise<void>;
  readonly onError: (bookingId: number, error: unknown) => void;
}

/**
 * Reminders are claimed before sending: after a crash a customer may miss one,
 * but never receives the same reminder repeatedly.
 */
export async function sendDueReminders(deps: ReminderJobDeps): Promise<number> {
  const due = await deps.bookings.claimDueReminders(deps.now(), deps.leadTime);
  let sent = 0;
  for (const booking of due) {
    try {
      await deps.send(booking.userId, deps.assistant.reminder(booking));
      sent += 1;
    } catch (error) {
      // A customer who blocked the bot must not stop the reminders of the others.
      deps.onError(booking.id, error);
    }
  }
  return sent;
}
