import { isLocalDate } from '../domain/zoned-time';

/**
 * The whole dialogue state travels inside the button payload, so the bot keeps no
 * sessions and old messages keep working after a restart.
 */
export type Action =
  | { readonly type: 'menu' }
  | { readonly type: 'services' }
  | { readonly type: 'barbers'; readonly serviceId: string }
  | { readonly type: 'dates'; readonly serviceId: string; readonly barberId: string }
  | { readonly type: 'times'; readonly serviceId: string; readonly barberId: string; readonly date: string }
  | { readonly type: 'review' | 'confirm'; readonly serviceId: string; readonly barberId: string; readonly date: string; readonly minute: number }
  | { readonly type: 'mine' }
  | { readonly type: 'cancel'; readonly bookingId: number };

/** Telegram rejects callback payloads longer than 64 bytes. */
export const MAX_PAYLOAD_BYTES = 64;

export function encodeAction(action: Action): string {
  const fields: (string | number)[] = [action.type];
  if ('serviceId' in action) fields.push(action.serviceId);
  if ('barberId' in action) fields.push(action.barberId);
  if ('date' in action) fields.push(action.date);
  if ('minute' in action) fields.push(action.minute);
  if ('bookingId' in action) fields.push(action.bookingId);
  const payload = fields.join('|');
  if (new TextEncoder().encode(payload).length > MAX_PAYLOAD_BYTES) {
    throw new RangeError(`Callback payload exceeds ${MAX_PAYLOAD_BYTES} bytes: ${payload}`);
  }
  return payload;
}

const ID = /^[a-z0-9-]{1,16}$/;

/** Payloads come from the client and can be forged, so anything malformed yields null. */
export function decodeAction(payload: string): Action | null {
  const [type, ...fields] = payload.split('|');
  const [first = '', second = '', third = '', fourth = ''] = fields;
  const hasFields = (count: number): boolean => fields.length === count;

  switch (type) {
    case 'menu':
    case 'services':
    case 'mine':
      return hasFields(0) ? { type } : null;
    case 'barbers':
      return hasFields(1) && ID.test(first) ? { type, serviceId: first } : null;
    case 'dates':
      return hasFields(2) && ID.test(first) && ID.test(second) ? { type, serviceId: first, barberId: second } : null;
    case 'times':
      return hasFields(3) && ID.test(first) && ID.test(second) && isLocalDate(third)
        ? { type, serviceId: first, barberId: second, date: third }
        : null;
    case 'review':
    case 'confirm':
      return hasFields(4) && ID.test(first) && ID.test(second) && isLocalDate(third) && /^\d{1,4}$/.test(fourth)
        ? { type, serviceId: first, barberId: second, date: third, minute: Number(fourth) }
        : null;
    case 'cancel':
      return hasFields(1) && /^\d{1,15}$/.test(first) ? { type, bookingId: Number(first) } : null;
    default:
      return null;
  }
}
