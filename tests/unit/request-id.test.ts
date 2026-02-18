import { Request, Response, NextFunction } from 'express';
import { requestId } from '../../src/middleware/request-id';

describe('requestId middleware', () => {
  let req: Partial<Request>;
  let res: Partial<Response>;
  let next: NextFunction;

  beforeEach(() => {
    req = { headers: {} };
    res = {
      setHeader: jest.fn(),
    };
    next = jest.fn();
  });

  it('generates a UUID when no x-request-id header is provided', () => {
    requestId(req as Request, res as Response, next);

    const id = (req as any).requestId;
    expect(id).toBeDefined();
    expect(typeof id).toBe('string');
    // UUID v4 format
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('uses provided x-request-id header when present', () => {
    req.headers = { 'x-request-id': 'custom-id-123' };

    requestId(req as Request, res as Response, next);

    expect((req as any).requestId).toBe('custom-id-123');
  });

  it('sets x-request-id response header', () => {
    requestId(req as Request, res as Response, next);

    expect(res.setHeader).toHaveBeenCalledWith('x-request-id', expect.any(String));
  });

  it('sets response header matching request id', () => {
    req.headers = { 'x-request-id': 'my-trace-id' };

    requestId(req as Request, res as Response, next);

    expect(res.setHeader).toHaveBeenCalledWith('x-request-id', 'my-trace-id');
  });

  it('attaches requestId to request object', () => {
    requestId(req as Request, res as Response, next);

    expect((req as any).requestId).toBeDefined();
  });

  it('calls next()', () => {
    requestId(req as Request, res as Response, next);

    expect(next).toHaveBeenCalled();
  });
});
