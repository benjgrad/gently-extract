// src/app.ts — Express setup. Exported for tests. Does NOT import config or pool.
import express from 'express';
import { requestId } from './middleware/request-id';
import { errorHandler } from './middleware/error-handler';
import healthRouter from './routes/health';
import schemaRouter from './routes/schemas';
import documentRouter from './routes/documents';
import searchRouter from './routes/search';
import extractionsRouter from './routes/extractions';
import queueRouter from './routes/queue';

export const app = express();

app.use(express.json({ limit: '5mb' }));
app.use(requestId);

// Routes
app.use('/api/health', healthRouter);
app.use('/api/schemas', schemaRouter);
app.use('/api/documents', documentRouter);
app.use('/api/search', searchRouter);
app.use('/api/extractions', extractionsRouter);
app.use('/api/queue', queueRouter);

// Error handling
app.use(errorHandler);
