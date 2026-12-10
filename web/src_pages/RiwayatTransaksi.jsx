import { useEffect, useMemo, useState } from "react";
import api, { rupiah } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NotaDialog } from "@/components/NotaDialog";
import { Search, Receipt, Printer, X, CalendarRange, ListOrdered, Wallet, PieChart, ChevronRight } from "lucide-react";

// Tab khusus admin. Kasir hanya melihat tab List Transaksi.
const TABS = [
  { key: "transaksi", label: "List Transaksi", icon: ListOrdered, adminOnly: false },
  { key: "pengeluaran", label: "List Pengeluaran", icon: Wallet, adminOnly: true },
  { key: "rangkuman", label: "Rangkuman", icon: PieChart, adminOnly: true },
];

export default function RiwayatTransaksi() {
  const { user } = useAuth();
  // Ringkasan omzet & laba hanya untuk admin (Owner/Manager).
  const isAdmin = user?.role === "Owner" || user?.role === "Manager";
  const [tab, setTab] = useState("transaksi");
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [settings, setSettings] = useState({});
  const [q, setQ] = useState("");
  const [nota, setNota] = useState(null);
  // Filter tambahan: sumber penjualan, kasir, dan rentang tanggal.
  const [source, setSource] = useState("all");
  const [cashier, setCashier] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  // Filter kategori pengeluaran — diisi saat baris "Pengeluaran per Kategori"
  // di tab Rangkuman diklik, lalu tab Pengeluaran dibuka.
  const [expenseCategory, setExpenseCategory] = useState("all");

  useEffect(() => {
    api.get("/sales?limit=1000").then((r) => setSales(r.data));
    api.get("/settings").then((r) => setSettings(r.data || {}));
  }, []);

  // Pengeluaran hanya diambil untuk admin (endpoint dibatasi role).
  useEffect(() => {
    if (!isAdmin) return;
    api.get("/expenses").then((r) => setExpenses(r.data || [])).catch(() => setExpenses([]));
  }, [isAdmin]);

  // Daftar sumber penjualan & kasir diambil dari data yang ada.
  const sources = useMemo(() => {
    const set = new Set();
    (sales || []).forEach((s) => { if (s.channel) set.add(s.channel); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sales]);
  const cashiers = useMemo(() => {
    const set = new Set();
    (sales || []).forEach((s) => { if (s.cashier) set.add(s.cashier); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sales]);

  const term = q.trim().toLowerCase();
  const filtered = useMemo(() => {
    return (sales || []).filter((s) => {
      if (term && !`${s.invoice || ""} ${s.customer_name || ""} ${s.payment_method || ""} ${s.cashier || ""}`.toLowerCase().includes(term)) return false;
      if (source !== "all" && (s.channel || "Toko") !== source) return false;
      if (cashier !== "all" && (s.cashier || "") !== cashier) return false;
      const d = String(s.created_at || "").slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [sales, term, source, cashier, dateFrom, dateTo]);

  // Pengeluaran mengikuti rentang tanggal yang sama (filter sumber/kasir tidak
  // berlaku karena pengeluaran tidak punya kanal penjualan).
  const filteredExpenses = useMemo(() => {
    return (expenses || []).filter((e) => {
      const d = String(e.date || "").slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (expenseCategory !== "all" && (e.category || "") !== expenseCategory) return false;
      if (term && !`${e.category || ""} ${e.note || ""} ${e.payee || ""}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [expenses, dateFrom, dateTo, term, expenseCategory]);

  // Daftar kategori pengeluaran untuk dropdown filter.
  const expenseCategories = useMemo(() => {
    const set = new Set();
    (expenses || []).forEach((e) => { if (e.category) set.add(e.category); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [expenses]);

  const totalAmount = filtered.reduce((a, s) => a + Number(s.total || 0), 0);
  // Laba kotor = harga jual - harga pokok, dihitung dari baris yang tampil.
  const totalProfit = filtered.reduce((a, s) => a + Number(s.profit || 0), 0);
  const totalCost = filtered.reduce((a, s) => a + Number(s.cost || 0), 0);
  const totalExpense = filteredExpenses.reduce((a, e) => a + Number(e.amount || 0), 0);
  // Laba bersih = laba kotor - pengeluaran.
  const netProfit = totalProfit - totalExpense;
  const margin = totalAmount > 0 ? (totalProfit / totalAmount) * 100 : 0;

  const hasFilter = term || source !== "all" || cashier !== "all" || dateFrom || dateTo || expenseCategory !== "all";
  const resetFilter = () => { setQ(""); setSource("all"); setCashier("all"); setDateFrom(""); setDateTo(""); setExpenseCategory("all"); };

  // Klik baris kategori di tab Rangkuman -> buka tab Pengeluaran dengan filter.
  const openExpenseCategory = (category) => {
    setExpenseCategory(category);
    setTab("pengeluaran");
  };

  const visibleTabs = TABS.filter((t) => !t.adminOnly || isAdmin);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Kasir</p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Riwayat Transaksi</h1>
        </div>
        {/* Ringkasan sesuai filter — hanya untuk admin (Owner/Manager). */}
        {isAdmin && (
          <div className="min-w-[260px] rounded-xl border border-border bg-card px-5 py-4 shadow-sm" data-testid="riwayat-count">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Ringkasan</div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm text-muted-foreground">Jumlah Transaksi</span>
                <span className="font-display text-xl font-bold leading-none" data-testid="riwayat-count-value">{filtered.length}</span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm text-muted-foreground">Jumlah Penjualan</span>
                <span className="font-display text-xl font-bold leading-none" data-testid="riwayat-sales-value">{rupiah(totalAmount)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-border pt-1.5">
                <span className="text-sm text-muted-foreground">Laba Kotor</span>
                <span className={`font-display text-xl font-bold leading-none ${totalProfit >= 0 ? "text-emerald-600" : "text-destructive"}`} data-testid="riwayat-profit-value">{rupiah(totalProfit)}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tab: List Transaksi / List Pengeluaran / Rangkuman (admin) */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2" data-testid="riwayat-tabs">
        {visibleTabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              data-testid={`riwayat-tab-${t.key}`}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-semibold transition ${
                active ? "bg-primary text-primary-foreground shadow-sm" : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Filter: pencarian + sumber + kasir + rentang tanggal */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. invoice, pelanggan, metode, kasir..." className="pl-10" data-testid="riwayat-search" />
          </div>
          {tab === "transaksi" && (
            <>
              <div className="space-y-1">
                <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Sumber</Label>
                <Select value={source} onValueChange={setSource}>
                  <SelectTrigger className="h-9 w-[150px]" data-testid="riwayat-source-filter"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Sumber</SelectItem>
                    {sources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Kasir</Label>
                <Select value={cashier} onValueChange={setCashier}>
                  <SelectTrigger className="h-9 w-[150px]" data-testid="riwayat-cashier-filter"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Kasir</SelectItem>
                    {cashiers.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          {tab === "pengeluaran" && (
            <div className="space-y-1">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Kategori</Label>
              <Select value={expenseCategory} onValueChange={setExpenseCategory}>
                <SelectTrigger className="h-9 w-[190px]" data-testid="riwayat-expense-category-filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kategori</SelectItem>
                  {expenseCategories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Dari</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 w-[150px]" data-testid="riwayat-date-from" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Sampai</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 w-[150px]" data-testid="riwayat-date-to" />
          </div>
          {hasFilter && (
            <button type="button" onClick={resetFilter} className="flex h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:text-foreground" data-testid="riwayat-reset-filter">
              <X className="h-4 w-4" /> Reset
            </button>
          )}
        </div>

        {/* Pintasan rentang cepat */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarRange className="h-3.5 w-3.5" /> Rentang cepat:</span>
          {[
            { label: "Hari ini", days: 0 },
            { label: "7 hari", days: 7 },
            { label: "30 hari", days: 30 },
            { label: "Bulan ini", month: true },
          ].map((r) => (
            <button
              key={r.label}
              type="button"
              onClick={() => {
                const now = new Date();
                if (r.month) {
                  const first = new Date(now.getFullYear(), now.getMonth(), 1);
                  setDateFrom(first.toISOString().slice(0, 10));
                  setDateTo(now.toISOString().slice(0, 10));
                } else {
                  const from = new Date(now);
                  from.setDate(from.getDate() - r.days);
                  setDateFrom(from.toISOString().slice(0, 10));
                  setDateTo(now.toISOString().slice(0, 10));
                }
              }}
              className="rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary hover:text-primary"
              data-testid={`riwayat-range-${r.label.toLowerCase().replace(/\s+/g, "-")}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- TAB: List Transaksi ---------- */}
      {tab === "transaksi" && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Sumber</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3">Dibuat Oleh</th>
                <th className="px-4 py-3 text-right">Total</th>
                {isAdmin && <th className="px-4 py-3 text-right">Laba Kotor</th>}
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {(filtered || []).map((s) => (
                <tr key={s.id} className="cursor-pointer border-t border-border transition-colors hover:bg-secondary/50" onClick={() => setNota(s)} data-testid={`riwayat-row-${s.id}`}>
                  <td className="px-4 py-3 font-medium">
                    {s.invoice}
                    {s.refunded && <span className="ml-2 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">Refunded</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString("id-ID")}</td>
                  <td className="px-4 py-3">{s.customer_name || "Umum"}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">{s.channel || "Toko"}</span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{s.payment_method}</td>
                  <td className="px-4 py-3">{s.cashier || "-"}</td>
                  <td className="px-4 py-3 text-right font-semibold">{rupiah(s.total)}</td>
                  {isAdmin && (
                    <td className={`px-4 py-3 text-right font-semibold ${Number(s.profit || 0) >= 0 ? "text-emerald-600" : "text-destructive"}`} data-testid={`riwayat-profit-${s.id}`}>
                      {rupiah(s.profit || 0)}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right">
                    <button onClick={(e) => { e.stopPropagation(); setNota(s); }} className="inline-flex items-center gap-1 text-primary" data-testid={`riwayat-reprint-${s.id}`}>
                      <Printer className="h-4 w-4" /> Nota
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={isAdmin ? 9 : 8} className="px-4 py-12 text-center text-muted-foreground">
                  <Receipt className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  {hasFilter ? "Tidak ada transaksi cocok." : "Belum ada transaksi."}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------- TAB: List Pengeluaran (admin) ---------- */}
      {tab === "pengeluaran" && isAdmin && (
        <div className="space-y-3">
          {expenseCategory !== "all" && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm" data-testid="riwayat-expense-active-filter">
              <span className="text-muted-foreground">Menampilkan kategori:</span>
              <span className="font-semibold">{expenseCategory}</span>
              <span className="text-xs text-muted-foreground">({filteredExpenses.length} catatan · {rupiah(totalExpense)})</span>
              <button
                type="button"
                onClick={() => setExpenseCategory("all")}
                className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                data-testid="riwayat-expense-clear-category"
              >
                <X className="h-3.5 w-3.5" /> Tampilkan semua
              </button>
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[720px] text-sm" data-testid="riwayat-expense-table">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Sumber Dana</th>
                <th className="px-4 py-3">Penerima</th>
                <th className="px-4 py-3">Catatan</th>
                <th className="px-4 py-3 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {(filteredExpenses || []).map((e) => (
                <tr key={e.id} className="border-t border-border" data-testid={`riwayat-expense-${e.id}`}>
                  <td className="px-4 py-3 whitespace-nowrap">{e.date}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">{e.category}</span>
                  </td>
                  <td className="px-4 py-3"><span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">{e.source || "Tunai"}</span></td>
                  <td className="px-4 py-3 text-muted-foreground">{e.payee || "-"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{e.note || "-"}</td>
                  <td className="px-4 py-3 text-right font-semibold text-destructive">{rupiah(e.amount)}</td>
                </tr>
              ))}
              {filteredExpenses.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                  <Wallet className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  {hasFilter ? "Tidak ada pengeluaran cocok." : "Belum ada pengeluaran."}
                </td></tr>
              )}
            </tbody>
            {filteredExpenses.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-border bg-secondary/40">
                  <td colSpan={5} className="px-4 py-3 text-right text-sm font-semibold">Total Pengeluaran</td>
                  <td className="px-4 py-3 text-right font-display text-base font-bold text-destructive" data-testid="riwayat-expense-total">{rupiah(totalExpense)}</td>
                </tr>
              </tfoot>
            )}
          </table>
          </div>
        </div>
      )}

      {/* ---------- TAB: Rangkuman (admin) ---------- */}
      {tab === "rangkuman" && isAdmin && (
        <div className="space-y-4" data-testid="riwayat-summary-tab">
          {/* Kartu utama: pendapatan - pengeluaran */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Pendapatan</div>
              <div className="mt-1 font-display text-2xl font-bold" data-testid="sum-revenue">{rupiah(totalAmount)}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{filtered.length} transaksi</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Harga Pokok (HPP)</div>
              <div className="mt-1 font-display text-2xl font-bold text-amber-600" data-testid="sum-cost">{rupiah(totalCost)}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">modal barang terjual</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Laba Kotor</div>
              <div className={`mt-1 font-display text-2xl font-bold ${totalProfit >= 0 ? "text-emerald-600" : "text-destructive"}`} data-testid="sum-gross">{rupiah(totalProfit)}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">margin {margin.toFixed(1)}%</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Pengeluaran</div>
              <div className="mt-1 font-display text-2xl font-bold text-destructive" data-testid="sum-expense">{rupiah(totalExpense)}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{filteredExpenses.length} catatan</div>
            </div>
          </div>

          {/* Laba bersih — pendapatan - pengeluaran */}
          <div className={`rounded-xl border-2 p-5 ${netProfit >= 0 ? "border-emerald-500/40 bg-emerald-500/5" : "border-destructive/40 bg-destructive/5"}`} data-testid="sum-net">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Laba Bersih</div>
                <div className="text-xs text-muted-foreground">Laba kotor − pengeluaran</div>
              </div>
              <div className={`font-display text-3xl font-bold ${netProfit >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                {rupiah(netProfit)}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
              <span>Laba Kotor <b className="text-foreground">{rupiah(totalProfit)}</b></span>
              <span>−</span>
              <span>Pengeluaran <b className="text-foreground">{rupiah(totalExpense)}</b></span>
              <span>=</span>
              <span>Laba Bersih <b className={netProfit >= 0 ? "text-emerald-600" : "text-destructive"}>{rupiah(netProfit)}</b></span>
            </div>
          </div>

          {/* Rincian pendapatan per sumber penjualan */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="mb-3 text-sm font-bold">Pendapatan per Sumber Penjualan</div>
            <div className="space-y-2">
              {Object.entries(
                filtered.reduce((acc, s) => {
                  const k = s.channel || "Toko";
                  acc[k] = acc[k] || { count: 0, total: 0, profit: 0 };
                  acc[k].count += 1;
                  acc[k].total += Number(s.total || 0);
                  acc[k].profit += Number(s.profit || 0);
                  return acc;
                }, {}),
              )
                .sort((a, b) => b[1].total - a[1].total)
                .map(([name, v]) => (
                  <div key={name} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/40 px-3 py-2 text-sm">
                    <span className="font-medium">{name}</span>
                    <span className="text-xs text-muted-foreground">{v.count} transaksi</span>
                    <span className="font-semibold">{rupiah(v.total)}</span>
                    <span className={`text-xs font-semibold ${v.profit >= 0 ? "text-emerald-600" : "text-destructive"}`}>laba {rupiah(v.profit)}</span>
                  </div>
                ))}
              {filtered.length === 0 && <div className="py-6 text-center text-sm text-muted-foreground">Belum ada transaksi pada rentang ini.</div>}
            </div>
          </div>

          {/* Rincian pengeluaran per kategori — klik untuk lihat detail */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="mb-1 text-sm font-bold">Pengeluaran per Kategori</div>
            <p className="mb-3 text-xs text-muted-foreground">Klik salah satu kategori untuk melihat rincian transaksinya.</p>
            <div className="space-y-2">
              {Object.entries(
                filteredExpenses.reduce((acc, e) => {
                  const k = e.category || "Lainnya";
                  acc[k] = acc[k] || { count: 0, total: 0 };
                  acc[k].count += 1;
                  acc[k].total += Number(e.amount || 0);
                  return acc;
                }, {}),
              )
                .sort((a, b) => b[1].total - a[1].total)
                .map(([name, v]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => openExpenseCategory(name)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/40 px-3 py-2 text-left text-sm transition hover:bg-secondary hover:ring-1 hover:ring-primary/40"
                    data-testid={`sum-expense-cat-${name}`}
                  >
                    <span className="font-medium">{name}</span>
                    <span className="text-xs text-muted-foreground">{v.count} catatan</span>
                    <span className="font-semibold text-destructive">{rupiah(v.total)}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              {filteredExpenses.length === 0 && <div className="py-6 text-center text-sm text-muted-foreground">Belum ada pengeluaran pada rentang ini.</div>}
            </div>
          </div>
        </div>
      )}

      <NotaDialog nota={nota} onClose={() => setNota(null)} settings={settings} />
    </div>
  );
}
