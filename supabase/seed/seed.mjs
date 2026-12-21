/**
 * GBI Gebeya — Curated Ethiopian University Marketplace Seeder
 *
 * Synchronizes 80 curated, realistic campus demo products across the 5 primary
 * categories (15 Clothing, 15 Dorm Essentials, 20 Electronics, 15 Food & Snacks,
 * 15 Textbooks) using unique local product images under public/assets/products/.
 *
 * Ownership & Safe Sync:
 *   - Uses deterministic UUIDs (SHA-256 v5-shaped from `gbi-gebeya-curated:<key>`).
 *   - Tracks seeder-owned product IDs in `supabase/seed/demo_manifest.json`.
 *   - Inserts missing curated items, updates changed curated items, and removes
 *     obsolete seeder-owned items only when positively listed in the manifest
 *     (and only after verifying a backup exists).
 *   - Never modifies or deletes genuine user-generated listings.
 *
 * Required env vars (never commit secrets):
 *   SUPABASE_URL               (falls back to VITE_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY  (service role key — bypasses RLS strictly for seeding)
 *
 * Optional env vars:
 *   SEED_SELLER_ID             (preferred approved seller UUID; used if only 1 exists or as primary)
 *   DRY_RUN                    (set to "true" to validate and preview sync plan without DB writes)
 *
 * Usage:
 *   node --env-file=.env supabase/seed/seed.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Configuration & Paths
// ---------------------------------------------------------------------------
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const PREFERRED_SELLER_ID = (process.env.SEED_SELLER_ID || '').trim();
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MANIFEST_PATH = path.resolve('supabase/seed/demo_manifest.json');
const BACKUP_DIR = path.resolve('supabase/seed/backups');
const PUBLIC_DIR = path.resolve('public');

const EXPECTED_PARENT_COUNTS = {
  clothing: 15,
  'dorm-essentials': 15,
  electronics: 20,
  'food-and-snacks': 15,
  textbooks: 15,
};

const FORBIDDEN_CATEGORY_FALLBACKS = [
  'category-fashion.jpg',
  'category-dorm-essentials.jpg',
  'category-electronics.jpg',
  'category-food-and-snacks.jpg',
  'category-textbooks.jpg',
  'product-textbooks-stack.jpg',
];

// ---------------------------------------------------------------------------
// Curated 80-Product Catalog (Direct ETB Pricing, Deterministic Stock, Unique Images)
// ---------------------------------------------------------------------------
const CURATED_CATALOG = [
  // =========================================================================
  // CLOTHING (15)
  // =========================================================================
  {
    key: 'cloth-white-crewneck-tee',
    parent: 'clothing',
    subcategory: 't-shirts',
    title: 'Plain White Cotton Crewneck T-Shirt',
    description: 'New breathable 100% cotton crewneck t-shirt (size M/L) for everyday campus wear.',
    price: 380,
    stock: 14,
    image_url: '/assets/products/clothing/white-crewneck-tshirt.jpg',
    is_featured: false,
  },
  {
    key: 'cloth-black-slim-tee',
    parent: 'clothing',
    subcategory: 't-shirts',
    title: 'Black Slim-Fit Cotton T-Shirt',
    description: 'New soft-washed black cotton t-shirt suitable for layering or daily classes.',
    price: 400,
    stock: 12,
    image_url: '/assets/products/clothing/black-slim-tshirt.jpg',
    is_featured: false,
  },
  {
    key: 'cloth-graphic-campus-tee',
    parent: 'clothing',
    subcategory: 't-shirts',
    title: 'Graphic Print Campus T-Shirt (Used)',
    description: 'Gently worn dark cotton graphic tee in clean condition, size L.',
    price: 280,
    stock: 4,
    image_url: '/assets/products/clothing/graphic-campus-tshirt.webp',
    is_featured: false,
  },
  {
    key: 'cloth-blue-black-check-shirt',
    parent: 'clothing',
    subcategory: 'shirts',
    title: 'Blue & Black Checkered Button-Down Shirt',
    description: 'Long-sleeve cotton flannel check shirt for cool Addis mornings and presentations.',
    price: 750,
    stock: 6,
    image_url: '/assets/products/clothing/blue-black-check-shirt.webp',
    is_featured: false,
  },
  {
    key: 'cloth-short-sleeve-shirt',
    parent: 'clothing',
    subcategory: 'shirts',
    title: 'Short-Sleeve Collared Casual Shirt',
    description: 'Lightweight collared casual shirt in neat condition, easy to pair with jeans.',
    price: 620,
    stock: 8,
    image_url: '/assets/products/clothing/short-sleeve-collared-shirt.webp',
    is_featured: false,
  },
  {
    key: 'cloth-plaid-button-shirt',
    parent: 'clothing',
    subcategory: 'shirts',
    title: 'Classic Plaid Casual Shirt (Second-Hand)',
    description: 'Clean second-hand plaid cotton shirt, size M, washed and ready for class.',
    price: 520,
    stock: 3,
    image_url: '/assets/products/clothing/plaid-button-down-shirt.webp',
    is_featured: false,
  },
  {
    key: 'cloth-navy-fleece-hoodie',
    parent: 'clothing',
    subcategory: 'jackets-and-hoodies',
    title: 'Navy Blue Fleece Pullover Hoodie',
    description: 'Warm fleece-lined pullover hoodie with front pocket, ideal for early 8am lectures.',
    price: 980,
    stock: 10,
    image_url: '/assets/products/clothing/navy-fleece-hoodie.jpg',
    is_featured: true,
  },
  {
    key: 'cloth-blue-denim-jacket',
    parent: 'clothing',
    subcategory: 'jackets-and-hoodies',
    title: 'Classic Blue Denim Jacket (Used)',
    description: 'Sturdy medium-wash denim trucker jacket in great second-hand condition, size M.',
    price: 1350,
    stock: 2,
    image_url: '/assets/products/clothing/blue-denim-jacket.jpg',
    is_featured: false,
  },
  {
    key: 'cloth-dark-wash-jeans',
    parent: 'clothing',
    subcategory: 'pants-and-jeans',
    title: 'Dark Indigo Slim-Fit Denim Jeans',
    description: 'Durable stretch dark-wash jeans (waist 32) built for everyday campus walking.',
    price: 1100,
    stock: 9,
    image_url: '/assets/products/clothing/dark-wash-jeans.jpg',
    is_featured: false,
  },
  {
    key: 'cloth-light-wash-jeans',
    parent: 'clothing',
    subcategory: 'pants-and-jeans',
    title: 'Light-Wash Straight Denim Jeans (Used)',
    description: 'Lightly worn straight-leg blue jeans (waist 30), clean hem and intact zipper.',
    price: 780,
    stock: 3,
    image_url: '/assets/products/clothing/light-wash-jeans.jpg',
    is_featured: false,
  },
  {
    key: 'cloth-red-knit-sneakers',
    parent: 'clothing',
    subcategory: 'shoes',
    title: 'Lightweight Knit Running Sneakers (EU 42)',
    description: 'Breathable cushioned running sneakers for campus walks and afternoon sports.',
    price: 2100,
    stock: 5,
    image_url: '/assets/products/clothing/red-knit-running-sneakers.jpg',
    is_featured: true,
  },
  {
    key: 'cloth-casual-trainers',
    parent: 'clothing',
    subcategory: 'shoes',
    title: 'Everyday Canvas Street Sneakers (EU 41)',
    description: 'Comfortable black-and-white canvas street sneakers, versatile for daily campus wear.',
    price: 1650,
    stock: 4,
    image_url: '/assets/products/clothing/casual-trainers-off-white.jpg',
    is_featured: false,
  },
  {
    key: 'cloth-campus-backpack',
    parent: 'clothing',
    subcategory: 'accessories',
    title: 'Compact Campus Daypack Backpack',
    description: 'Clean everyday backpack sized for notebooks, a 14-inch laptop, and a water bottle.',
    price: 1250,
    stock: 7,
    image_url: '/assets/products/clothing/campus-everyday-backpack.webp',
    is_featured: false,
  },
  {
    key: 'cloth-navy-baseball-cap',
    parent: 'clothing',
    subcategory: 'accessories',
    title: 'Navy Cotton Adjustable Baseball Cap',
    description: 'Plain breathable cotton cap with adjustable strap for sunny walks across campus.',
    price: 320,
    stock: 15,
    image_url: '/assets/products/clothing/navy-baseball-cap.jpg',
    is_featured: false,
  },
  {
    key: 'cloth-minimalist-wristwatch',
    parent: 'clothing',
    subcategory: 'accessories',
    title: 'Minimalist White Strap Wristwatch',
    description: 'Affordable analog-style student wristwatch for keeping track of exam time.',
    price: 850,
    stock: 6,
    image_url: '/assets/products/clothing/minimalist-wristwatch-white.jpg',
    is_featured: false,
  },

  // =========================================================================
  // DORM ESSENTIALS (15)
  // =========================================================================
  {
    key: 'dorm-single-foam-mattress',
    parent: 'dorm-essentials',
    subcategory: 'bedding',
    title: 'Single-Bed Dorm Foam Mattress (90x190cm)',
    description: 'Clean medium-firm single dorm mattress with removable cover, lightly used one semester.',
    price: 3400,
    stock: 2,
    image_url: '/assets/products/dorm-essentials/single-foam-mattress.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-cotton-bed-sheets',
    parent: 'dorm-essentials',
    subcategory: 'bedding',
    title: 'Single-Bed Cotton Sheet Set (Blue)',
    description: 'Soft breathable cotton bed sheet and matching pillowcase for standard dorm beds.',
    price: 680,
    stock: 10,
    image_url: '/assets/products/dorm-essentials/cotton-bed-sheets.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-fleece-blanket',
    parent: 'dorm-essentials',
    subcategory: 'bedding',
    title: 'Warm Fleece Dorm Blanket (150x200cm)',
    description: 'Thick cozy fleece blanket to keep warm during chilly Addis Ababa nights.',
    price: 890,
    stock: 8,
    image_url: '/assets/products/dorm-essentials/fleece-dorm-blanket.jpg',
    is_featured: true,
  },
  {
    key: 'dorm-microfiber-pillow',
    parent: 'dorm-essentials',
    subcategory: 'bedding',
    title: 'Standard Soft Microfiber Dorm Pillow',
    description: 'Supportive lightweight sleeping pillow in a clean white cotton outer cover.',
    price: 360,
    stock: 12,
    image_url: '/assets/products/dorm-essentials/microfiber-dorm-pillow.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-plastic-bucket',
    parent: 'dorm-essentials',
    subcategory: 'storage-and-organizers',
    title: '20L Heavy-Duty Dorm Water Bucket',
    description: 'Sturdy carry-handle dorm bucket for water storage and weekly laundry washing.',
    price: 240,
    stock: 18,
    image_url: '/assets/products/dorm-essentials/plastic-dorm-bucket.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-laundry-basket',
    parent: 'dorm-essentials',
    subcategory: 'storage-and-organizers',
    title: 'Ventilated Dorm Laundry Basket',
    description: 'Lightweight open-weave laundry hamper with side handles for carrying clothes.',
    price: 450,
    stock: 9,
    image_url: '/assets/products/dorm-essentials/laundry-basket.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-foldable-led-lamp',
    parent: 'dorm-essentials',
    subcategory: 'lighting',
    title: 'Foldable Matte LED Study Desk Lamp',
    description: 'Slim articulated aluminum desk lamp with glare-free warm LED light for night reading.',
    price: 780,
    stock: 7,
    image_url: '/assets/products/dorm-essentials/foldable-led-desk-lamp.jpg',
    is_featured: true,
  },
  {
    key: 'dorm-matte-reading-lamp',
    parent: 'dorm-essentials',
    subcategory: 'lighting',
    title: 'Adjustable Metal Reading Desk Lamp',
    description: 'Compact directional study lamp with stable base for shared dorm desks.',
    price: 620,
    stock: 6,
    image_url: '/assets/products/dorm-essentials/matte-grey-reading-lamp.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-electric-kettle',
    parent: 'dorm-essentials',
    subcategory: 'kitchen-and-cookware',
    title: '1.2L Stainless Electric Dorm Kettle',
    description: 'Fast-boiling stainless steel electric kettle with auto shut-off for tea, coffee, and noodles.',
    price: 1450,
    stock: 5,
    image_url: '/assets/products/dorm-essentials/electric-dorm-kettle.jpg',
    is_featured: true,
  },
  {
    key: 'dorm-insulated-water-bottle',
    parent: 'dorm-essentials',
    subcategory: 'kitchen-and-cookware',
    title: 'Insulated Stainless Water Bottle (750ml)',
    description: 'Leak-proof reusable steel bottle for carrying water to lectures and the library.',
    price: 420,
    stock: 15,
    image_url: '/assets/products/dorm-essentials/insulated-water-bottle.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-campus-lunch-box',
    parent: 'dorm-essentials',
    subcategory: 'kitchen-and-cookware',
    title: 'Snap-Lid Campus Meal Lunch Box',
    description: 'Reusable food container with secure latch lid for packed lunches or leftovers.',
    price: 290,
    stock: 14,
    image_url: '/assets/products/dorm-essentials/campus-lunch-box.webp',
    is_featured: false,
  },
  {
    key: 'dorm-mug-stand-set',
    parent: 'dorm-essentials',
    subcategory: 'kitchen-and-cookware',
    title: 'Dorm Mug Rack & Study Cup Set',
    description: 'Compact tabletop mug holder with cups for keeping dorm tea corners organized.',
    price: 340,
    stock: 8,
    image_url: '/assets/products/dorm-essentials/ceramic-mug-stand-set.webp',
    is_featured: false,
  },
  {
    key: 'dorm-stationery-organizer',
    parent: 'dorm-essentials',
    subcategory: 'storage-and-organizers',
    title: 'Zippered Stationery & Pen Organizer Case',
    description: 'Compact organizer pouch for pens, highlighters, ruler, and flash drives.',
    price: 220,
    stock: 20,
    image_url: '/assets/products/dorm-essentials/desk-stationery-organizer.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-study-lap-desk',
    parent: 'dorm-essentials',
    subcategory: 'chairs-and-desks',
    title: 'Compact Dorm Study Table (Used)',
    description: 'Sturdy compact wooden study desk in good condition for laptops and textbooks.',
    price: 1850,
    stock: 2,
    image_url: '/assets/products/dorm-essentials/foldable-study-lap-desk.jpg',
    is_featured: false,
  },
  {
    key: 'dorm-compact-desk-fan',
    parent: 'dorm-essentials',
    subcategory: 'chairs-and-desks',
    title: 'Compact 3-Speed Dorm Table Fan',
    description: 'Quiet tabletop electric fan for warm afternoons in shared dorm rooms.',
    price: 950,
    stock: 4,
    image_url: '/assets/products/dorm-essentials/compact-dorm-fan.jpg',
    is_featured: false,
  },

  // =========================================================================
  // ELECTRONICS (20)
  // =========================================================================
  {
    key: 'elec-used-dell-xps-13',
    parent: 'electronics',
    subcategory: 'laptops',
    title: 'Used Dell XPS 13 Student Laptop (i5, 8GB/256GB)',
    description: 'Second-hand 13-inch ultrabook in clean working order, great battery for coding and essays.',
    price: 26500,
    stock: 2,
    image_url: '/assets/products/electronics/dell-xps-13-laptop.webp',
    is_featured: true,
  },
  {
    key: 'elec-used-macbook-pro-14',
    parent: 'electronics',
    subcategory: 'laptops',
    title: 'Used MacBook Pro 14" (M1, 16GB/512GB)',
    description: 'Well-maintained student MacBook Pro with charger included, ideal for CS and media labs.',
    price: 34500,
    stock: 1,
    image_url: '/assets/products/electronics/macbook-pro-14-laptop.webp',
    is_featured: false,
  },
  {
    key: 'elec-used-lenovo-yoga',
    parent: 'electronics',
    subcategory: 'laptops',
    title: 'Used Lenovo Yoga 2-in-1 Laptop (i5, 8GB/256GB)',
    description: 'Reliable convertible student laptop with touchscreen and crisp keyboard for note-taking.',
    price: 19500,
    stock: 2,
    image_url: '/assets/products/electronics/lenovo-yoga-laptop.webp',
    is_featured: false,
  },
  {
    key: 'elec-used-huawei-matebook',
    parent: 'electronics',
    subcategory: 'laptops',
    title: 'Used Huawei MateBook X Pro (i5, 8GB/256GB)',
    description: 'Slim lightweight aluminum student laptop, tested and reset with fresh OS install.',
    price: 22000,
    stock: 1,
    image_url: '/assets/products/electronics/huawei-matebook-laptop.webp',
    is_featured: false,
  },
  {
    key: 'elec-ti84-graphing-calc',
    parent: 'electronics',
    subcategory: 'calculators',
    title: 'TI-84 Plus CE Graphing Calculator (Used)',
    description: 'Color-screen graphing calculator in great condition for calculus, physics, and engineering exams.',
    price: 2300,
    stock: 3,
    image_url: '/assets/products/electronics/ti-84-graphing-calculator.jpg',
    is_featured: true,
  },
  {
    key: 'elec-casio-scientific-calc',
    parent: 'electronics',
    subcategory: 'calculators',
    title: 'Casio Scientific Exam Calculator (Solar)',
    description: 'Dual-power scientific calculator approved for university math, chemistry, and engineering tests.',
    price: 550,
    stock: 12,
    image_url: '/assets/products/electronics/casio-scientific-calculator.jpg',
    is_featured: false,
  },
  {
    key: 'elec-wireless-over-ear-headphones',
    parent: 'electronics',
    subcategory: 'headphones',
    title: 'Wireless Over-Ear Study Headphones',
    description: 'Comfortable Bluetooth over-ear headphones with noise isolation for library study sessions.',
    price: 950,
    stock: 6,
    image_url: '/assets/products/electronics/wireless-over-ear-headphones.jpg',
    is_featured: true,
  },
  {
    key: 'elec-wireless-earbuds',
    parent: 'electronics',
    subcategory: 'headphones',
    title: 'True Wireless Bluetooth Earbuds',
    description: 'Compact pocket charging case earbuds with clear mic for online lectures and music.',
    price: 780,
    stock: 9,
    image_url: '/assets/products/electronics/wireless-earbuds-usb-c.webp',
    is_featured: false,
  },
  {
    key: 'elec-wired-earphones',
    parent: 'electronics',
    subcategory: 'headphones',
    title: 'In-Ear Wired Sports Earphones',
    description: 'Affordable everyday in-ear earphones with tangle-free cable and inline volume control.',
    price: 280,
    stock: 18,
    image_url: '/assets/products/electronics/wired-style-earphones.webp',
    is_featured: false,
  },
  {
    key: 'elec-usb-flash-drive-32gb',
    parent: 'electronics',
    subcategory: 'phone-accessories',
    title: 'SanDisk 32GB USB Flash Drive',
    description: 'Reliable 32GB thumb drive for transferring lab assignments, slides, and project reports.',
    price: 380,
    stock: 20,
    image_url: '/assets/products/electronics/usb-flash-drive-32gb.jpg',
    is_featured: false,
  },
  {
    key: 'elec-usbc-multiport-hub',
    parent: 'electronics',
    subcategory: 'phone-accessories',
    title: '6-in-1 USB-C Laptop Adapter Hub',
    description: 'Aluminum USB-C hub with HDMI, two USB-A ports, SD reader, and power delivery.',
    price: 890,
    stock: 8,
    image_url: '/assets/products/electronics/usb-c-multiport-hub.jpg',
    is_featured: false,
  },
  {
    key: 'elec-wireless-mouse',
    parent: 'electronics',
    subcategory: 'phone-accessories',
    title: 'Wireless Optical Computer Mouse',
    description: 'Compact 2.4GHz wireless mouse with USB receiver, ideal for CAD and spreadsheet work.',
    price: 480,
    stock: 11,
    image_url: '/assets/products/electronics/wireless-optical-mouse.jpg',
    is_featured: false,
  },
  {
    key: 'elec-usb-keyboard',
    parent: 'electronics',
    subcategory: 'phone-accessories',
    title: 'Full-Size USB Wired Keyboard (Used)',
    description: 'Clean tactile USB keyboard in good working order for dorm laptop setups.',
    price: 680,
    stock: 5,
    image_url: '/assets/products/electronics/compact-usb-keyboard.jpg',
    is_featured: false,
  },
  {
    key: 'elec-laptop-sleeve-bag',
    parent: 'electronics',
    subcategory: 'phone-accessories',
    title: 'Padded 15-Inch Laptop Shoulder Bag',
    description: 'Protective messenger-style laptop bag with front pocket for charger and notebooks.',
    price: 920,
    stock: 7,
    image_url: '/assets/products/electronics/padded-laptop-sleeve.jpg',
    is_featured: false,
  },
  {
    key: 'elec-portable-power-bank',
    parent: 'electronics',
    subcategory: 'chargers-and-power-banks',
    title: '10,000mAh Built-In Cable Power Bank',
    description: 'Compact backup battery pack with built-in USB-C/Lightning cables and LED percentage display.',
    price: 1150,
    stock: 10,
    image_url: '/assets/products/electronics/portable-power-bank.jpg',
    is_featured: false,
  },
  {
    key: 'elec-usb-c-wall-charger',
    parent: 'electronics',
    subcategory: 'chargers-and-power-banks',
    title: '20W Fast USB-C Phone Charger',
    description: 'Compact wall adapter with fast-charging support for modern smartphones and earbuds.',
    price: 450,
    stock: 14,
    image_url: '/assets/products/electronics/usb-c-wall-charger.webp',
    is_featured: false,
  },
  {
    key: 'elec-surge-extension-cord',
    parent: 'electronics',
    subcategory: 'chargers-and-power-banks',
    title: '4-Outlet Surge Extension Power Strip',
    description: 'Multi-socket extension cord with master switch for safely powering laptop and lamp in dorms.',
    price: 520,
    stock: 12,
    image_url: '/assets/products/electronics/surge-extension-cord.jpg',
    is_featured: false,
  },
  {
    key: 'elec-used-iphone-x',
    parent: 'electronics',
    subcategory: 'phones',
    title: 'Used iPhone X (64GB, Good Condition)',
    description: 'Clean student-owned iPhone X, unlocked with 84% battery health and screen protector.',
    price: 14500,
    stock: 1,
    image_url: '/assets/products/electronics/iphone-x-smartphone.webp',
    is_featured: false,
  },
  {
    key: 'elec-used-samsung-s8',
    parent: 'electronics',
    subcategory: 'phones',
    title: 'Used Samsung Galaxy S8 (64GB)',
    description: 'Affordable second-hand Android smartphone in clean condition, works with all local SIMs.',
    price: 8200,
    stock: 2,
    image_url: '/assets/products/electronics/samsung-galaxy-s8-phone.webp',
    is_featured: false,
  },
  {
    key: 'elec-silicone-phone-case',
    parent: 'electronics',
    subcategory: 'phone-accessories',
    title: 'Shockproof Silicone Smartphone Case',
    description: 'Soft-touch protective phone case with raised edges to guard against drops.',
    price: 250,
    stock: 16,
    image_url: '/assets/products/electronics/silicone-phone-case.webp',
    is_featured: false,
  },

  // =========================================================================
  // FOOD & SNACKS (15)
  // =========================================================================
  {
    key: 'food-roasted-barley-kolo',
    parent: 'food-and-snacks',
    subcategory: 'local-ethiopian-snacks',
    title: 'Roasted Barley Kolo (250g Pouch)',
    description: 'Crunchy traditional Ethiopian roasted barley mixed with lightly salted peanuts.',
    price: 90,
    stock: 25,
    image_url: '/assets/products/food-snacks/roasted-barley-kolo.jpg',
    is_featured: false,
  },
  {
    key: 'food-berbere-dabo-kolo',
    parent: 'food-and-snacks',
    subcategory: 'local-ethiopian-snacks',
    title: 'Spiced Berbere Dabo Kolo (200g Pack)',
    description: 'Bite-sized crunchy fried dough nuggets lightly spiced with Ethiopian berbere.',
    price: 85,
    stock: 24,
    image_url: '/assets/products/food-snacks/spiced-dabo-kolo.jpg',
    is_featured: false,
  },
  {
    key: 'food-roasted-chickpeas',
    parent: 'food-and-snacks',
    subcategory: 'local-ethiopian-snacks',
    title: 'Roasted Chickpeas / Shimbra (250g)',
    description: 'Dry-roasted crunchy Ethiopian chickpeas, high in protein for long study sessions.',
    price: 80,
    stock: 20,
    image_url: '/assets/products/food-snacks/roasted-chickpeas-shimbra.jpg',
    is_featured: false,
  },
  {
    key: 'food-salted-peanuts',
    parent: 'food-and-snacks',
    subcategory: 'nuts-and-dried-fruit',
    title: 'Roasted & Salted Peanuts (200g Bag)',
    description: 'Crunchy roasted salted peanuts in a resealable dorm snack pouch.',
    price: 95,
    stock: 22,
    image_url: '/assets/products/food-snacks/roasted-salted-peanuts.jpg',
    is_featured: false,
  },
  {
    key: 'food-chocolate-sandwich-cookies',
    parent: 'food-and-snacks',
    subcategory: 'biscuits-and-cookies',
    title: 'Cream-Filled Chocolate Biscuits (Pack)',
    description: 'Crisp cocoa sandwich biscuits with vanilla cream filling for tea breaks.',
    price: 45,
    stock: 32,
    image_url: '/assets/products/food-snacks/chocolate-sandwich-cookies.jpg',
    is_featured: false,
  },
  {
    key: 'food-digestive-cocoa-biscuits',
    parent: 'food-and-snacks',
    subcategory: 'biscuits-and-cookies',
    title: 'Cocoa Chip Digestive Biscuits (Pack)',
    description: 'Crunchy baked wheat biscuits with chocolate chips, convenient for dorm snacks.',
    price: 60,
    stock: 28,
    image_url: '/assets/products/food-snacks/digestive-cocoa-biscuits.jpg',
    is_featured: false,
  },
  {
    key: 'food-salted-tortilla-chips',
    parent: 'food-and-snacks',
    subcategory: 'chips-and-crisps',
    title: 'Sea Salt Crispy Tortilla Chips (150g)',
    description: 'Lightly salted crunchy corn tortilla chips in a shareable study-group bag.',
    price: 85,
    stock: 20,
    image_url: '/assets/products/food-snacks/salted-tortilla-chips.jpg',
    is_featured: false,
  },
  {
    key: 'food-nacho-cheese-chips',
    parent: 'food-and-snacks',
    subcategory: 'chips-and-crisps',
    title: 'Nacho Cheese Corn Chips (150g)',
    description: 'Savory cheese-seasoned crunchy corn chips for movie nights and study breaks.',
    price: 95,
    stock: 18,
    image_url: '/assets/products/food-snacks/nacho-cheese-chips.jpg',
    is_featured: false,
  },
  {
    key: 'food-milk-chocolate-bar',
    parent: 'food-and-snacks',
    subcategory: 'chocolate-and-candy',
    title: 'Smooth Chocolate Bar (100g)',
    description: 'Sealed 100g chocolate bar for a quick energy boost between lectures.',
    price: 110,
    stock: 25,
    image_url: '/assets/products/food-snacks/milk-chocolate-bar.jpg',
    is_featured: false,
  },
  {
    key: 'food-chicken-instant-noodles',
    parent: 'food-and-snacks',
    subcategory: 'instant-noodles',
    title: 'Chicken Flavor Instant Noodles (85g Pack)',
    description: 'Quick 3-minute chicken ramen noodles, easy to prepare with a dorm kettle.',
    price: 65,
    stock: 35,
    image_url: '/assets/products/food-snacks/chicken-instant-noodles.jpg',
    is_featured: false,
  },
  {
    key: 'food-spicy-ramen-noodles',
    parent: 'food-and-snacks',
    subcategory: 'instant-noodles',
    title: 'Spicy Vegetable Ramen Noodles (120g)',
    description: 'Hearty spicy instant noodle pack ideal for late-night dorm meals.',
    price: 95,
    stock: 30,
    image_url: '/assets/products/food-snacks/spicy-ramen-noodles.jpg',
    is_featured: false,
  },
  {
    key: 'food-bottled-mineral-water',
    parent: 'food-and-snacks',
    subcategory: 'juice-and-water',
    title: 'Still Bottled Mineral Water (1L)',
    description: 'Sealed 1-liter natural spring water bottle to stay hydrated during classes.',
    price: 30,
    stock: 40,
    image_url: '/assets/products/food-snacks/bottled-mineral-water.jpg',
    is_featured: false,
  },
  {
    key: 'food-lemon-lime-soda',
    parent: 'food-and-snacks',
    subcategory: 'soft-drinks',
    title: 'Lemon-Lime Sparkling Soda (330ml Can)',
    description: 'Crisp citrus soft drink in a chilled 330ml aluminum can.',
    price: 45,
    stock: 36,
    image_url: '/assets/products/food-snacks/lemon-lime-soda-can.jpg',
    is_featured: false,
  },
  {
    key: 'food-ethiopian-arabica-coffee',
    parent: 'food-and-snacks',
    subcategory: 'tea-and-coffee',
    title: 'Roasted Ethiopian Arabica Coffee (250g)',
    description: 'Freshly ground Yirgacheffe roast coffee ideal for dorm mornings and exam prep.',
    price: 190,
    stock: 16,
    image_url: '/assets/products/food-snacks/ethiopian-arabica-coffee.jpg',
    is_featured: true,
  },
  {
    key: 'food-black-tea-bags',
    parent: 'food-and-snacks',
    subcategory: 'tea-and-coffee',
    title: 'Classic Black Tea Bags (25-Count Box)',
    description: 'Box of 25 aromatic black tea bags for quick hot tea in your dorm room.',
    price: 75,
    stock: 22,
    image_url: '/assets/products/food-snacks/black-tea-bags-box.jpg',
    is_featured: false,
  },

  // =========================================================================
  // TEXTBOOKS (15)
  // =========================================================================
  {
    key: 'book-c-programming-language',
    parent: 'textbooks',
    subcategory: 'computer-science',
    title: 'The C Programming Language (Kernighan & Ritchie, Used)',
    description: 'Classic introductory programming textbook in clean used condition with minimal pencil notes.',
    price: 480,
    stock: 4,
    image_url: '/assets/products/textbooks/c-programming-language.jpg',
    is_featured: false,
  },
  {
    key: 'book-intro-to-algorithms',
    parent: 'textbooks',
    subcategory: 'computer-science',
    title: 'Introduction to Algorithms (CLRS, Used)',
    description: 'Essential Data Structures & Algorithms reference hardcover, lightly used.',
    price: 920,
    stock: 3,
    image_url: '/assets/products/textbooks/introduction-to-algorithms.jpg',
    is_featured: true,
  },
  {
    key: 'book-database-system-concepts',
    parent: 'textbooks',
    subcategory: 'computer-science',
    title: 'Database System Concepts (Silberschatz, Used)',
    description: 'Core university SQL & relational database textbook, intact binding and clean pages.',
    price: 750,
    stock: 4,
    image_url: '/assets/products/textbooks/database-system-concepts.jpg',
    is_featured: false,
  },
  {
    key: 'book-operating-system-concepts',
    parent: 'textbooks',
    subcategory: 'computer-science',
    title: 'Operating System Concepts (Used)',
    description: 'Standard CS operating systems textbook covering processes, memory, and file systems.',
    price: 720,
    stock: 3,
    image_url: '/assets/products/textbooks/operating-system-concepts.jpg',
    is_featured: false,
  },
  {
    key: 'book-computer-networking',
    parent: 'textbooks',
    subcategory: 'engineering',
    title: 'Computer Networking: A Top-Down Approach (Used)',
    description: 'Popular networking textbook covering TCP/IP, HTTP, routing, and wireless protocols.',
    price: 780,
    stock: 4,
    image_url: '/assets/products/textbooks/computer-networking.jpg',
    is_featured: false,
  },
  {
    key: 'book-engineering-mathematics',
    parent: 'textbooks',
    subcategory: 'engineering',
    title: 'Advanced Engineering Mathematics (Kreyszig, Used)',
    description: 'Comprehensive engineering math volume for differential equations, matrices, and transforms.',
    price: 850,
    stock: 5,
    image_url: '/assets/products/textbooks/engineering-mathematics.jpg',
    is_featured: false,
  },
  {
    key: 'book-discrete-mathematics',
    parent: 'textbooks',
    subcategory: 'natural-sciences',
    title: 'Discrete Mathematics and Its Applications (Rosen, Used)',
    description: 'Core first-year CS and math textbook covering logic, proofs, graphs, and combinatorics.',
    price: 680,
    stock: 5,
    image_url: '/assets/products/textbooks/discrete-mathematics.jpg',
    is_featured: false,
  },
  {
    key: 'book-calculus-early-transcendentals',
    parent: 'textbooks',
    subcategory: 'natural-sciences',
    title: 'Calculus: Early Transcendentals (Stewart, Used)',
    description: 'University Calculus I–III textbook with worked examples, clean used copy.',
    price: 820,
    stock: 4,
    image_url: '/assets/products/textbooks/calculus-early-transcendentals.jpg',
    is_featured: true,
  },
  {
    key: 'book-fundamentals-of-physics',
    parent: 'textbooks',
    subcategory: 'natural-sciences',
    title: 'Fundamentals of Physics (Halliday & Resnick, New)',
    description: 'New print edition covering mechanics, electromagnetism, optics, and modern physics.',
    price: 1250,
    stock: 6,
    image_url: '/assets/products/textbooks/fundamentals-of-physics.jpg',
    is_featured: false,
  },
  {
    key: 'book-organic-chemistry',
    parent: 'textbooks',
    subcategory: 'natural-sciences',
    title: 'Organic Chemistry (Used Textbook)',
    description: 'Clean second-hand organic chemistry textbook for science and pre-med students.',
    price: 740,
    stock: 3,
    image_url: '/assets/products/textbooks/organic-chemistry.jpg',
    is_featured: false,
  },
  {
    key: 'book-financial-accounting',
    parent: 'textbooks',
    subcategory: 'business-and-economics',
    title: 'Financial Accounting (Used University Edition)',
    description: 'Introductory accounting textbook covering balance sheets, ledgers, and cash flows.',
    price: 580,
    stock: 5,
    image_url: '/assets/products/textbooks/financial-accounting.jpg',
    is_featured: false,
  },
  {
    key: 'book-principles-of-economics',
    parent: 'textbooks',
    subcategory: 'business-and-economics',
    title: 'Principles of Economics (Mankiw, Used)',
    description: 'Well-kept microeconomics and macroeconomics introductory textbook.',
    price: 620,
    stock: 4,
    image_url: '/assets/products/textbooks/principles-of-economics.jpg',
    is_featured: false,
  },
  {
    key: 'book-probability-and-statistics',
    parent: 'textbooks',
    subcategory: 'business-and-economics',
    title: 'Introduction to Probability and Statistics (New)',
    description: 'New edition covering distributions, hypothesis testing, and regression analysis.',
    price: 940,
    stock: 6,
    image_url: '/assets/products/textbooks/probability-and-statistics.jpg',
    is_featured: false,
  },
  {
    key: 'book-academic-writing',
    parent: 'textbooks',
    subcategory: 'languages-and-literature',
    title: 'Academic Writing for University Students (Used)',
    description: 'Practical guide to structuring essays, research papers, and citations in English.',
    price: 420,
    stock: 7,
    image_url: '/assets/products/textbooks/academic-writing.jpg',
    is_featured: false,
  },
  {
    key: 'book-schaums-calculus-guide',
    parent: 'textbooks',
    subcategory: 'study-guides',
    title: 'Schaum\'s Outline of Calculus (Study Guide)',
    description: 'Solved-problems exam prep workbook with step-by-step calculus practice exercises.',
    price: 360,
    stock: 9,
    image_url: '/assets/products/textbooks/schaums-calculus-guide.jpg',
    is_featured: false,
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function deterministicUuid(seedText) {
  const hash = crypto.createHash('sha256').update(seedText).digest('hex');
  const version = '5';
  const variantNibble = ((Number.parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    version + hash.slice(13, 16),
    variantNibble + hash.slice(17, 20),
    hash.slice(20, 32),
  ].join('-');
}

function normalizeTitleKey(title) {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function validateEnv() {
  const missing = [];
  if (!SUPABASE_URL) missing.push('SUPABASE_URL (or VITE_SUPABASE_URL)');
  if (!SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');

  if (missing.length > 0) {
    console.error('Missing required environment variable(s):');
    for (const name of missing) console.error(`  - ${name}`);
    process.exit(1);
  }

  if (PREFERRED_SELLER_ID && !UUID_RE.test(PREFERRED_SELLER_ID)) {
    console.error(`SEED_SELLER_ID must be a valid UUID (got "${PREFERRED_SELLER_ID}").`);
    process.exit(1);
  }
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return { owned_product_ids: [] };
  }
  const raw = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  return {
    owned_product_ids: Array.isArray(raw.owned_product_ids) ? raw.owned_product_ids : [],
  };
}

function hasBackupFile() {
  if (!fs.existsSync(BACKUP_DIR)) return false;
  return fs.readdirSync(BACKUP_DIR).some((name) => name.endsWith('.json'));
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function detectImageFormat(buf) {
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) return 'jpeg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return 'png';
  }
  if (
    buf.length > 12 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return 'unknown';
}

function getLatestBackupRelativePath() {
  if (!fs.existsSync(BACKUP_DIR)) return null;
  const backups = fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort();
  if (!backups.length) return null;
  return `supabase/seed/backups/${backups[backups.length - 1]}`;
}

function validateCatalog(categories, approvedSellers) {
  const errors = [];
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));
  const catById = new Map(categories.map((c) => [c.id, c]));

  const seenTitles = new Set();
  const seenImages = new Set();
  const seenHashes = new Map();
  const seenKeys = new Set();
  const countsByParent = {};

  const resolvedProducts = [];

  for (let idx = 0; idx < CURATED_CATALOG.length; idx++) {
    const item = CURATED_CATALOG[idx];
    const label = `[#${idx + 1} ${item.key}]`;

    if (!item.key || seenKeys.has(item.key)) {
      errors.push(`${label} Duplicate or empty item.key`);
    }
    seenKeys.add(item.key);

    const title = String(item.title || '').trim();
    if (title.length < 2) {
      errors.push(`${label} Title must be at least 2 characters`);
    }
    const titleKey = normalizeTitleKey(title);
    if (seenTitles.has(titleKey)) {
      errors.push(`${label} Duplicate product title: "${title}"`);
    }
    seenTitles.add(titleKey);

    const desc = String(item.description || '').trim();
    if (desc.length < 15) {
      errors.push(`${label} Description is missing or too short`);
    }

    const price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) {
      errors.push(`${label} Price must be a positive ETB number (got ${item.price})`);
    }

    const stock = Number(item.stock);
    if (!Number.isInteger(stock) || stock < 1) {
      errors.push(`${label} Stock must be a positive integer (got ${item.stock})`);
    }

    const imgUrl = String(item.image_url || '').trim();
    if (!imgUrl.startsWith('/assets/products/')) {
      errors.push(`${label} Image must be a local /assets/products/... path (got "${imgUrl}")`);
    }
    if (FORBIDDEN_CATEGORY_FALLBACKS.some((bad) => imgUrl.includes(bad))) {
      errors.push(`${label} Uses forbidden category fallback image "${imgUrl}"`);
    }
    if (seenImages.has(imgUrl)) {
      errors.push(`${label} Duplicate image_url detected: "${imgUrl}"`);
    }
    seenImages.add(imgUrl);

    const diskPath = path.join(PUBLIC_DIR, imgUrl.replace(/^\//, ''));
    let fileHash = null;
    let fileFormat = 'unknown';
    let fileBytes = 0;
    if (!fs.existsSync(diskPath) || fs.statSync(diskPath).size < 1500) {
      errors.push(`${label} Missing or invalid image file on disk: ${diskPath}`);
    } else {
      const buf = fs.readFileSync(diskPath);
      fileBytes = buf.length;
      fileFormat = detectImageFormat(buf);
      if (fileFormat === 'unknown') {
        errors.push(`${label} Unsupported or corrupted image format: ${diskPath}`);
      }
      fileHash = crypto.createHash('sha256').update(buf).digest('hex');
      if (seenHashes.has(fileHash)) {
        errors.push(
          `${label} Duplicate image content (SHA-256 ${fileHash.slice(0, 12)}) matches ${seenHashes.get(fileHash)}`
        );
      } else {
        seenHashes.set(fileHash, `${item.key} (${imgUrl})`);
      }
    }

    const subCat = catBySlug.get(item.subcategory);
    const parentCat = catBySlug.get(item.parent);
    if (!parentCat || parentCat.parent_id !== null) {
      errors.push(`${label} Invalid top-level parent slug "${item.parent}"`);
    }
    if (!subCat || !subCat.parent_id) {
      errors.push(`${label} Subcategory "${item.subcategory}" not found or is not a child category`);
    } else {
      const actualParent = catById.get(subCat.parent_id);
      if (!actualParent || actualParent.slug !== item.parent) {
        errors.push(
          `${label} Subcategory "${item.subcategory}" belongs to "${actualParent?.slug}", expected "${item.parent}"`
        );
      }
    }

    countsByParent[item.parent] = (countsByParent[item.parent] || 0) + 1;

    const seller = approvedSellers[idx % approvedSellers.length];
    const id = deterministicUuid(`gbi-gebeya-curated:${item.key}`);

    resolvedProducts.push({
      id,
      seller_id: seller.user_id,
      category_id: subCat?.id,
      title,
      description: desc,
      price: Number(price.toFixed(2)),
      stock_quantity: stock,
      image_url: imgUrl,
      is_featured: Boolean(item.is_featured),
      campus_pickup_available: true,
      seller_delivery_available: Boolean(seller.delivery_available),
      status: 'active',
      _parent: item.parent,
      _subcategory: item.subcategory,
      _key: item.key,
      _image_sha256: fileHash,
      _image_format: fileFormat,
      _image_bytes: fileBytes,
    });
  }

  for (const [parentSlug, expectedCount] of Object.entries(EXPECTED_PARENT_COUNTS)) {
    const actual = countsByParent[parentSlug] || 0;
    if (actual !== expectedCount) {
      errors.push(`Parent "${parentSlug}" has ${actual} products, expected ${expectedCount}`);
    }
  }

  return { errors, countsByParent, resolvedProducts };
}

function productNeedsUpdate(existing, desired) {
  return (
    existing.seller_id !== desired.seller_id ||
    existing.category_id !== desired.category_id ||
    existing.title !== desired.title ||
    (existing.description || null) !== (desired.description || null) ||
    Number(existing.price) !== Number(desired.price) ||
    Number(existing.stock_quantity) !== Number(desired.stock_quantity) ||
    (existing.image_url || null) !== (desired.image_url || null) ||
    Boolean(existing.is_featured) !== Boolean(desired.is_featured) ||
    Boolean(existing.campus_pickup_available) !== Boolean(desired.campus_pickup_available) ||
    Boolean(existing.seller_delivery_available) !== Boolean(desired.seller_delivery_available) ||
    existing.status !== desired.status
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  validateEnv();

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(`GBI Gebeya Curated Seeder${DRY_RUN ? ' [DRY RUN]' : ''}...`);

  // 1. Load approved, active, non-admin sellers legitimately from DB
  const { data: sellerProfiles, error: spErr } = await supabase
    .from('seller_profiles')
    .select('user_id, store_name, approval_status, delivery_available')
    .eq('approval_status', 'approved')
    .order('created_at', { ascending: true });

  if (spErr) {
    console.error(`Failed to query seller_profiles: ${spErr.message}`);
    process.exit(1);
  }

  const { data: profileRows, error: profErr } = await supabase
    .from('profiles')
    .select('id, role, seller_status, account_status')
    .in(
      'id',
      (sellerProfiles || []).map((s) => s.user_id)
    );

  if (profErr) {
    console.error(`Failed to query profiles: ${profErr.message}`);
    process.exit(1);
  }

  const profileById = new Map((profileRows || []).map((p) => [p.id, p]));
  const approvedSellers = (sellerProfiles || []).filter((sp) => {
    const prof = profileById.get(sp.user_id);
    return (
      prof &&
      prof.role !== 'admin' &&
      prof.seller_status === 'approved' &&
      prof.account_status === 'active'
    );
  });

  if (approvedSellers.length === 0) {
    console.error('No approved active non-admin sellers found in seller_profiles/profiles.');
    process.exit(1);
  }

  // Put PREFERRED_SELLER_ID first if specified
  if (PREFERRED_SELLER_ID) {
    approvedSellers.sort((a, b) =>
      a.user_id === PREFERRED_SELLER_ID ? -1 : b.user_id === PREFERRED_SELLER_ID ? 1 : 0
    );
  }

  console.log(
    `Approved sellers (${approvedSellers.length}): ${approvedSellers
      .map((s) => `${s.store_name} (${s.user_id})`)
      .join(', ')}`
  );
  if (approvedSellers.length === 1) {
    console.log(
      '[info] Only 1 approved demo seller exists in this project; preserving single approved seller without fabricating UUIDs.'
    );
  }

  // 2. Load categories
  const { data: categories, error: catErr } = await supabase
    .from('categories')
    .select('id, name, slug, parent_id, is_active');

  if (catErr) {
    console.error(`Failed to load categories: ${catErr.message}`);
    process.exit(1);
  }

  // 3. Validate curated catalog (images, uniqueness, prices, categories, sellers)
  const { errors, countsByParent, resolvedProducts } = validateCatalog(
    categories || [],
    approvedSellers
  );

  if (errors.length > 0) {
    console.error(`\nData quality validation FAILED (${errors.length} error(s)):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(
    `Validation PASSED: ${resolvedProducts.length} curated products, 0 duplicate images, 0 duplicate titles.`
  );
  console.log('Distribution:', countsByParent);

  // 4. Inspect existing products and ownership manifest
  const manifest = loadManifest();
  const ownedIdSet = new Set(manifest.owned_product_ids);

  const { data: existingProducts, error: existingErr } = await supabase
    .from('products')
    .select(
      'id, seller_id, category_id, title, description, price, stock_quantity, image_url, is_featured, campus_pickup_available, seller_delivery_available, status'
    );

  if (existingErr) {
    console.error(`Failed to load existing products: ${existingErr.message}`);
    process.exit(1);
  }

  const existingById = new Map((existingProducts || []).map((p) => [p.id, p]));
  const desiredIdSet = new Set(resolvedProducts.map((p) => p.id));

  const toInsert = [];
  const toUpdate = [];
  const unchanged = [];
  const toDelete = [];
  const untouchedUserProducts = [];

  for (const desired of resolvedProducts) {
    const dbRow = existingById.get(desired.id);
    const {
      _parent,
      _subcategory,
      _key,
      _image_sha256,
      _image_format,
      _image_bytes,
      ...dbPayload
    } = desired;
    if (!dbRow) {
      toInsert.push({ payload: dbPayload, parent: _parent, subcategory: _subcategory });
    } else if (productNeedsUpdate(dbRow, dbPayload)) {
      toUpdate.push({ payload: dbPayload, parent: _parent, subcategory: _subcategory });
    } else {
      unchanged.push({ payload: dbPayload, parent: _parent, subcategory: _subcategory });
    }
  }

  for (const row of existingProducts || []) {
    if (desiredIdSet.has(row.id)) continue;
    if (ownedIdSet.has(row.id)) {
      toDelete.push(row);
    } else {
      untouchedUserProducts.push(row);
    }
  }

  console.log('\n==================== Sync Plan ====================');
  console.log(`Existing DB products:     ${existingProducts?.length || 0}`);
  console.log(`Manifest owned IDs:       ${ownedIdSet.size}`);
  console.log(`Curated target products:  ${resolvedProducts.length}`);
  console.log(`  + Insert (new):         ${toInsert.length}`);
  console.log(`  ~ Update (changed):     ${toUpdate.length}`);
  console.log(`  = Unchanged:            ${unchanged.length}`);
  console.log(`  - Delete (obsolete):    ${toDelete.length}`);
  console.log(`  * Untouched (user):     ${untouchedUserProducts.length}`);

  if (toInsert.length > 0) {
    console.log('\nSample insertions (first 10):');
    for (const x of toInsert.slice(0, 10)) {
      console.log(
        `  + [${x.parent}/${x.subcategory}] ${x.payload.title} | ETB ${x.payload.price} | stock=${x.payload.stock_quantity} | ${x.payload.image_url}`
      );
    }
  }
  if (toUpdate.length > 0) {
    console.log('\nPlanned updates (first 10):');
    for (const x of toUpdate.slice(0, 10)) {
      console.log(`  ~ [${x.parent}/${x.subcategory}] ${x.payload.title}`);
    }
  }
  if (toDelete.length > 0) {
    console.log('\nSample obsolete demo deletions (first 10):');
    for (const x of toDelete.slice(0, 10)) {
      console.log(`  - ${x.id} | ${x.title}`);
    }
  }

  if (DRY_RUN) {
    console.log('\n[DRY RUN] No database writes or manifest changes performed.');
    return;
  }

  // 5. Safety guard before deleting obsolete seeder records
  if (toDelete.length > 0 && !hasBackupFile()) {
    console.error(
      `Refusing to delete ${toDelete.length} obsolete demo records: no backup JSON found in ${BACKUP_DIR}.`
    );
    process.exit(1);
  }

  // 6. Apply insertions & updates
  const upsertRows = [...toInsert.map((x) => x.payload), ...toUpdate.map((x) => x.payload)];
  if (upsertRows.length > 0) {
    const { error: upsertErr } = await supabase
      .from('products')
      .upsert(upsertRows, { onConflict: 'id' });

    if (upsertErr) {
      console.error(`Upsert failed: ${upsertErr.message}`);
      process.exit(1);
    }
  }

  // 7. Delete positively identified obsolete seeder records in chunks (FK-safe fallback to deactivate)
  const deactivated = [];
  if (toDelete.length > 0) {
    const deleteIds = toDelete.map((r) => r.id);
    const chunkSize = 100;
    for (let i = 0; i < deleteIds.length; i += chunkSize) {
      const chunk = deleteIds.slice(i, i + chunkSize);
      const { error: delErr } = await supabase.from('products').delete().in('id', chunk);
      if (delErr) {
        if (delErr.code === '23503') {
          for (const singleId of chunk) {
            const { error: singleErr } = await supabase.from('products').delete().eq('id', singleId);
            if (singleErr?.code === '23503') {
              await supabase.from('products').update({ status: 'inactive' }).eq('id', singleId);
              deactivated.push(singleId);
            } else if (singleErr) {
              console.error(`Delete failed for ${singleId}: ${singleErr.message}`);
              process.exit(1);
            }
          }
        } else {
          console.error(`Delete failed at chunk ${i}: ${delErr.message}`);
          process.exit(1);
        }
      }
    }
  }

  // 8. Persist updated centralized ownership & image manifest
  const manifestItems = resolvedProducts.map((p) => ({
    id: p.id,
    key: p._key,
    title: p.title,
    category: `${p._parent}/${p._subcategory}`,
    image_url: p.image_url,
    sha256: p._image_sha256,
    format: p._image_format,
    bytes: p._image_bytes,
    source: 'curated-local-asset',
    attribution: 'GBI Gebeya curated catalog asset (local public/assets/products/)',
    verification_status: 'verified-unique-local',
  }));
  const nextManifest = {
    updated_at: new Date().toISOString(),
    source_backup: getLatestBackupRelativePath() || 'supabase/seed/backups/products-backup-2026-12-21.json',
    total_products: manifestItems.length,
    owned_product_ids: resolvedProducts.map((p) => p.id),
    items: manifestItems,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2));

  console.log('\n==================== Sync Complete ====================');
  console.log(
    `Inserted=${toInsert.length}, Updated=${toUpdate.length}, Unchanged=${unchanged.length}, Deleted=${toDelete.length - deactivated.length}, Deactivated(FK)=${deactivated.length}, UntouchedUser=${untouchedUserProducts.length}`
  );
  console.log(`Manifest updated: ${MANIFEST_PATH} (${nextManifest.owned_product_ids.length} IDs)`);
}

main().catch((err) => {
  console.error('Fatal seed error:', err);
  process.exit(1);
});
