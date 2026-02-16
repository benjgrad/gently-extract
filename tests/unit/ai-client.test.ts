import { mockClassificationResponse } from '../helpers/mock-openai';

// Mock the openai module before importing client
jest.mock('openai', () => {
  const mockCreate = jest.fn();
  return {
    __esModule: true,
    default: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: mockCreate,
        },
      },
    })),
    _mockCreate: mockCreate,
  };
});

describe('AI client', () => {
  let createAIClient: typeof import('../../src/ai/client').createAIClient;
  let estimateTokens: typeof import('../../src/ai/client').estimateTokens;
  let mockCreate: jest.Mock;

  beforeAll(() => {
    const mod = require('../../src/ai/client');
    createAIClient = mod.createAIClient;
    estimateTokens = mod.estimateTokens;
    mockCreate = require('openai')._mockCreate;
  });

  beforeEach(() => {
    mockCreate.mockReset();
  });

  it('sends chat completion with JSON response format', async () => {
    const responseData = mockClassificationResponse();
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(responseData) } }],
    });

    const client = createAIClient('test-key');
    const result = await client.chatJSON('You are a classifier.', 'Classify this document.');

    expect(result).toEqual(responseData);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        response_format: { type: 'json_object' },
      }),
    );
  });

  it('uses the specified model', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: '{}' } }],
    });

    const client = createAIClient('test-key', { model: 'gpt-4o' });
    await client.chatJSON('system', 'user');

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gpt-4o' }),
    );
  });

  it('defaults to gpt-4o-mini model', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: '{}' } }],
    });

    const client = createAIClient('test-key');
    await client.chatJSON('system', 'user');

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gpt-4o-mini' }),
    );
  });

  it('throws on malformed JSON response', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: 'not json at all' } }],
    });

    const client = createAIClient('test-key');
    await expect(client.chatJSON('system', 'user')).rejects.toThrow(/JSON/i);
  });

  it('throws on empty response', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: null } }],
    });

    const client = createAIClient('test-key');
    await expect(client.chatJSON('system', 'user')).rejects.toThrow();
  });

  it('wraps rate limit errors with descriptive message', async () => {
    const rateLimitError = new Error('Rate limit exceeded');
    (rateLimitError as any).status = 429;
    mockCreate.mockRejectedValueOnce(rateLimitError);

    const client = createAIClient('test-key');
    await expect(client.chatJSON('system', 'user')).rejects.toThrow(/rate limit/i);
  });

  describe('estimateTokens', () => {
    it('estimates ~1 token per 4 characters', () => {
      const text = 'a'.repeat(400);
      expect(estimateTokens(text)).toBe(100);
    });

    it('returns at least 1 for non-empty text', () => {
      expect(estimateTokens('hi')).toBeGreaterThanOrEqual(1);
    });

    it('returns 0 for empty text', () => {
      expect(estimateTokens('')).toBe(0);
    });
  });
});
