// src/index.ts — Server startup. Imports config and pool. NOT imported by tests.
import { config } from './config';
import { pool } from './db/pool';
import { app } from './app';
import { createWorker } from './services/worker';
import { createAIClient } from './ai/client';

// Make pool available to routes via app.locals
app.locals.pool = pool;

const port = config.port;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

// Start worker polling loop alongside server
const aiClient = createAIClient(config.openaiApiKey);
const worker = createWorker(pool, { aiClient });
worker.start();
console.log('Worker polling started');

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down...');
  await worker.stop();
  await pool.end();
  process.exit(0);
});
