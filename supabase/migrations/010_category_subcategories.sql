-- GBI Gebeya  Add parent_id hierarchy & seed subcategories
-- Non-destructive, idempotent migration. Does not duplicate or delete
-- the 5 existing top-level categories:
--   Clothing, Dorm Essentials, Electronics, Food & Snacks, Textbooks.
-- Run after 001_core_tables.sql .. 009_google_oauth_profile_metadata.sql.

-- 1. Add nullable parent_id column if it does not already exist
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_categories_parent_id
  ON public.categories (parent_id);

-- 2. Insert subcategories under the matching top-level parent category.
--    Uses ON CONFLICT DO NOTHING so re-running never duplicates or fails on
--    either the UNIQUE(name) or UNIQUE(slug) constraints.
INSERT INTO public.categories (name, slug, description, is_active, parent_id)
SELECT
  sub.name,
  sub.slug,
  sub.description,
  true,
  parent.id
FROM (
  VALUES
    -- Clothing
    ('clothing', 'T-Shirts', 't-shirts', 'Everyday cotton tees, graphic shirts, and casual tops.'),
    ('clothing', 'Shirts', 'shirts', 'Button-down shirts, collared shirts, and smart-casual wear.'),
    ('clothing', 'Pants and Jeans', 'pants-and-jeans', 'Jeans, chinos, joggers, and everyday campus trousers.'),
    ('clothing', 'Jackets and Hoodies', 'jackets-and-hoodies', 'Hoodies, sweatshirts, light jackets, and layering pieces.'),
    ('clothing', 'Shoes', 'shoes', 'Sneakers, casual footwear, running shoes, and sandals.'),
    ('clothing', 'Accessories', 'accessories', 'Campus bags, caps, sunglasses, belts, and everyday accessories.'),

    -- Dorm Essentials
    ('dorm-essentials', 'Bedding', 'bedding', 'Bed sheets, pillows, blankets, and dorm mattress essentials.'),
    ('dorm-essentials', 'Chairs and Desks', 'chairs-and-desks', 'Study chairs, compact desks, stools, and seating.'),
    ('dorm-essentials', 'Lighting', 'lighting', 'Desk lamps, LED reading lights, and warm room lighting.'),
    ('dorm-essentials', 'Kitchen and Cookware', 'kitchen-and-cookware', 'Electric kettles, mugs, utensils, pots, and food prep items.'),
    ('dorm-essentials', 'Storage and Organizers', 'storage-and-organizers', 'Baskets, bins, desk organizers, and space-saving shelves.'),
    ('dorm-essentials', 'Decor', 'decor', 'Posters, mirrors, plants, rugs, and cozy dorm decor.'),

    -- Electronics
    ('electronics', 'Laptops', 'laptops', 'Student laptops, ultrabooks, and study workstations.'),
    ('electronics', 'Phones', 'phones', 'Smartphones, budget devices, and everyday handsets.'),
    ('electronics', 'Phone Accessories', 'phone-accessories', 'Cases, screen protectors, stands, mounts, and cables.'),
    ('electronics', 'Headphones', 'headphones', 'Over-ear headphones, earbuds, and study audio gear.'),
    ('electronics', 'Tablets', 'tablets', 'Tablets and e-readers for notes, PDFs, and media.'),
    ('electronics', 'Chargers and Power Banks', 'chargers-and-power-banks', 'Fast chargers, USB-C adapters, and portable power banks.'),
    ('electronics', 'Calculators', 'calculators', 'Scientific and graphing calculators for exams and coursework.'),

    -- Food & Snacks
    ('food-and-snacks', 'Chips and Crisps', 'chips-and-crisps', 'Potato chips, tortilla crisps, and savory bagged snacks.'),
    ('food-and-snacks', 'Biscuits and Cookies', 'biscuits-and-cookies', 'Sweet biscuits, crackers, wafers, and cookies.'),
    ('food-and-snacks', 'Chocolate and Candy', 'chocolate-and-candy', 'Chocolate bars, gummies, mints, and sweet treats.'),
    ('food-and-snacks', 'Nuts and Dried Fruit', 'nuts-and-dried-fruit', 'Peanuts, almonds, trail mixes, raisins, and dried fruits.'),
    ('food-and-snacks', 'Instant Noodles', 'instant-noodles', 'Quick-cook ramen, cup noodles, and pantry meal packs.'),
    ('food-and-snacks', 'Soft Drinks', 'soft-drinks', 'Sparkling sodas, colas, energy drinks, and canned beverages.'),
    ('food-and-snacks', 'Juice and Water', 'juice-and-water', 'Bottled water, fruit juices, and refreshing non-carbonated drinks.'),
    ('food-and-snacks', 'Tea and Coffee', 'tea-and-coffee', 'Ground coffee, instant coffee, black tea, and herbal infusions.'),
    ('food-and-snacks', 'Local Ethiopian Snacks', 'local-ethiopian-snacks', 'Kolo, dabo kolo, local breads, and sambusa-style campus snacks.'),

    -- Textbooks
    ('textbooks', 'Engineering', 'engineering', 'Civil, mechanical, electrical, and core engineering textbooks.'),
    ('textbooks', 'Computer Science', 'computer-science', 'Algorithms, systems, databases, AI, and programming textbooks.'),
    ('textbooks', 'Business and Economics', 'business-and-economics', 'Accounting, finance, management, marketing, and economics texts.'),
    ('textbooks', 'Medicine and Health', 'medicine-and-health', 'Anatomy, physiology, pharmacology, nursing, and medical references.'),
    ('textbooks', 'Natural Sciences', 'natural-sciences', 'Physics, chemistry, biology, and mathematics textbooks.'),
    ('textbooks', 'Law and Social Science', 'law-and-social-science', 'Law, sociology, psychology, history, and political science texts.'),
    ('textbooks', 'Languages and Literature', 'languages-and-literature', 'Grammar, writing, linguistics, and classic literature books.'),
    ('textbooks', 'Study Guides', 'study-guides', 'Exam prep workbooks, solution manuals, and concise study guides.')
) AS sub(parent_slug, name, slug, description)
JOIN public.categories AS parent
  ON parent.slug = sub.parent_slug
 AND parent.parent_id IS NULL
ON CONFLICT DO NOTHING;

-- 3. Notify if any expected top-level parent category was not found
DO $$
DECLARE
  v_missing text[];
BEGIN
  SELECT array_agg(expected.slug ORDER BY expected.slug)
  INTO v_missing
  FROM (
    VALUES
      ('clothing'),
      ('dorm-essentials'),
      ('electronics'),
      ('food-and-snacks'),
      ('textbooks')
  ) AS expected(slug)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.categories c
    WHERE c.slug = expected.slug
      AND c.parent_id IS NULL
  );

  IF v_missing IS NOT NULL THEN
    RAISE NOTICE 'Missing top-level parent categories (subcategories skipped for these): %', array_to_string(v_missing, ', ');
  END IF;
END $$;
