// src/app.ts — Express setup. Exported for tests. Does NOT import config or pool.
import express from 'express';
import { requestId } from './middleware/request-id';
import { errorHandler } from './middleware/error-handler';
import healthRouter from './routes/health';

export const app = express();

app.use(express.json({ limit: '5mb' }));
app.use(requestId);

// Routes
app.use('/api/health', healthRouter);

// Error handling
app.use(errorHandler);
