-- ============================================================
-- SAFE MIGRATION: Add new columns to processes table
-- Run this in Supabase SQL Editor
-- These are all nullable / have defaults so existing rows safe
-- ============================================================

-- Add serial_number (text, optional label like "P01")
ALTER TABLE processes
  ADD COLUMN IF NOT EXISTS serial_number TEXT;

-- Add description
ALTER TABLE processes
  ADD COLUMN IF NOT EXISTS description TEXT;

-- Add benchmark output per hour (numeric, nullable)
ALTER TABLE processes
  ADD COLUMN IF NOT EXISTS benchmark_output_per_hour NUMERIC(10, 2);

-- Add difficulty_level (integer 1-5, default 3 = Medium)
ALTER TABLE processes
  ADD COLUMN IF NOT EXISTS difficulty_level INTEGER DEFAULT 3
  CHECK (difficulty_level BETWEEN 1 AND 5);

-- Add is_active (boolean, default true)
ALTER TABLE processes
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

-- ============================================================
-- VERIFY: Check the updated table structure
-- ============================================================
-- SELECT column_name, data_type, column_default
-- FROM information_schema.columns
-- WHERE table_name = 'processes'
-- ORDER BY ordinal_position;
