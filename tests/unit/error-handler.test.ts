import { Request, Response, NextFunction } from 'express';
import { errorHandler } from '../../src/middleware/error-handler';

describe('errorHandler middleware', () => {
  let req: Partial<Request>;
  let res: Partial<Response>;
  let next: NextFunction;
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    req = {};
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
    consoleSpy = jest.spyOn(console, 'error').mockImplementation();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it('returns 500 with JSON error response', () => {
    const error = new Error('Something broke');

    errorHandler(error, req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'Internal server error' }),
    );
  });

  it('includes requestId in response when available', () => {
    (req as any).requestId = 'req-123';
    const error = new Error('Something broke');

    errorHandler(error, req as Request, res as Response, next);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'req-123' }),
    );
  });

  it('handles missing requestId gracefully', () => {
    const error = new Error('Something broke');

    errorHandler(error, req as Request, res as Response, next);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: undefined }),
    );
  });

  it('logs error message with requestId', () => {
    (req as any).requestId = 'req-456';
    const error = new Error('Database timeout');

    errorHandler(error, req as Request, res as Response, next);

    expect(consoleSpy).toHaveBeenCalledWith('[req-456] Error:', 'Database timeout');
  });
});
