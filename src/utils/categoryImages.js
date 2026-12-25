/**
 * Category Display Order, Verified Photos, Icons & Placeholders (`categoryImages.js`)
 *
 * Centralizes visual mapping for top-level categories and subcategories:
 * - `CATEGORY_DISPLAY_ORDER`: canonical sort order for the 5 primary categories.
 * - `PRIMARY_CATEGORY_IMAGES` / `SUBCATEGORY_IMAGE_BY_SLUG` / `CATEGORY_IMAGE_BY_SLUG`: verified local images.
 * - `CATEGORY_ICON_BY_SLUG`: Material Symbols icon fallback per category slug.
 * - `NEUTRAL_CATEGORY_PLACEHOLDER` / `NEUTRAL_PRODUCT_PLACEHOLDER`: inline SVG fallbacks for missing/broken media.
 * - `sortTopLevelCategories`, `getOwnCategoryImage`, `getCategoryIcon`, `resolveCategoryImage`: helper selectors.
 */
export const CATEGORY_DISPLAY_ORDER = [
  'clothing',
  'dorm-essentials',
  'electronics',
  'food-and-snacks',
  'textbooks',
];

// Visually verified local images matched strictly to their own category/subcategory.
// Never falls back to the textbooks photo for unrelated categories.
export const PRIMARY_CATEGORY_IMAGES = {
  clothing: '/assets/images/category-fashion.jpg',
  'dorm-essentials': '/assets/images/category-dorm-essentials.jpg',
  electronics: '/assets/images/category-electronics.jpg',
  'food-and-snacks': '/assets/images/category-food-and-snacks.jpg',
  textbooks: '/assets/images/category-textbooks.jpg',
};

export const SUBCATEGORY_IMAGE_BY_SLUG = {
  shoes: '/assets/products/clothing/red-knit-running-sneakers.jpg',
  accessories: '/assets/images/product-handbag.jpg',
  lighting: '/assets/products/dorm-essentials/foldable-led-desk-lamp.jpg',
  'kitchen-and-cookware': '/assets/products/dorm-essentials/electric-dorm-kettle.jpg',
  decor: '/assets/images/product-basket.jpg',
  calculators: '/assets/products/electronics/ti-84-graphing-calculator.jpg',
  headphones: '/assets/products/electronics/wireless-over-ear-headphones.jpg',
  'chargers-and-power-banks': '/assets/products/electronics/usb-c-multiport-hub.jpg',
  'tea-and-coffee': '/assets/images/product-coffee-set.jpg',
};

export const CATEGORY_IMAGE_BY_SLUG = {
  ...PRIMARY_CATEGORY_IMAGES,
  ...SUBCATEGORY_IMAGE_BY_SLUG,
};

export const CATEGORY_ICON_BY_SLUG = {
  // Primary
  clothing: 'checkroom',
  'dorm-essentials': 'bed',
  electronics: 'devices',
  'food-and-snacks': 'fastfood',
  textbooks: 'menu_book',

  // Clothing
  't-shirts': 'apparel',
  shirts: 'checkroom',
  'pants-and-jeans': 'styler',
  'jackets-and-hoodies': 'dry_cleaning',
  shoes: 'steps',
  accessories: 'shopping_bag',

  // Dorm Essentials
  bedding: 'bed',
  'chairs-and-desks': 'chair',
  lighting: 'lightbulb',
  'kitchen-and-cookware': 'soup_kitchen',
  'storage-and-organizers': 'inventory_2',
  decor: 'potted_plant',

  // Electronics
  laptops: 'laptop_mac',
  phones: 'smartphone',
  'phone-accessories': 'phone_iphone',
  headphones: 'headphones',
  tablets: 'tablet_mac',
  'chargers-and-power-banks': 'battery_charging_full',
  calculators: 'calculate',

  // Food & Snacks
  'chips-and-crisps': 'fastfood',
  'biscuits-and-cookies': 'cookie',
  'chocolate-and-candy': 'bakery_dining',
  'nuts-and-dried-fruit': 'nutrition',
  'instant-noodles': 'ramen_dining',
  'soft-drinks': 'local_drink',
  'juice-and-water': 'water_drop',
  'tea-and-coffee': 'coffee',
  'local-ethiopian-snacks': 'takeout_dining',
  'cereal-and-spreads': 'breakfast_dining',

  // Textbooks
  engineering: 'engineering',
  'computer-science': 'code',
  'business-and-economics': 'trending_up',
  'medicine-and-health': 'medical_services',
  'natural-sciences': 'science',
  'law-and-social-science': 'gavel',
  'languages-and-literature': 'auto_stories',
  'study-guides': 'menu_book',
};

// Neutral placeholder SVG for categories without a dedicated photo
export const NEUTRAL_CATEGORY_PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Crect width='120' height='120' fill='%23ede8dc'/%3E%3Cg fill='%238c8473'%3E%3Crect x='34' y='34' width='22' height='22' rx='5'/%3E%3Crect x='64' y='34' width='22' height='22' rx='5'/%3E%3Crect x='34' y='64' width='22' height='22' rx='5'/%3E%3Crect x='64' y='64' width='22' height='22' rx='5'/%3E%3C/g%3E%3C/svg%3E";

// Neutral placeholder SVG for products with missing or broken images (never reuses a product or category photo)
export const NEUTRAL_PRODUCT_PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%23f3f0e8'/%3E%3Crect x='145' y='95' width='110' height='82' rx='10' fill='none' stroke='%239b9485' stroke-width='8'/%3E%3Ccircle cx='178' cy='125' r='9' fill='%239b9485'/%3E%3Cpath d='M155 167l32-30 24 22 18-16 17 24z' fill='%239b9485'/%3E%3Ctext x='200' y='215' text-anchor='middle' font-family='system-ui,sans-serif' font-size='15' fill='%23787166'%3EImage unavailable%3C/text%3E%3C/svg%3E";

export function sortTopLevelCategories(categories = []) {
  return [...categories].sort((a, b) => {
    const idxA = CATEGORY_DISPLAY_ORDER.indexOf(a.slug);
    const idxB = CATEGORY_DISPLAY_ORDER.indexOf(b.slug);
    const rankA = idxA === -1 ? CATEGORY_DISPLAY_ORDER.length : idxA;
    const rankB = idxB === -1 ? CATEGORY_DISPLAY_ORDER.length : idxB;
    if (rankA !== rankB) return rankA - rankB;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

/**
 * Returns the category's own verified image (DB image_url or its dedicated slug image),
 * or null if this subcategory does not have a dedicated photo yet.
 */
export function getOwnCategoryImage(category) {
  if (!category) return null;
  const ownUrl = typeof category.image_url === 'string' ? category.image_url.trim() : '';
  if (ownUrl) return ownUrl;
  return CATEGORY_IMAGE_BY_SLUG[category.slug] || null;
}

export function getCategoryIcon(category) {
  if (!category) return 'category';
  return CATEGORY_ICON_BY_SLUG[category.slug] || 'category';
}

export function resolveCategoryImage(category, categoriesById = null) {
  if (!category) return NEUTRAL_CATEGORY_PLACEHOLDER;

  const ownImg = getOwnCategoryImage(category);
  if (ownImg) return ownImg;

  if (category.parent_id && categoriesById) {
    const parent =
      categoriesById instanceof Map
        ? categoriesById.get(category.parent_id)
        : categoriesById[category.parent_id];
    if (parent) {
      const parentImg = getOwnCategoryImage(parent);
      if (parentImg) return parentImg;
    }
  }

  return NEUTRAL_CATEGORY_PLACEHOLDER;
}
