import OpenAI from 'openai';

export interface AIClientOptions {
  model?: string;
}

export interface AIClient {
  chatJSON<T = unknown>(systemPrompt: string, userPrompt: string): Promise<T>;
}

export function createAIClient(apiKey: string, options: AIClientOptions = {}): AIClient {
  const model = options.model ?? 'gpt-4o-mini';
  const openai = new OpenAI({ apiKey });

  async function chatJSON<T = unknown>(systemPrompt: string, userPrompt: string): Promise<T> {
    let response;
    try {
      response = await openai.chat.completions.create({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
    } catch (err: unknown) {
      if (err instanceof Error && (err as any).status === 429) {
        throw new Error(`OpenAI rate limit exceeded: ${err.message}`);
      }
      throw err;
    }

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

  return { chatJSON };
}

export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}
