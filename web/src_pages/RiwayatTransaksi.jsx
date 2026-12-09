import { useEffect, useMemo, useState } from "react";
import api, { rupiah } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NotaDialog } from "@/components/NotaDialog";
import { Search, Receipt, Printer, X, CalendarRange } from "lucide-react";

export default function RiwayatTransaksi() {
  const { user } = useAuth();
  // Ringkasan omzet & laba hanya untuk admin (Owner/Manager).
  const isAdmin = user?.role === "Owner" || user?.role === "Manager";
  const [sales, setSales] = useState([]);
  const [settings, setSettings] = useState({});
  const [q, setQ] = useState("");
  const [nota, setNota] = useState(null);
  // Filter tambahan: sumber penjualan, kasir, dan rentang tanggal.
  const [source, setSource] = useState("all");
  const [cashier, setCashier] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    api.get("/sales?limit=1000").then((r) => setSales(r.data));
    api.get("/settings").then((r) => setSettings(r.data || {}));
  }, []);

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

  const totalAmount = filtered.reduce((a, s) => a + Number(s.total || 0), 0);
  // Laba kotor = harga jual - harga pokok, dihitung dari baris yang tampil.
  const totalProfit = filtered.reduce((a, s) => a + Number(s.profit || 0), 0);
  const hasFilter = term || source !== "all" || cashier !== "all" || dateFrom || dateTo;
  const resetFilter = () => { setQ(""); setSource("all"); setCashier("all"); setDateFrom(""); setDateTo(""); };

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

      {/* Filter: pencarian + sumber + kasir + rentang tanggal */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. invoice, pelanggan, metode, kasir..." className="pl-10" data-testid="riwayat-search" />
          </div>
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

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Waktu</th>
              <th className="px-4 py-3">Pelanggan</th>
              <th className="px-4 py-3">Sumber</th>
              <th className="px-4 py-3">Metode</th>
              <th className="px-4 py-3">Dibuat Oleh</th>
              <th className="px-4 py-3 text-right">Total</th>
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
                <td className="px-4 py-3 text-right">
                  <button onClick={(e) => { e.stopPropagation(); setNota(s); }} className="inline-flex items-center gap-1 text-primary" data-testid={`riwayat-reprint-${s.id}`}>
                    <Printer className="h-4 w-4" /> Nota
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                <Receipt className="mx-auto mb-2 h-8 w-8 opacity-40" />
                {hasFilter ? "Tidak ada transaksi cocok." : "Belum ada transaksi."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <NotaDialog nota={nota} onClose={() => setNota(null)} settings={settings} />
    </div>
  );
}
