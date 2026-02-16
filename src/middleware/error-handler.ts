import { Request, Response, NextFunction } from 'express';

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction) {
  console.error(`[${(req as any).requestId}] Error:`, err.message);
  res.status(500).json({
    error: 'Internal server error',
    requestId: (req as any).requestId,
  });
}
