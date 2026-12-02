import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRoles, logActivity } from '@/lib/auth';
import { handle, readBody } from '@/lib/handler';
import { HttpError } from '@/lib/http';
import { parseDate } from '@/lib/business';
import { financeEntryInputSchema } from '@/lib/schemas';
import { serializeExpense } from '@/lib/serializers';
import { ensureFinanceSchema } from '@/lib/schemaGuard';

/**
 * PUT /api/expenses/:id â€” koreksi pengeluaran.
 * Jejak audit disimpan di updated_at / updated_by, bukan menimpa user_name.
 */
export const PUT = handle(async (req: NextRequest, ctx: { params: Promise<{ eid: string }> }) => {
  const { eid } = await ctx.params;
  await ensureFinanceSchema();
  const user = await requireRoles(req, 'Owner', 'Manager');
  const existing = await prisma.expenses.findFirst({
    where: { id: eid, tenant_id: user.tenant_id, deleted_at: null } as any,
  });
  if (!existing) throw new HttpError(404, 'Pengeluaran tidak ditemukan');

  const data = financeEntryInputSchema.parse(await readBody(req));
  if (data.amount <= 0) throw new HttpError(400, 'Nominal harus lebih dari 0');
  const d = parseDate(data.date) || existing.date;

  const row = await prisma.expenses.update({
    where: { id: eid },
    data: {
      category: data.category,
      amount: data.amount,
      note: data.note || '',
      date: d,
      source: (data.source || 'Tunai').trim() || 'Tunai',
      entry_type: data.entry_type || 'expense',
      receipt_url: data.receipt_url || null,
      payee: data.payee || null,
      updated_at: new Date(),
      updated_by: user.name || user.username || '',
    } as any,
  });
  await logActivity(user.tenant_id, user, 'Koreksi Pengeluaran', `${data.category} - ${data.amount}`);
  return serializeExpense(row);
});

/**
 * DELETE /api/expenses/:id â€” soft delete.
 * Baris tidak dihapus fisik supaya jejak audit tetap ada; hanya ditandai
 * deleted_at / deleted_by dan disembunyikan dari daftar & laporan.
 */
export const DELETE = handle(async (req: NextRequest, ctx: { params: Promise<{ eid: string }> }) => {
  const { eid } = await ctx.params;
  await ensureFinanceSchema();
  const user = await requireRoles(req, 'Owner', 'Manager');
  const existing = await prisma.expenses.findFirst({
    where: { id: eid, tenant_id: user.tenant_id, deleted_at: null } as any,
  });
  if (!existing) throw new HttpError(404, 'Pengeluaran tidak ditemukan');

  await prisma.expenses.update({
    where: { id: eid },
    data: { deleted_at: new Date(), deleted_by: user.name || user.username || '' } as any,
  });
  await logActivity(
    user.tenant_id, user, 'Hapus Pengeluaran',
    `${existing.category} - ${existing.amount}`,
  );
  return { ok: true };
});
