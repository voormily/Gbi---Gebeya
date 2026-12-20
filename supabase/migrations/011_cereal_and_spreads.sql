-- GBI Gebeya  Add "Cereal and Spreads" subcategory & tighten local snacks description
-- Non-destructive, idempotent migration.
-- Run after 010_category_subcategories.sql.
-- 1. Add "Cereal and Spreads" under the top-level "food-and-snacks" category
INSERT INTO
  public.categories (name, slug, description, is_active, parent_id)
SELECT
  'Cereal and Spreads',
  'cereal-and-spreads',
  'Oats, cereal, peanut butter, and breakfast pantry items.',
  true,
  parent.id
FROM
  public.categories AS parent
WHERE
  parent.slug = 'food-and-snacks'
  AND parent.parent_id IS NULL ON CONFLICT DO NOTHING;

-- 2. Update description for local-ethiopian-snacks to reflect packaged snacks only
UPDATE public.categories
SET
  description = 'Kolo, dabo kolo, and local packaged snacks.'
WHERE
  slug = 'local-ethiopian-snacks'
  AND description IS DISTINCT
FROM
  'Kolo, dabo kolo, and local packaged snacks.';