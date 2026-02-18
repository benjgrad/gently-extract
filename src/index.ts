// src/index.ts — Server startup. Imports config and pool. NOT imported by tests.
import { config } from './config';
import { pool } from './db/pool';
import { app } from './app';
import { createWorker } from './services/worker';
import { createAIClient } from './ai/client';
import { createEmbedder } from './services/embedder';

// Make pool available to routes via app.locals
app.locals.pool = pool;

const aiClient = createAIClient(config.openaiApiKey);
const embedder = createEmbedder(config.openaiApiKey);
app.locals.aiClient = aiClient;
app.locals.embedder = embedder;

const port = config.port;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

// Start worker polling loop alongside server
const worker = createWorker(pool, { aiClient, embedder });
worker.start();
console.log('Worker polling started');

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down...');
  await worker.stop();
  await pool.end();
  process.exit(0);
});
