import { z } from 'zod';
import { MIN_SECRET_LENGTH } from '../auth';
import type { Doc } from './documents';

const PAUSE_MS = 3_000;
const HEALTH_TIMEOUT_MS = 10_000;

export interface AiConfig {
  url: string;
  /** Shared with the AI service, whose address is public. */
  secret: string;
}

/** The AI service gave no usable answer. The message never repeats what was sent. */
export class AiError extends Error {
  override name = 'AiError';
}

export interface AiClient {
  /** Public, and only says whether the service is awake. */
  healthUrl: string;
  /** Returns once the service is awake. Free hosting can take a minute. */
  wake(signal: AbortSignal): Promise<void>;
  /** The passages of each document, in the order of the documents. */
  passages(docs: Doc[], signal: AbortSignal): Promise<{ text: string; vector: number[] }[][]>;
  questionVector(question: string, signal: AbortSignal): Promise<number[]>;
  /** Null means that the passages do not hold the answer. Sources are positions in `passages`. */
  answer(
    question: string,
    passages: { title: string; text: string }[],
    signal: AbortSignal,
  ): Promise<{ answer: string | null; sources: number[] }>;
}

function isSafeAddress(address: string): boolean {
  const url = URL.parse(address);
  // Without https the secret would be readable on the way. Inside Docker, names have no dot.
  return url?.protocol === 'https:' || (url?.protocol === 'http:' && !url.hostname.includes('.'));
}

/** Reads the settings of the AI service. Without them the Ask box is off and the rest works. */
export function readAiConfig(env: NodeJS.ProcessEnv): AiConfig | undefined {
  const { AI_URL: url = '', AI_SECRET: secret = '' } = env;
  if (isSafeAddress(url) && secret.length >= MIN_SECRET_LENGTH) {
    return { url: url.replace(/\/+$/, ''), secret };
  }
  console.warn('The Ask box is off: AI_URL must be the https address of the AI service and '
    + `AI_SECRET needs ${MIN_SECRET_LENGTH} characters or more.`);
  return undefined;
}

const healthy = z.object({ ok: z.literal(true) });
const vector = z.array(z.number());
const indexed = z.object({
  documents: z.array(z.object({ passages: z.array(z.object({ text: z.string(), vector })) })),
});
const answered = z.object({ answer: z.string().nullable(), sources: z.array(z.number()) });
const knownErrors = z.object({ error: z.enum(['limit', 'failed', 'not set up', 'wrong secret']) });

export function createAiClient({ url, secret }: AiConfig, pauseMs = PAUSE_MS): AiClient {
  async function post<T>(
    path: string,
    body: unknown,
    shape: z.ZodType<T>,
    signal: AbortSignal,
  ): Promise<T> {
    const response = await fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
      body: JSON.stringify(body),
      redirect: 'error',
      signal,
    }).catch(() => undefined);
    if (!response) throw new AiError('The AI service did not answer');
    const answer: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const kind = knownErrors.safeParse(answer).data?.error ?? 'no reason';
      throw new AiError(`The AI service answered ${response.status} (${kind})`);
    }
    const parsed = shape.safeParse(answer);
    if (!parsed.success) throw new AiError('The AI service sent an answer of the wrong shape');
    return parsed.data;
  }

  const healthUrl = `${url}/health`;
  return {
    healthUrl,
    async wake(signal) {
      let last = 'none';
      while (!signal.aborted) {
        const response = await fetch(healthUrl, {
          redirect: 'error',
          signal: AbortSignal.any([signal, AbortSignal.timeout(HEALTH_TIMEOUT_MS)]),
        }).catch(() => undefined);
        // While a service starts, its hosting company can answer with a page of its own.
        const answer: unknown = await response?.json().catch(() => undefined);
        if (response?.ok && healthy.safeParse(answer).success) return;
        if (response) last = String(response.status);
        await new Promise((resolve) => setTimeout(resolve, pauseMs));
      }
      throw new AiError(`The AI service did not wake up in time (last answer: ${last})`);
    },
    async passages(docs, signal) {
      const documents = docs.map(({ title, text }) => ({ title, text }));
      const answer = await post('/passages', { documents }, indexed, signal);
      if (answer.documents.length !== docs.length) {
        throw new AiError('The AI service sent an answer of the wrong shape');
      }
      return answer.documents.map((document) => document.passages);
    },
    questionVector: async (question, signal) =>
      (await post('/question', { question }, z.object({ vector }), signal)).vector,
    answer: (question, passages, signal) =>
      post('/answer', { question, passages }, answered, signal),
  };
}
