-- Add review_instructions column for user-guided re-evaluation
ALTER TABLE documents ADD COLUMN IF NOT EXISTS review_instructions TEXT;
