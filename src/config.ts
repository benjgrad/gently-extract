import dotenv from 'dotenv';
dotenv.config();

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const config = {
  databaseUrl: required('DATABASE_URL'),
  openaiApiKey: required('OPENAI_API_KEY'),
  port: parseInt(process.env.PORT || '3000', 10),
  workerPollIntervalMs: parseInt(process.env.WORKER_POLL_INTERVAL_MS || '2000', 10),
  classificationConfidenceThreshold: parseFloat(
    process.env.CLASSIFICATION_CONFIDENCE_THRESHOLD || '0.6'
  ),
};

/** Compile-time application defaults. Not environment variables. */
export const defaults = {
  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
    documentsMaxLimit: 1000,
  },
  upload: {
    maxFileSizeBytes: 10 * 1024 * 1024, // 10MB
    jsonBodyLimit: '5mb',
  },
  chunking: {
    maxTokens: 10000,
    overlapTokens: 200,
    charsPerToken: 4,
  },
};
