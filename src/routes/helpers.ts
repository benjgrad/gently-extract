import { Request } from 'express';
import { Pool } from 'pg';
import { AIClient } from '../ai/client';
import { Embedder } from '../services/embedder';
import { defaults } from '../config';
import qs from 'qs';

export function getPool(req: Request): Pool {
  return req.app.locals.pool;
}

export function getAIClient(req: Request): AIClient | undefined {
  return req.app.locals.aiClient;
}

export function getEmbedder(req: Request): Embedder {
  return req.app.locals.embedder;
}

export function parsePagination(query: qs.ParsedQs, maxLimit = defaults.pagination.maxLimit) {
  return {
    limit: Math.min(parseInt(query.limit as string) || defaults.pagination.defaultLimit, maxLimit),
    offset: parseInt(query.offset as string) || 0,
  };
}
