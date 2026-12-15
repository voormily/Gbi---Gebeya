-- GBI Gebeya — Idempotent Campus Categories Seed (GGB-49)
-- Safe to run repeatedly; does not duplicate records or commit personal emails.

INSERT INTO public.categories (name, slug, description, is_active)
VALUES
  ('Textbooks', 'textbooks', 'Course textbooks, reference manuals, and study guides.', true),
  ('Electronics', 'electronics', 'Calculators, chargers, headphones, laptops, and accessories.', true),
  ('Dorm Essentials', 'dorm-essentials', 'Bedding, kettles, desk lamps, storage, and room supplies.', true),
  ('Clothing', 'clothing', 'Campus apparel, jackets, sportswear, and footwear.', true),
  ('Food & Snacks', 'food-and-snacks', 'Packaged snacks, coffee, and campus-approved treats.', true)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = EXCLUDED.is_active;
