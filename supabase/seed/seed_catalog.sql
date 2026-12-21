-- GBI Gebeya  Idempotent Campus Categories & Sample Products Seed (GGB-49)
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

-- Seed sample campus products once at least one approved seller exists in public.profiles.
DO $$
DECLARE
  v_seller_id uuid;
  v_textbooks_id uuid;
  v_electronics_id uuid;
  v_dorm_id uuid;
  v_clothing_id uuid;
  v_food_id uuid;
BEGIN
  SELECT id INTO v_seller_id
  FROM public.profiles
  WHERE seller_status = 'approved'
    AND account_status = 'active'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_seller_id IS NULL THEN
    RAISE NOTICE 'Categories seeded. Approve at least one seller profile and re-run seed_catalog.sql to seed sample products.';
    RETURN;
  END IF;

  SELECT id INTO v_textbooks_id FROM public.categories WHERE slug = 'textbooks';
  SELECT id INTO v_electronics_id FROM public.categories WHERE slug = 'electronics';
  SELECT id INTO v_dorm_id FROM public.categories WHERE slug = 'dorm-essentials';
  SELECT id INTO v_clothing_id FROM public.categories WHERE slug = 'clothing';
  SELECT id INTO v_food_id FROM public.categories WHERE slug = 'food-and-snacks';

  INSERT INTO public.products (
    id,
    seller_id,
    category_id,
    title,
    description,
    price,
    stock_quantity,
    image_url,
    is_featured,
    campus_pickup_available,
    seller_delivery_available,
    status
  )
  VALUES
    (
      '00000000-0000-4000-8000-000000000101',
      v_seller_id,
      v_electronics_id,
      'Wireless Noise-Isolating Study Headphones',
      'Over-ear Bluetooth headphones with 30-hour battery life, ideal for library study sessions.',
      2450.00,
      6,
      '/assets/products/electronics/wireless-over-ear-headphones.jpg',
      true,
      true,
      true,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000102',
      v_seller_id,
      v_electronics_id,
      'Campus Fitness & Study Smartwatch',
      'Tracks steps, alarms, and timer intervals between lectures. Includes USB magnetic charger.',
      3200.00,
      4,
      '/assets/products/clothing/minimalist-wristwatch-white.jpg',
      true,
      true,
      false,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000103',
      v_seller_id,
      v_dorm_id,
      'LED Desk Study Lamp (Warm & Cool Modes)',
      'Flexible neck desk lamp with 3 brightness levels and USB power cable for dorm desks.',
      950.00,
      10,
      '/assets/products/dorm-essentials/matte-grey-reading-lamp.jpg',
      true,
      true,
      true,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000104',
      v_seller_id,
      v_food_id,
      'Ethiopian Roast Coffee & Ceramic Mug Set',
      'Freshly roasted 250g Yirgacheffe ground coffee paired with a stoneware study mug.',
      680.00,
      12,
      '/assets/images/product-coffee-set.jpg',
      true,
      true,
      true,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000105',
      v_seller_id,
      v_clothing_id,
      'Campus Everyday Walking Sneakers',
      'Lightweight breathable sneakers in clean white, sizes 40–43 available.',
      2800.00,
      5,
      '/assets/products/clothing/red-knit-running-sneakers.jpg',
      false,
      true,
      false,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000106',
      v_seller_id,
      v_clothing_id,
      'Structured Campus Tote Handbag',
      'Fits a 14-inch laptop, notebooks, and water bottle with zippered inner pocket.',
      1450.00,
      7,
      '/assets/images/product-handbag.jpg',
      false,
      true,
      true,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000107',
      v_seller_id,
      v_dorm_id,
      'Woven Dorm Desk Organizer Basket',
      'Handwoven storage basket for chargers, stationery, and dorm shelf organization.',
      420.00,
      14,
      '/assets/images/product-basket.jpg',
      false,
      true,
      false,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000108',
      v_seller_id,
      v_textbooks_id,
      'Engineering Mathematics & Algorithms Study Bundle',
      'Cleanly annotated hardcover textbook pair for CS and Software Engineering courses.',
      750.00,
      3,
      '/assets/images/product-textbooks-stack.jpg',
      false,
      true,
      false,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000109',
      v_seller_id,
      v_electronics_id,
      'Anodized 6-in-1 USB-C Adapter Hub',
      'Compact aluminum USB-C multiport hub with 4K HDMI, 100W PD pass-through, two USB 3.0 ports, and SD/microSD readers.',
      2400.00,
      12,
      '/assets/products/electronics/usb-c-multiport-hub.jpg',
      true,
      true,
      true,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000110',
      v_seller_id,
      v_electronics_id,
      'TI-84 Plus CE Graphing Calculator',
      'High-resolution color graphing calculator in great condition, ideal for calculus, linear algebra, and engineering exams.',
      3450.00,
      5,
      '/assets/products/electronics/ti-84-graphing-calculator.jpg',
      true,
      true,
      true,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000111',
      v_seller_id,
      v_dorm_id,
      'Compact 1.2L Stainless Dorm Kettle',
      'Fast-boiling gooseneck electric kettle with detachable base, perfect for dorm coffee, tea, and late-night study sessions.',
      1650.00,
      4,
      '/assets/products/dorm-essentials/electric-dorm-kettle.jpg',
      true,
      true,
      false,
      'active'
    ),
    (
      '00000000-0000-4000-8000-000000000112',
      v_seller_id,
      v_dorm_id,
      'Foldable Matte LED Study Desk Lamp',
      'Slim articulated aluminum desk lamp with glare-free warm LED illumination for focused late-night reading.',
      1120.00,
      7,
      '/assets/products/dorm-essentials/foldable-led-desk-lamp.jpg',
      true,
      true,
      true,
      'active'
    )
  ON CONFLICT (id) DO UPDATE SET
    category_id = EXCLUDED.category_id,
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    price = EXCLUDED.price,
    stock_quantity = EXCLUDED.stock_quantity,
    image_url = EXCLUDED.image_url,
    is_featured = EXCLUDED.is_featured,
    campus_pickup_available = EXCLUDED.campus_pickup_available,
    seller_delivery_available = EXCLUDED.seller_delivery_available,
    status = EXCLUDED.status;
END $$;
