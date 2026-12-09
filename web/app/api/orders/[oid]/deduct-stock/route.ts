import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRoles, logActivity } from '@/lib/auth';
import { handle } from '@/lib/handler';
import { HttpError, newId } from '@/lib/http';
import { safeJsonParse } from '@/lib/business';

/**
 * POST /api/orders/:id/deduct-stock
 *
 * Mengurangi stok fisik sesuai item pesanan. Dipakai tombol "Kurangi Stok"
 * di menu Pesanan: saat pesanan sudah di-PO, bahan sudah diambil dari stok
 * fisik untuk disablon / diserahkan ke customer, jadi stok harus berkurang.
 *
 * Idempoten: stok hanya dikurangi sekali per pesanan. Penanda disimpan di
 * kolom orders.stock_deducted_at.
 */
export const POST = handle(async (req: NextRequest, ctx: { params: Promise<{ oid: string }> }) => {
  const { oid } = await ctx.params;
  const user = await requireRoles(req, 'Owner', 'Manager', 'Gudang', 'Kasir');
  const tid = user.tenant_id;

  const order = await prisma.orders.findFirst({ where: { id: oid, tenant_id: tid } });
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan');
  if ((order as any).stock_deducted_at) {
    throw new HttpError(400, `Stok pesanan ${order.order_number} sudah dikurangi sebelumnya`);
  }

  const items = safeJsonParse<any[]>(order.items, []);
  if (!items.length) throw new HttpError(400, 'Pesanan tidak memiliki item');

  const applied: { name: string; qty: number; before: number; after: number }[] = [];
  const skipped: string[] = [];

  for (const it of items) {
    const qty = Number(it.qty || 0);
    if (!it.product_id || qty <= 0) { skipped.push(it.name || '-'); continue; }
    const prod = await prisma.products.findFirst({ where: { id: it.product_id, tenant_id: tid } });
    if (!prod) { skipped.push(it.name || '-'); continue; }

    const before = prod.stock || 0;
    const after = before - qty;
    await prisma.products.update({ where: { id: prod.id }, data: { stock: after } });
    await prisma.stock_movements.create({
      data: {
        id: newId(), tenant_id: tid, product_id: prod.id, product_name: prod.name,
        type: 'Keluar', qty, before, after,
        note: `Kurangi stok pesanan ${order.order_number}`,
        user_name: user.name || '', created_at: new Date(),
      },
    });
    applied.push({ name: prod.name, qty, before, after });
  }

  if (!applied.length) throw new HttpError(400, 'Tidak ada item pesanan yang cocok dengan produk');

  await prisma.orders.update({
    where: { id: oid },
    data: { stock_deducted_at: new Date() } as any,
  });

  await logActivity(
    tid, user, 'Kurangi Stok Pesanan',
    `${order.order_number} — ${applied.length} produk, ${applied.reduce((s, a) => s + a.qty, 0)} pcs`,
  );

  return { ok: true, applied, skipped };
});
