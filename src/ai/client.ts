import OpenAI from 'openai';

export interface AIClientOptions {
  model?: string;
  /** Max automatic retries on 429 rate-limit errors. 0 = no retry (throw immediately). */
  maxRetries?: number;
  /**
   * Max concurrent API requests in flight at once. Prevents saturating TPM limits
   * when many documents are processed in parallel. 0 = no limit.
   */
  maxConcurrentRequests?: number;
}

export interface AIClient {
  chatJSON<T = unknown>(systemPrompt: string, userPrompt: string): Promise<T>;
  vision(imageBuffer: Buffer, mimeType: string, prompt: string): Promise<string>;
}

/**
 * Parse OpenAI's suggested wait time from a 429 error message.
 * Messages look like: "...Please try again in 121ms..." or "...in 6s..."
 */
function parseRetryAfterMs(message: string): number | null {
  const match = message.match(/try again in (\d+(?:\.\d+)?)(ms|s)/i);
  if (!match) return null;
  const value = parseFloat(match[1]);
  return match[2] === 's' ? value * 1000 : value;
}

/**
 * Counting semaphore. Limits concurrent in-flight operations.
 */
function createSemaphore(limit: number) {
  let active = 0;
  const queue: (() => void)[] = [];

  return {
    async acquire(): Promise<void> {
      if (limit <= 0) return;
      if (active < limit) {
        active++;
        return;
      }
      await new Promise<void>(resolve => queue.push(resolve));
    },
    release(): void {
      if (limit <= 0) return;
      const next = queue.shift();
      if (next) {
        next();
      } else {
        active--;
      }
    },
  };
}

/**
 * Shared backoff gate with escalation. When 429s keep occurring, the wait
 * time increases. A successful call resets the escalation.
 *
 * The key insight: OpenAI's "try again in 242ms" is misleading for TPM limits.
 * That's just the time for the specific token overage to clear, but concurrent
 * callers immediately refill the budget. We need to wait long enough for a
 * meaningful chunk of the TPM window (60s) to expire.
 */
function createBackoffGate() {
  let backoffUntil = 0;
  let consecutiveHits = 0;

  return {
    async wait(): Promise<void> {
      const now = Date.now();
      if (backoffUntil > now) {
        await new Promise(resolve => setTimeout(resolve, backoffUntil - now));
      }
    },
    /** Signal a 429. Wait escalates: 2s, 5s, 10s, 20s, 30s, then caps at 30s. */
    trigger(): void {
      consecutiveHits++;
      const delays = [2000, 5000, 10000, 20000, 30000];
      const delay = delays[Math.min(consecutiveHits - 1, delays.length - 1)];
      const until = Date.now() + delay;
      if (until > backoffUntil) {
        backoffUntil = until;
      }
    },
    /** Signal a successful call — reset escalation. */
    success(): void {
      consecutiveHits = 0;
    },
  };
}

export function createAIClient(apiKey: string, options: AIClientOptions = {}): AIClient {
  const model = options.model ?? 'gpt-4o-mini';
  const maxRetries = options.maxRetries ?? 0;
  const maxConcurrent = options.maxConcurrentRequests ?? 0;
  // Disable the SDK's built-in retry so our retry loop is the single layer.
  const openai = new OpenAI({ apiKey, maxRetries: 0 });
  const gate = createBackoffGate();
  const semaphore = createSemaphore(maxConcurrent);

  async function callWithRetry<T>(fn: () => Promise<T>): Promise<T> {
    await semaphore.acquire();
    try {
      for (let attempt = 0; ; attempt++) {
        await gate.wait();

        try {
          const result = await fn();
          gate.success();
          return result;
        } catch (err: unknown) {
          const is429 = err instanceof Error && (err as any).status === 429;
          if (!is429 || attempt >= maxRetries) throw err;

          gate.trigger();
          // Wait for the gate (which now has the escalated delay)
          await gate.wait();
        }
      }
    } finally {
      semaphore.release();
    }
  }

  async function chatJSON<T = unknown>(systemPrompt: string, userPrompt: string): Promise<T> {
    const response = await callWithRetry(
      () => openai.chat.completions.create({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    );

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenAI');
    }

    try {
      return JSON.parse(content) as T;
    } catch {
      throw new Error(`Failed to parse JSON from OpenAI response: ${content.slice(0, 200)}`);
    }
  }

  async function vision(imageBuffer: Buffer, mimeType: string, prompt: string): Promise<string> {
    const base64 = imageBuffer.toString('base64');
    const url = `data:${mimeType};base64,${base64}`;

    const response = await callWithRetry(
      () => openai.chat.completions.create({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url } },
            ],
          },
        ],
      }),
    );

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('Empty response from OpenAI vision');
    return content;
  }

  return { chatJSON, vision };
}

export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}
