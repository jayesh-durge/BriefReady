import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  HF_API_TOKEN: z.string().trim().optional().default(''),
  HF_API_URL: z
    .string()
    .url()
    .default('https://router.huggingface.co/v1/chat/completions'),
  HF_MODEL: z.string().trim().min(1).default('Qwen/Qwen2.5-7B-Instruct'),
  HF_TIMEOUT_MS: z.coerce.number().int().min(500).max(120000).default(15000),
  STT_PROVIDER: z.enum(['deepgram', 'mock']).default('deepgram'),
  DEEPGRAM_API_KEY: z.string().trim().optional().default(''),
  DEEPGRAM_MODEL: z.string().trim().min(1).default('nova-3'),
  DEEPGRAM_LANGUAGE: z.string().trim().min(2).default('en-US'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(overrides: Partial<Record<string, string | undefined>> = {}): AppEnv {
  const merged = {
    ...process.env,
    ...overrides,
  };
  return EnvSchema.parse(merged);
}

/**
 * Redact known secret tokens from any error message before logging or returning to clients.
 */
export function sanitizeErrorMessage(message: string, secrets: string[]): string {
  let sanitized = message;
  for (const secret of secrets) {
    if (secret && secret.trim().length > 0) {
      sanitized = sanitized.split(secret).join('[REDACTED]');
    }
  }
  return sanitized.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/Token\s+[A-Za-z0-9._-]+/gi, 'Token [REDACTED]');
}
