-- GBI Gebeya — Add optional image_url column to public.categories
-- Non-destructive, idempotent migration.
-- Run after 011_cereal_and_spreads.sql.
ALTER TABLE public.categories
ADD COLUMN IF NOT EXISTS image_url text;