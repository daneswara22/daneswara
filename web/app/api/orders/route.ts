import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser, logActivity } from '@/lib/auth';
import { handle, readBody } from '@/lib/handler';
import { HttpError, newId } from '@/lib/http';
import { docNumber, rp, safeJsonParse } from '@/lib/business';
import { customOrderInputSchema } from '@/lib/schemas';
import { serializeOrder } from '@/lib/serializers';
import { createTaskForOrder } from '@/lib/tasks';

/**
 * Varian nilai kolom `channel` per sumber penjualan.
 *
 * MariaDB tidak mendukung `mode: 'insensitive'` di Prisma, jadi pencocokan
 * dilakukan dengan daftar nilai eksplisit. Pesanan lama bisa punya channel
 * NULL — dianggap Toko supaya tetap muncul di menu Pesanan.
 */
const SOURCE_VARIANTS: Record<string, string[]> = {
  toko: ['Toko', 'toko', 'TOKO', 'Manual', 'manual'],
  shopee: ['Shopee', 'shopee', 'SHOPEE'],
  tokopedia: ['Tokopedia', 'tokopedia', 'TOKOPEDIA'],
  whatsapp: ['WhatsApp', 'whatsapp', 'WHATSAPP', 'Wa', 'WA'],
  lainnya: ['Lainnya', 'lainnya', 'LAINNYA', 'Lain', 'lain'],
};

export const GET = handle(async (req: NextRequest) => {
  const user = await getCurrentUser(req);
  const tid = user.tenant_id;
  const url = new URL(req.url);
  const p = (k: string) => (url.searchParams.get(k) || '').trim();
  const channel = p('sales_channel').toLowerCase();
  const status = p('status');
  const internalStatus = p('internal_status').toUpperCase();
  const paymentStatus = p('payment_status').toUpperCase();
  const customer = p('customer');
  const sku = p('sku');
  const product = p('product');
  const dateFrom = p('date_from');
  const dateTo = p('date_to');
  const limit = Math.min(1000, Math.max(1, Number(p('limit')) || 500));

  const where: any = { tenant_id: tid };
  // Pesanan lama (POS/toko) tidak punya sales_channel -> dianggap 'manual'.
  // Ditaruh di AND agar tidak bertabrakan dengan filter OR lain di bawah.
  if (channel && channel !== 'all') {
    const ors = channel === 'manual'
      ? [{ sales_channel: 'manual' }, { sales_channel: null }]
      : [{ sales_channel: channel }];
    where.AND = [...(where.AND || []), { OR: ors }];
  }
  // Filter berdasarkan Sumber Penjualan (kolom `channel`: Toko/Shopee/Tokopedia/
  // WhatsApp/Lainnya). Dipakai halaman Pesanan Kanal untuk memisahkan pesanan
  // toko (masuk menu Pesanan) dari pesanan kanal lain.
  //
  // Catatan: MariaDB tidak mendukung `mode: 'insensitive'` di Prisma, jadi
  // pencocokan memakai `equals` biasa. Nilai channel disimpan konsisten oleh
  // POS ("Toko", "Shopee", dst). Pesanan lama bisa punya channel NULL —
  // dianggap Toko.
  const source = p('source').toLowerCase();
  if (source && source !== 'all') {
    const variants = SOURCE_VARIANTS[source] || [source];
    const ors: any[] = variants.map((v) => ({ channel: v }));
    // Pesanan lama tanpa channel dianggap Toko.
    if (source === 'toko') ors.push({ channel: null });
    where.AND = [...(where.AND || []), { OR: ors }];
  }
  // `exclude_source=toko` dipakai halaman Pesanan Kanal: hanya pesanan yang
  // punya sumber selain Toko. Pesanan NULL dianggap Toko, jadi ikut dikecualikan.
  const excludeSource = p('exclude_source').toLowerCase();
  if (excludeSource) {
    const variants = SOURCE_VARIANTS[excludeSource] || [excludeSource];
    where.AND = [
      ...(where.AND || []),
      { channel: { not: null } },
      { NOT: { channel: { in: variants } } },
    ];
  }
  if (status) where.status = status;
  if (internalStatus) where.internal_status = internalStatus;
  // Pesanan lama belum punya payment_status -> turunkan dari sisa tagihan.
  if (paymentStatus) {
    const legacy: any[] = [{ payment_status: paymentStatus }];
    if (paymentStatus === 'PAID') legacy.push({ payment_status: null, remaining: { lte: 0 } });
    if (paymentStatus === 'UNPAID') legacy.push({ payment_status: null, deposit_amount: { lte: 0 }, remaining: { gt: 0 } });
    if (paymentStatus === 'PARTIAL') legacy.push({ payment_status: null, deposit_amount: { gt: 0 }, remaining: { gt: 0 } });
    where.AND = [...(where.AND || []), { OR: legacy }];
  }
  if (customer) where.customer_name = { contains: customer };
  if (dateFrom || dateTo) {
    where.created_at = {};
    if (dateFrom) where.created_at.gte = new Date(`${dateFrom}T00:00:00`);
    if (dateTo) where.created_at.lte = new Date(`${dateTo}T23:59:59`);
  }
  if (sku || product) where.items = { contains: sku || product };

  const orders = await prisma.orders.findMany({
    where,
    orderBy: { created_at: 'desc' },
    take: limit,
  });
  const pos = await prisma.purchases.findMany({
    where: { tenant_id: tid, order_id: { not: null } },
    select: { order_id: true, po_number: true },
  });
  const poMap: Record<string, string[]> = {};
  for (const p of pos) {
    if (p.order_id) (poMap[p.order_id] ||= []).push(p.po_number);
  }
  // Order lama belum menyimpan alamat/telepon pelanggan. Ambil dari master
  // pelanggan supaya invoice & preview tetap menampilkan data yang benar.
  const custIds = Array.from(new Set((orders || []).map((o: any) => o.customer_id).filter(Boolean)));
  const custMap: Record<string, any> = {};
  if (custIds.length) {
    const cs = await prisma.customers.findMany({
      where: { tenant_id: tid, id: { in: custIds as string[] } },
      select: { id: true, name: true, phone: true, address: true },
    });
    for (const c of cs) custMap[c.id] = c;
  }
  return (orders || []).map((o: any) => {
    const d = serializeOrder(o) as any;
    const nums = poMap[o.id] || [];
    d.po_created = nums.length > 0;
    d.po_numbers = nums;
    const c = o.customer_id ? custMap[o.customer_id] : null;
    if (c) {
      if (!d.customer_name) d.customer_name = c.name || '';
      if (!d.customer_phone) d.customer_phone = c.phone || '';
      if (!d.customer_address) d.customer_address = c.address || '';
    }
    return d;
  });
});

export const POST = handle(async (req: NextRequest) => {
  const user = await getCurrentUser(req);
  const data = customOrderInputSchema.parse(await readBody(req));
  if (!data.items || data.items.length === 0) throw new HttpError(400, 'Item pesanan kosong');
  const tid = user.tenant_id;
  const items = data.items;
  const subtotal = (items || []).reduce((s, i) => s + i.price * i.qty, 0);
  const taxed = (subtotal - data.discount) * (data.tax_rate / 100);
  const total = subtotal - data.discount + taxed;
  let custName = data.customer_name || '';
  let custPhone = '';
  let custAddress = '';
  if (data.customer_id) {
    const c = await prisma.customers.findFirst({ where: { id: data.customer_id, tenant_id: tid } });
    if (c) {
      custName = c.name;
      custPhone = c.phone || '';
      custAddress = c.address || '';
    }
  }
  const count = await prisma.orders.count({ where: { tenant_id: tid } });
  const isDraft = (data.deposit_amount || 0) <= 0;
  const o = await prisma.orders.create({
    data: {
      id: newId(), tenant_id: tid, order_number: docNumber('ORD', count),
      customer_id: data.customer_id || null, customer_name: custName,
      customer_phone: custPhone || null,
      shipping_address: custAddress || null,
      items: JSON.stringify(items),
      subtotal, discount: data.discount, tax_rate: data.tax_rate, tax: taxed, total,
      deposit_amount: data.deposit_amount, deposit_method: data.deposit_method,
      remaining: Math.max(0, total - data.deposit_amount),
      note: data.note || '', order_type: data.order_type || 'Reguler',
      channel: (data.channel || 'Toko').trim() || 'Toko',
      status: isDraft ? 'Draft' : 'Proses', cashier: user.name || '',
      created_by_name: user.name || user.username || '',
      sales_channel: 'manual',
      internal_status: isDraft ? 'NEW' : 'PROCESSING',
      payment_status: isDraft ? 'UNPAID' : 'PARTIAL',
      order_date: new Date(),
      updated_at: new Date(),
      created_at: new Date(),
    },
  });
  if (isDraft) {
    await logActivity(tid, user, 'Draft Pesanan', `${o.order_number} (${o.order_type}) \u2014 belum bayar`);
  } else {
    await logActivity(tid, user, 'Pesanan Custom + Deposit', `${o.order_number} DP ${rp(data.deposit_amount)}`);
  }
  // Task To Do: satu order = satu task. Gagal membuat task tidak membatalkan order.
  await createTaskForOrder(tid, o.id, { projectName: custName || null, createdById: user.id, createdByName: user.name || user.username });
  return serializeOrder(o);
});
