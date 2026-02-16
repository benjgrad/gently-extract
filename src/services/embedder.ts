import OpenAI from 'openai';

export interface EmbedderOptions {
  model?: string;
}

export interface Embedder {
  embed(text: string): Promise<number[]>;
}

export function createEmbedder(apiKey: string, options: EmbedderOptions = {}): Embedder {
  const model = options.model ?? 'text-embedding-3-small';
  const openai = new OpenAI({ apiKey });

  async function embed(text: string): Promise<number[]> {
    const response = await openai.embeddings.create({
      model,
      input: text,
    });

    return response.data[0].embedding;
  }

  return { embed };
}
