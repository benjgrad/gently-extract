-- 004_original_file.sql
-- Add original_file_path column to documents for serving source files in the UI

ALTER TABLE documents ADD COLUMN IF NOT EXISTS original_file_path TEXT;
