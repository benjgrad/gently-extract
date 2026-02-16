jest.mock('dotenv', () => ({
  config: jest.fn(),
}));

describe('config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('loads config from environment variables', () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.OPENAI_API_KEY = 'sk-test';
    process.env.PORT = '4000';

    const { config } = require('../../src/config');

    expect(config.databaseUrl).toBe('postgresql://test:test@localhost:5432/test');
    expect(config.openaiApiKey).toBe('sk-test');
    expect(config.port).toBe(4000);
  });

  it('uses default values when optional env vars are missing', () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.OPENAI_API_KEY = 'sk-test';
    delete process.env.PORT;

    const { config } = require('../../src/config');

    expect(config.port).toBe(3000);
    expect(config.workerPollIntervalMs).toBe(2000);
    expect(config.classificationConfidenceThreshold).toBe(0.6);
  });

  it('throws if required env vars are missing', () => {
    delete process.env.DATABASE_URL;
    delete process.env.OPENAI_API_KEY;

    expect(() => require('../../src/config')).toThrow();
  });
});
