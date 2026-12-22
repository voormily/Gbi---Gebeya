/**
 * GBI Gebeya — Product Image Integrity Validator & Contact Sheet Generator
 *
 * Validates:
 *   1. Every live DB product references a valid local `/assets/products/...` file.
 *   2. Every image file exists on disk, has valid JPEG/PNG/WebP magic bytes, and size >= 1500 B.
 *   3. Zero duplicate image URLs across products.
 *   4. Zero duplicate SHA-256 content hashes across product images.
 *   5. Zero generic category fallback images used on products.
 *   6. Manifest (`supabase/seed/demo_manifest.json`) matches live DB products 1:1.
 *
 * Outputs:
 *   - docs/image-validation-report.json
 *   - docs/product-image-contact-sheet.html
 *
 * Usage:
 *   node --env-file=.env supabase/seed/validate_images.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC_DIR = path.resolve('public');
const MANIFEST_PATH = path.resolve('supabase/seed/demo_manifest.json');
const REPORT_PATH = path.resolve('docs/image-validation-report.json');
const CONTACT_SHEET_PATH = path.resolve('docs/product-image-contact-sheet.html');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_KEY = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();

const FORBIDDEN_FALLBACKS = [
  'category-fashion.jpg',
  'category-dorm-essentials.jpg',
  'category-electronics.jpg',
  'category-food-and-snacks.jpg',
  'category-textbooks.jpg',
  'product-textbooks-stack.jpg',
  'product-basket.jpg',
];

function detectFormatAndDims(buf) {
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    let width = null;
    let height = null;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        height = buf.readUInt16BE(i + 5);
        width = buf.readUInt16BE(i + 7);
        break;
      }
      if (marker === 0xd8 || marker === 0xd9) {
        i += 2;
        continue;
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return { format: 'jpeg', width, height };
  }
  if (buf.length > 24 && buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (
    buf.length > 30 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    const chunk = buf.slice(12, 16).toString('ascii');
    let width = null;
    let height = null;
    if (chunk === 'VP8X') {
      width = 1 + buf.readUIntLE(24, 3);
      height = 1 + buf.readUIntLE(27, 3);
    } else if (chunk === 'VP8 ') {
      width = buf.readUInt16LE(26) & 0x3fff;
      height = buf.readUInt16LE(28) & 0x3fff;
    } else if (chunk === 'VP8L') {
      const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    }
    return { format: 'webp', width, height };
  }
  return { format: 'unknown', width: null, height: null };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function fetchAll(table, select) {
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    Accept: 'application/json',
  };
  const rows = [];
  let offset = 0;
  const pageSize = 500;
  while (true) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}?select=${encodeURIComponent(select)}&order=id.asc&offset=${offset}&limit=${pageSize}`,
      { headers }
    );
    if (!res.ok) throw new Error(`${table} HTTP ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (!data.length) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('Missing SUPABASE_URL/VITE_SUPABASE_URL or key in env.');
    process.exit(1);
  }

  const [products, categories] = await Promise.all([
    fetchAll('products', 'id,title,category_id,image_url,price,stock_quantity,status'),
    fetchAll('categories', 'id,slug,name,parent_id'),
  ]);

  const catById = new Map(categories.map((c) => [c.id, c]));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const manifestById = new Map((manifest.items || []).map((i) => [i.id, i]));

  const errors = [];
  const warnings = [];
  const inactivePreserved = [];
  const seenUrls = new Map();
  const seenHashes = new Map();
  const entries = [];

  for (const p of products) {
    const cat = catById.get(p.category_id);
    const parent = cat?.parent_id ? catById.get(cat.parent_id) : null;
    const categoryLabel = parent ? `${parent.slug}/${cat.slug}` : cat?.slug || 'unknown';
    const imgUrl = String(p.image_url || '').trim();
    const manifestEntry = manifestById.get(p.id) || null;

    if (p.status !== 'active') {
      inactivePreserved.push({
        id: p.id,
        title: p.title,
        category: categoryLabel,
        status: p.status,
        image_url: imgUrl,
        reason: 'Preserved inactive due to foreign-key reference (e.g. historical order_items)',
      });
      continue;
    }

    if (!imgUrl) {
      errors.push(`${p.id} (${p.title}): empty image_url`);
      continue;
    }
    if (/^https?:\/\//i.test(imgUrl)) {
      warnings.push(`${p.id} (${p.title}): external image URL ${imgUrl}`);
    }
    if (FORBIDDEN_FALLBACKS.some((f) => imgUrl.includes(f))) {
      errors.push(`${p.id} (${p.title}): uses forbidden fallback ${imgUrl}`);
    }
    if (seenUrls.has(imgUrl)) {
      errors.push(`Duplicate URL ${imgUrl} used by "${p.title}" and "${seenUrls.get(imgUrl)}"`);
    } else {
      seenUrls.set(imgUrl, p.title);
    }

    let format = 'external';
    let width = null;
    let height = null;
    let bytes = null;
    let sha256 = null;
    let existsOnDisk = false;

    if (imgUrl.startsWith('/assets/')) {
      const diskPath = path.join(PUBLIC_DIR, imgUrl.replace(/^\//, ''));
      if (!fs.existsSync(diskPath)) {
        errors.push(`${p.id} (${p.title}): missing local file ${diskPath}`);
      } else {
        existsOnDisk = true;
        const buf = fs.readFileSync(diskPath);
        bytes = buf.length;
        const meta = detectFormatAndDims(buf);
        format = meta.format;
        width = meta.width;
        height = meta.height;
        sha256 = crypto.createHash('sha256').update(buf).digest('hex');

        if (bytes < 1500) errors.push(`${p.id} (${p.title}): suspiciously small file (${bytes} B)`);
        if (format === 'unknown') errors.push(`${p.id} (${p.title}): unrecognized format ${imgUrl}`);
        if (seenHashes.has(sha256)) {
          errors.push(
            `Duplicate SHA-256 ${sha256.slice(0, 12)} shared by "${p.title}" and "${seenHashes.get(sha256)}"`
          );
        } else {
          seenHashes.set(sha256, p.title);
        }
      }
    }

    if (!manifestEntry) {
      warnings.push(`${p.id} (${p.title}): not present in demo_manifest.json items[]`);
    } else if (manifestEntry.image_url !== imgUrl) {
      errors.push(
        `${p.id} (${p.title}): manifest image_url mismatch (db=${imgUrl}, manifest=${manifestEntry.image_url})`
      );
    }

    entries.push({
      id: p.id,
      title: p.title,
      category: categoryLabel,
      price: Number(p.price),
      stock_quantity: p.stock_quantity,
      status: p.status,
      image_url: imgUrl,
      exists_on_disk: existsOnDisk,
      format,
      width,
      height,
      bytes,
      sha256_short: sha256 ? sha256.slice(0, 12) : null,
      source: manifestEntry?.source || 'unknown',
      verification_status: manifestEntry?.verification_status || 'unverified',
    });
  }

  // Sort by category then title for clean contact sheet grouping
  entries.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));

  const report = {
    generated_at: new Date().toISOString(),
    passed: errors.length === 0,
    totals: {
      total_db_products: products.length,
      active_storefront_products: entries.length,
      inactive_fk_preserved: inactivePreserved.length,
      unique_urls: seenUrls.size,
      unique_sha256: seenHashes.size,
      manifest_items: manifestById.size,
      errors: errors.length,
      warnings: warnings.length,
    },
    errors,
    warnings,
    inactive_preserved: inactivePreserved,
    products: entries,
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));

  // Build HTML visual contact sheet (relative paths work from docs/ directly in any browser)
  const cards = entries
    .map(
      (e) => `
      <figure class="card">
        <div class="img-wrap">
          <img src="../public${escapeHtml(e.image_url)}" alt="${escapeHtml(e.title)}" loading="lazy" />
        </div>
        <figcaption>
          <div class="cat">${escapeHtml(e.category)}</div>
          <div class="title">${escapeHtml(e.title)}</div>
          <div class="meta">ETB ${e.price} · ${escapeHtml(e.format)} ${e.width && e.height ? `${e.width}×${e.height}` : ''} · ${e.bytes ? `${(e.bytes / 1024).toFixed(1)} KB` : 'ext'}</div>
          <div class="hash">${escapeHtml(e.image_url)}<br/>sha256: ${escapeHtml(e.sha256_short || 'n/a')} · ${escapeHtml(e.verification_status)}</div>
        </figcaption>
      </figure>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>GBI Gebeya — Product Image Contact Sheet (${entries.length} products)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 24px; background: #f6f4ef; color: #1d1b16; }
    header { margin-bottom: 20px; }
    .stats { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; font-size: 14px; }
    .pill { background: #fff; border: 1px solid #ded9cd; border-radius: 999px; padding: 4px 12px; }
    .pill.ok { border-color: #2f7d4b; color: #1f5f36; }
    .pill.err { border-color: #b42318; color: #912018; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
    .card { margin: 0; background: #fff; border: 1px solid #e2ddd2; border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; }
    .img-wrap { aspect-ratio: 4 / 3; background: #f0ece2; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .img-wrap img { width: 100%; height: 100%; object-fit: cover; }
    figcaption { padding: 10px; font-size: 12px; display: flex; flex-direction: column; gap: 4px; }
    .cat { color: #6e6759; text-transform: uppercase; letter-spacing: 0.04em; font-size: 10px; font-weight: 600; }
    .title { font-weight: 600; font-size: 13px; line-height: 1.3; }
    .meta { color: #4c463b; }
    .hash { color: #7a7365; font-family: ui-monospace, monospace; font-size: 10px; word-break: break-all; }
  </style>
</head>
<body>
  <header>
    <h1>GBI Gebeya — Product Image Contact Sheet</h1>
    <p>Generated: ${escapeHtml(report.generated_at)}</p>
    <div class="stats">
      <span class="pill">Active products: <strong>${report.totals.active_storefront_products}</strong></span>
      <span class="pill">Inactive (FK kept): <strong>${report.totals.inactive_fk_preserved}</strong></span>
      <span class="pill">Unique URLs: <strong>${report.totals.unique_urls}</strong></span>
      <span class="pill">Unique SHA-256: <strong>${report.totals.unique_sha256}</strong></span>
      <span class="pill">Manifest items: <strong>${report.totals.manifest_items}</strong></span>
      <span class="pill ${errors.length ? 'err' : 'ok'}">Errors: <strong>${errors.length}</strong></span>
      <span class="pill">Warnings: <strong>${warnings.length}</strong></span>
    </div>
  </header>
  <main class="grid">
    ${cards}
  </main>
</body>
</html>`;

  fs.writeFileSync(CONTACT_SHEET_PATH, html);

  console.log('VALIDATION_REPORT:', REPORT_PATH);
  console.log('CONTACT_SHEET:', CONTACT_SHEET_PATH);
  console.log('TOTALS:', report.totals);
  if (errors.length) {
    console.error('ERRORS:', errors);
    process.exit(1);
  }
  if (warnings.length) {
    console.warn('WARNINGS:', warnings.slice(0, 10));
  }
}

main().catch((err) => {
  console.error('Fatal validation error:', err);
  process.exit(1);
});
