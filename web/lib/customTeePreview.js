/**
 * Ringkasan pesanan Custom Tees sebagai satu gambar PNG.
 * ---------------------------------------------------------------------------
 * Dipakai tombol "Preview Pesanan" di daftar pesanan Custom Tees. Hasilnya satu
 * halaman berisi:
 *   - identitas pesanan (kode, tanggal, status, customer, produk, ukuran, warna)
 *   - preview keempat sisi kaos lengkap dengan objek desainnya
 *   - daftar aset yang dipakai dari website Daneswara (font & clip art)
 *
 * Digambar langsung dengan Canvas 2D (bukan html2canvas) supaya hasilnya tajam,
 * ukurannya konsisten, dan pewarnaan kaos (mask + multiply) tetap benar.
 */
import { canvasSafeUrl } from './media';

const MOCKUPS = {
  Depan: '/mockups/depan.webp',
  Belakang: '/mockups/belakang.webp',
  'Lengan Kiri': '/mockups/lengan-kiri.webp',
  'Lengan Kanan': '/mockups/lengan-kanan.webp',
};
const MOCKUP_MASKS = {
  Depan: '/mockups/depan-mask.webp',
  Belakang: '/mockups/belakang-mask.webp',
  'Lengan Kiri': '/mockups/lengan-kiri-mask.webp',
  'Lengan Kanan': '/mockups/lengan-kanan-mask.webp',
};
const VIEW_KEY = { Depan: 'front', Belakang: 'back', 'Lengan Kiri': 'left', 'Lengan Kanan': 'right' };
export const PREVIEW_VIEWS = ['Depan', 'Belakang', 'Lengan Kiri', 'Lengan Kanan'];

const W = 1080;
const PAD = 48;
const INK = '#18181b';
const MUTED = '#71717a';
const LINE = '#e4e4e7';
const BRAND = '#f5b301';

const imageCache = new Map();

function loadImage(url) {
  const src = canvasSafeUrl(url);
  if (!src) return Promise.reject(new Error('no url'));
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`gagal memuat ${src}`));
    img.src = src;
  });
  imageCache.set(src, p);
  return p;
}

/** Pilih mockup admin untuk tampilan+warna; null = pakai mockup bawaan + tint. */
function pickMockup(rows, view, hex) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const key = VIEW_KEY[view];
  const list = rows.filter((m) => m.view === key && m.image_url);
  if (!list.length) return null;
  const want = String(hex || '').toLowerCase();
  const exact = list.find((m) => String(m.color_hex || '').toLowerCase() === want);
  const row = exact || list[0];
  return { src: row.file_href || row.image_url, exact: !!exact };
}

/** Mockup kaos yang sudah diwarnai (mask + multiply), sebagai canvas. */
async function buildShirt(view, hex, mockups) {
  const mk = pickMockup(mockups, view, hex);
  const img = await loadImage(mk?.src || MOCKUPS[view]);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const white = String(hex || '#ffffff').toLowerCase() === '#ffffff';
  if (!white && !mk?.exact) {
    try {
      const mask = await loadImage(MOCKUP_MASKS[view]);
      const tint = document.createElement('canvas');
      tint.width = canvas.width;
      tint.height = canvas.height;
      const tctx = tint.getContext('2d');
      tctx.fillStyle = hex;
      tctx.fillRect(0, 0, tint.width, tint.height);
      tctx.globalCompositeOperation = 'destination-in';
      tctx.drawImage(mask, 0, 0, tint.width, tint.height);
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(tint, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    } catch {
      /* mask gagal dimuat: biarkan mockup aslinya */
    }
  }
  return canvas;
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Teks melengkung: tiap huruf diputar mengikuti busur lingkaran. */
function drawCurvedText(ctx, text, curve, fontSize, color, font, bold, italic) {
  const clean = String(text || '').replace(/\s*\n+\s*/g, ' ');
  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}${bold ? 800 : 500} ${fontSize}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(clean);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const theta = (Math.abs(curve) * Math.PI) / 180;
  if (!total || theta < 0.02) {
    ctx.fillText(clean, 0, 0);
    ctx.restore();
    return;
  }
  const R = total / theta;
  const up = curve > 0;
  let acc = 0;
  for (let i = 0; i < chars.length; i += 1) {
    const mid = acc + widths[i] / 2;
    acc += widths[i];
    const angle = -theta / 2 + (mid / total) * theta;
    ctx.save();
    if (up) {
      ctx.translate(R * Math.sin(angle), R * (1 - Math.cos(angle)));
      ctx.rotate(angle);
    } else {
      ctx.translate(R * Math.sin(angle), -R * (1 - Math.cos(angle)));
      ctx.rotate(-angle);
    }
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** Gambar satu objek desain pada posisi relatif terhadap kotak kaos. */
async function drawLayer(ctx, layer, box) {
  const { x, y, w, h } = box;
  const cx = x + (Number(layer.cx) || 50) / 100 * w;
  const cy = y + (Number(layer.cy) || 50) / 100 * h;
  const rot = ((Number(layer.rot) || 0) * Math.PI) / 180;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  if (layer.type === 'text') {
    const fontSize = Math.max(6, ((Number(layer.wPct) || 12) / 100) * h);
    const color = layer.color || '#111111';
    if (Number(layer.curve)) {
      drawCurvedText(ctx, layer.text, Number(layer.curve), fontSize, color, layer.font, layer.bold, layer.italic);
    } else {
      ctx.font = `${layer.italic ? 'italic ' : ''}${layer.bold ? 800 : 500} ${fontSize}px ${layer.font}`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = String(layer.text || ' ').split('\n');
      const lh = fontSize * 1.15;
      const startY = -((lines.length - 1) * lh) / 2;
      lines.forEach((ln, i) => ctx.fillText(ln, 0, startY + i * lh));
    }
  } else if (layer.src) {
    try {
      const img = await loadImage(layer.src);
      const lw = ((Number(layer.wPct) || 38) / 100) * w;
      const lh = lw * ((img.naturalHeight || img.height) / (img.naturalWidth || img.width));
      ctx.drawImage(img, -lw / 2, -lh / 2, lw, lh);
    } catch {
      /* gambar gagal dimuat: lewati */
    }
  }
  ctx.restore();
}

/** Nama font yang mudah dibaca dari nilai CSS font-family. */
function fontLabel(font) {
  const first = String(font || '').split(',')[0].trim().replace(/^["']|["']$/g, '');
  return first || 'Default';
}

/** Kumpulkan aset Daneswara yang dipakai desain (font & clip art). */
export function collectDesignAssets(design, fontNameByFamily = {}) {
  const fonts = new Set();
  const cliparts = new Set();
  const views = design && typeof design === 'object' ? design : {};
  Object.values(views).forEach((layers) => {
    (Array.isArray(layers) ? layers : []).forEach((l) => {
      if (!l) return;
      if (l.type === 'text') {
        const fam = fontLabel(l.font);
        fonts.add(fontNameByFamily[fam] || fam);
      } else if (l.src && String(l.src).includes('/cliparts/')) {
        cliparts.add(l.name || 'Clip art');
      }
    });
  });
  return { fonts: Array.from(fonts), cliparts: Array.from(cliparts) };
}

/**
 * Render ringkasan pesanan menjadi Blob PNG.
 * @param {object} order  hasil GET /api/custom-tees/orders/:id
 * @param {object} opts   { settings, mockups, fontNameByFamily }
 */
export async function renderCustomTeeOrderPng(order, opts = {}) {
  const { settings = {}, mockups = [], fontNameByFamily = {} } = opts;
  if (document.fonts?.ready) {
    try { await document.fonts.ready; } catch { /* abaikan */ }
  }

  const design = order?.design || {};
  const views = design.views || design;
  const color = design.color || { name: order?.color_name, hex: order?.color_hex };
  const hex = color?.hex || order?.color_hex || '#ffffff';

  // ---- siapkan gambar kaos per sisi ----
  const shirts = {};
  await Promise.all(
    PREVIEW_VIEWS.map(async (v) => {
      try { shirts[v] = await buildShirt(v, hex, mockups); } catch { shirts[v] = null; }
    }),
  );

  // ---- ukuran kanvas ----
  const HEADER_H = 132;
  const INFO_H = 250;
  const TILE_W = (W - PAD * 2 - 24) / 2;
  const TILE_H = 330;
  const GRID_H = TILE_H * 2 + 24;
  const assets = collectDesignAssets(views, fontNameByFamily);

  // Tinggi bagian aset dihitung dari isi sebenarnya supaya tidak ada ruang
  // kosong besar sebelum footer.
  const measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = '500 15px Inter, Arial, sans-serif';
  const clipartLines = assets.cliparts.length
    ? wrapText(measureCtx, assets.cliparts.join(', '), W - PAD * 2 - 90).slice(0, 3)
    : [];
  const ASSET_H = 30 + 26 + (clipartLines.length ? 26 + clipartLines.length * 22 : 0) + 26;
  const FOOTER_H = 64;
  const H = HEADER_H + INFO_H + GRID_H + ASSET_H + FOOTER_H;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // latar
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // ---- header ----
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, HEADER_H);
  ctx.fillStyle = BRAND;
  ctx.fillRect(0, HEADER_H - 6, W, 6);

  let logoX = PAD;
  try {
    const logo = await loadImage(settings.logo || '/logo.png');
    const lh = 56;
    const lw = lh * ((logo.naturalWidth || logo.width) / (logo.naturalHeight || logo.height));
    ctx.drawImage(logo, PAD, (HEADER_H - 6 - lh) / 2, lw, lh);
    logoX = PAD + lw + 18;
  } catch { /* tanpa logo */ }

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 30px Inter, Arial, sans-serif';
  ctx.fillText(settings.business_name || 'Daneswara Print', logoX, 62);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '500 17px Inter, Arial, sans-serif';
  ctx.fillText('Ringkasan Pesanan Custom Tees', logoX, 90);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px Inter, Arial, sans-serif';
  ctx.fillText(order?.order_code || '-', W - PAD, 62);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '500 16px Inter, Arial, sans-serif';
  ctx.fillText(fmtDateTime(order?.submitted_at || order?.created_at), W - PAD, 90);
  ctx.textAlign = 'left';

  // ---- info pesanan ----
  let y = HEADER_H + 34;
  const colW = (W - PAD * 2 - 32) / 2;

  const infoRows = [
    ['Nama Customer', order?.customer_name || '—'],
    ['No. Telepon', order?.customer_phone || '—'],
    ['Email', order?.customer_email || '—'],
    ['Produk', order?.product_title || order?.product_key || '—'],
    ['Ukuran & Jumlah', sizeRecap(order?.size_items)],
    ['Warna', `${color?.name || order?.color_name || '—'}${hex ? ` (${hex})` : ''}`],
    ['Total', `${order?.qty || 1} pcs`],
    ['Jumlah Objek', `${order?.objects_count || 0} objek`],
  ];

  infoRows.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = PAD + col * (colW + 32);
    const yy = y + row * 52;
    ctx.fillStyle = MUTED;
    ctx.font = '600 13px Inter, Arial, sans-serif';
    ctx.fillText(String(label).toUpperCase(), x, yy);
    ctx.fillStyle = INK;
    ctx.font = '600 19px Inter, Arial, sans-serif';
    const lines = wrapText(ctx, value, colW);
    ctx.fillText(lines[0] || '—', x, yy + 24);
  });

  // status pill
  const status = order?.status || 'Baru';
  ctx.font = '700 15px Inter, Arial, sans-serif';
  const sw = ctx.measureText(status).width + 28;
  const sx = W - PAD - sw;
  const sy = HEADER_H + 34;
  ctx.fillStyle = status === 'Selesai' ? '#d1fae5' : status === 'Dibatalkan' ? '#ffe4e6' : status === 'Baru' ? '#dbeafe' : '#fef3c7';
  roundRect(ctx, sx, sy - 18, sw, 30, 15);
  ctx.fill();
  ctx.fillStyle = status === 'Selesai' ? '#047857' : status === 'Dibatalkan' ? '#be123c' : status === 'Baru' ? '#1d4ed8' : '#b45309';
  ctx.textAlign = 'center';
  ctx.fillText(status, sx + sw / 2, sy + 3);
  ctx.textAlign = 'left';

  // ---- grid preview 4 sisi ----
  y = HEADER_H + INFO_H;
  for (let i = 0; i < PREVIEW_VIEWS.length; i += 1) {
    const v = PREVIEW_VIEWS[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = PAD + col * (TILE_W + 24);
    const ty = y + row * (TILE_H + 24);

    ctx.fillStyle = '#fafafa';
    roundRect(ctx, tx, ty, TILE_W, TILE_H, 16);
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // label sisi
    ctx.fillStyle = INK;
    ctx.font = '700 13px Inter, Arial, sans-serif';
    const label = v.toUpperCase();
    const lw = ctx.measureText(label).width + 26;
    roundRect(ctx, tx + TILE_W / 2 - lw / 2, ty + 12, lw, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, tx + TILE_W / 2, ty + 29);
    ctx.textAlign = 'left';

    const shirt = shirts[v];
    if (!shirt) continue;

    // kotak gambar: contain di dalam tile (sisakan ruang label)
    const availW = TILE_W - 28;
    const availH = TILE_H - 56;
    const scale = Math.min(availW / shirt.width, availH / shirt.height);
    const dw = shirt.width * scale;
    const dh = shirt.height * scale;
    const dx = tx + (TILE_W - dw) / 2;
    const dy = ty + 44 + (availH - dh) / 2;
    ctx.drawImage(shirt, dx, dy, dw, dh);

    const layers = Array.isArray(views[v]) ? views[v] : [];
    for (const layer of layers) {
      // eslint-disable-next-line no-await-in-loop
      await drawLayer(ctx, layer, { x: dx, y: dy, w: dw, h: dh });
    }
  }

  // ---- aset Daneswara ----
  y = HEADER_H + INFO_H + GRID_H + 8;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();

  y += 30;
  ctx.fillStyle = INK;
  ctx.font = '800 16px Inter, Arial, sans-serif';
  ctx.fillText('Aset dari Website Daneswara', PAD, y);

  y += 26;
  ctx.font = '500 15px Inter, Arial, sans-serif';
  ctx.fillStyle = MUTED;
  ctx.fillText('Font:', PAD, y);
  ctx.fillStyle = INK;
  ctx.fillText(assets.fonts.length ? assets.fonts.join(', ') : 'Tidak ada font kustom', PAD + 52, y);

  if (clipartLines.length) {
    y += 26;
    ctx.fillStyle = MUTED;
    ctx.fillText('Clip art:', PAD, y);
    ctx.fillStyle = INK;
    clipartLines.forEach((ln, i) => ctx.fillText(ln, PAD + 78, y + i * 22));
  }

  // ---- footer ----
  const fy = H - FOOTER_H + 8;
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(PAD, fy);
  ctx.lineTo(W - PAD, fy);
  ctx.stroke();
  ctx.fillStyle = MUTED;
  ctx.font = '500 13px Inter, Arial, sans-serif';
  ctx.fillText(
    `Dibuat ${new Date().toLocaleString('id-ID')} · ${settings.business_name || 'Daneswara Print'}`,
    PAD,
    fy + 30,
  );
  ctx.textAlign = 'right';
  ctx.fillText('daneswara.com', W - PAD, fy + 30);
  ctx.textAlign = 'left';
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Gagal membuat gambar'))), 'image/png');
  });
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function sizeRecap(items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return '—';
  return list.map((it) => `${it.size} × ${it.qty}`).join(', ');
}

export default renderCustomTeeOrderPng;
