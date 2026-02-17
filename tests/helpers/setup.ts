// Set test environment variables BEFORE any module imports config
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://gently:gently_dev@localhost:5434/gently_extract_test';
process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || 'sk-test-key-not-real';
