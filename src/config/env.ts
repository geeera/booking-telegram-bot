import { z } from 'zod';

const schema = z.object({
  BOT_TOKEN: z.string().regex(/^\d+:[\w-]{30,}$/, 'must be a token issued by @BotFather'),
  OWNER_IDS: z
    .string()
    .default('')
    .transform((value) => value.split(',').map((id) => id.trim()).filter(Boolean))
    .pipe(z.array(z.string().regex(/^\d{1,15}$/, 'must be numeric user ids').transform(Number))),
  DATABASE_PATH: z.string().min(1).default('./bookings.sqlite'),
});

export type Env = z.infer<typeof schema>;

export function readEnv(source: NodeJS.ProcessEnv): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    // Field names only: the values may contain the token.
    const details = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid configuration. ${details}`);
  }
  return result.data;
}
