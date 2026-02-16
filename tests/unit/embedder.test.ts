import { mockEmbeddingResponse } from '../helpers/mock-openai';

const mockCreate = jest.fn();
jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    embeddings: {
      create: mockCreate,
    },
  })),
}));

describe('embedder', () => {
  let createEmbedder: typeof import('../../src/services/embedder').createEmbedder;

  beforeAll(() => {
    createEmbedder = require('../../src/services/embedder').createEmbedder;
  });

  beforeEach(() => {
    mockCreate.mockReset();
  });

  it('generates embedding vector for text', async () => {
    const vector = mockEmbeddingResponse();
    mockCreate.mockResolvedValueOnce({
      data: [{ embedding: vector }],
    });

    const embedder = createEmbedder('test-key');
    const result = await embedder.embed('Some document text');

    expect(result).toEqual(vector);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'text-embedding-3-small',
        input: 'Some document text',
      }),
    );
  });

  it('returns 1536-dimension vector', async () => {
    const vector = mockEmbeddingResponse(1536);
    mockCreate.mockResolvedValueOnce({
      data: [{ embedding: vector }],
    });

    const embedder = createEmbedder('test-key');
    const result = await embedder.embed('Text');

    expect(result).toHaveLength(1536);
  });

  it('uses specified model', async () => {
    mockCreate.mockResolvedValueOnce({
      data: [{ embedding: [0.1, 0.2] }],
    });

    const embedder = createEmbedder('test-key', { model: 'text-embedding-3-large' });
    await embedder.embed('Text');

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'text-embedding-3-large',
      }),
    );
  });

  it('throws on API error', async () => {
    mockCreate.mockRejectedValueOnce(new Error('API error'));

    const embedder = createEmbedder('test-key');
    await expect(embedder.embed('Text')).rejects.toThrow('API error');
  });
});
