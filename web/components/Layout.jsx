import { useState, useEffect, useRef, useCallback } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import api, { formatApiError } from "@/lib/api";
import { restorePrinterConnection, setPrinterStatusCallback, getPrinterStatus } from "@/lib/printer";
import { toast } from "sonner";
import {
  LayoutDashboard, Package, Tags, Warehouse, BarChart3, Users as UsersIcon,
  Settings as SettingsIcon, ShoppingCart, Sun, Moon, LogOut, Menu, X, Store,
  UserCircle, Truck, ClipboardList, ShoppingBag, KeyRound, Wallet, DownloadCloud, HandCoins, ReceiptText, Images, Shirt, Palette, Sticker,
  ChevronRight, ChevronDown, Smartphone, Bluetooth, BluetoothOff, Loader2,
} from "lucide-react";
import { playChatBeep, notifyBrowser } from "@/lib/chatNotify";
import { ChatMascotIcon } from "@/components/ChatMascot";

// Compact live printer indicator for the header. Hidden when no Bluetooth
// printer is configured on this device, so it never clutters the UI.
function PrinterStatusBadge() {
  const [status, setStatus] = useState(getPrinterStatus());
  const [queue, setQueue] = useState(0);
  useEffect(() => {
    const off = setPrinterStatusCallback((s, _name, meta) => {
      setStatus(s);
      setQueue((meta && meta.queue) || 0);
    });
    return off;
  }, []);
  if (status === "disconnected") return null;
  const map = {
    connected: { icon: Bluetooth, cls: "text-emerald-600", label: "Printer siap" },
    printing: { icon: Loader2, cls: "text-blue-600 animate-spin", label: queue > 0 ? `Mencetak · ${queue} antre` : "Mencetak" },
    connecting: { icon: Loader2, cls: "text-amber-600 animate-spin", label: "Menyambungkan" },
    reconnecting: { icon: Loader2, cls: "text-amber-600 animate-spin", label: "Menyambung ulang" },
    error: { icon: BluetoothOff, cls: "text-destructive", label: "Printer error" },
  };
  const m = map[status] || map.connected;
  const Icon = m.icon;
  return (
    <span className={`hidden items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium sm:inline-flex ${m.cls}`} title={m.label} data-testid="printer-badge" data-status={status}>
      <Icon className="h-3.5 w-3.5" />
      <span className="hidden md:inline">{m.label}</span>
    </span>
  );
}

const NAV = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, roles: ["Owner", "Manager", "Kasir", "Gudang"], end: true },
  { to: "/app/produk", label: "Produk", icon: Package, roles: ["Owner", "Manager", "Gudang"] },
  { to: "/app/kategori", label: "Kategori", icon: Tags, roles: ["Owner", "Manager", "Gudang"] },
  { to: "/app/inventory", label: "Inventory", icon: Warehouse, roles: ["Owner", "Manager", "Gudang"] },
  { to: "/app/pelanggan", label: "Pelanggan", icon: UserCircle, roles: ["Owner", "Manager", "Kasir"] },
  { to: "/app/pesanan", label: "Pesanan", icon: ShoppingBag, roles: ["Owner", "Manager", "Kasir"] },
  { to: "/app/task-todo", label: "Task To Do", icon: ClipboardList, roles: ["Owner", "Manager", "Kasir", "Gudang"] },
  { to: "/app/riwayat", label: "Riwayat Transaksi", icon: ReceiptText, roles: ["Owner", "Manager", "Kasir"] },
  { to: "/app/supplier", label: "Supplier", icon: Truck, roles: ["Owner", "Manager", "Gudang"] },
  { to: "/app/pembelian", label: "Pembelian", icon: ClipboardList, roles: ["Owner", "Manager", "Gudang"] },
  { to: "/app/pengeluaran", label: "Pengeluaran", icon: Wallet, roles: ["Owner", "Manager"] },
  { to: "/app/pendapatan-lain", label: "Pendapatan Lain-lain", icon: HandCoins, roles: ["Owner", "Manager"] },
  { to: "/app/laporan", label: "Laporan", icon: BarChart3, roles: ["Owner", "Manager"] },
  { to: "/app/ekspor", label: "Ekspor Data", icon: DownloadCloud, roles: ["Owner"] },
  { to: "/app/galeri-web", label: "Galeri Website", icon: Images, roles: ["Owner", "Manager"] },
  {
    key: "sales-channel",
    label: "Sales Channel",
    icon: Store,
    children: [
      { to: "/app/kanal-pesanan", label: "Pesanan Kanal", icon: ShoppingBag, roles: ["Owner", "Manager", "Kasir"] },
      {
        key: "merchandise",
        label: "Pesanan Merchandise",
        icon: Sticker,
        children: [
          { to: "/app/custom-sticker", label: "Custom Sticker", icon: Sticker, roles: ["Owner", "Manager", "Kasir"] },
          { to: "/app/pesanan-sticker", label: "Pesanan Sticker", icon: ClipboardList, roles: ["Owner", "Manager", "Kasir"] },
        ],
      },
      { to: "/app/mobile-platform", label: "Mobile Platform Management", icon: Smartphone, roles: ["Owner", "Manager"] },
    ],
  },
  // Menu utama yang punya submenu. Pola ini bisa dipakai ulang: cukup tambah
  // objek baru dengan `key`, `label`, `icon`, dan daftar `children`.
  {
    key: "custom-tees",
    label: "Custom Tees",
    icon: Palette,
    children: [
      { to: "/custom-tees", label: "Design", icon: Shirt, roles: ["Owner", "Manager", "Kasir"] },
      { to: "/app/chat", label: "Chat Pelanggan", icon: ChatMascotIcon, roles: ["Owner", "Manager", "Kasir"] },
      { to: "/app/mockup-kaos", label: "Jenis Produk", icon: Package, roles: ["Owner", "Manager"] },
    ],
  },
  { to: "/app/pengguna", label: "Pengguna", icon: UsersIcon, roles: ["Owner", "Manager"] },
  {
    key: "pengaturan",
    label: "Pengaturan",
    icon: SettingsIcon,
    children: [
      { to: "/app/pengaturan", label: "Toko & Printer", icon: SettingsIcon, roles: ["Owner", "Manager", "Kasir"], end: true },
      { to: "/app/sales-channels", label: "Kanal Penjualan", icon: Store, roles: ["Owner", "Manager"] },
    ],
  },
];

const BADGE_TESTID = {
  "/app/chat": "nav-chat-badge",
  "/custom-tees": "nav-custom-tees-badge",
};

const badgeClass =
  "inline-flex min-w-[20px] items-center justify-center rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white";

// Satu baris menu (dipakai untuk menu utama biasa maupun submenu).
function NavItem({ item, onNavigate, badge = 0, nested = false }) {
  const size = nested ? 16 : 18;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      data-testid={`nav-${item.label.toLowerCase()}`}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-md font-medium transition-colors duration-200 ${
          nested ? "px-3 py-2 text-[13px]" : "px-3 py-2.5 text-sm"
        } ${
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-secondary hover:text-foreground"
        }`
      }
    >
      <item.icon style={{ width: size, height: size }} />
      <span className="flex-1">{item.label}</span>
      {badge > 0 && (
        <span data-testid={BADGE_TESTID[item.to]} className={badgeClass}>
          {badge}
        </span>
      )}
    </NavLink>
  );
}

// Menu utama yang bisa dibuka/tutup beserta submenunya.
function NavGroup({ item, open, onToggle, onNavigate, badgeFor, openGroups, onToggleChild }) {
  const hiddenBadge = open ? 0 : item.children.reduce((sum, c) => sum + (c.to ? badgeFor(c.to) : 0), 0);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        data-testid={`nav-group-${item.key}`}
        className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-semibold uppercase tracking-wide transition-colors duration-200 ${
          open ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
        }`}
      >
        <item.icon style={{ width: 18, height: 18 }} />
        <span className="flex-1">{item.label}</span>
        {hiddenBadge > 0 && <span className={badgeClass}>{hiddenBadge}</span>}
        <Chevron
          style={{ width: 16, height: 16 }}
          className="shrink-0 opacity-70 transition-transform duration-200"
          data-testid={`nav-group-${item.key}-chevron`}
        />
      </button>
      {open && (
        <div
          className="ml-4 mt-1 flex flex-col gap-1 border-l border-border pl-2"
          data-testid={`nav-group-${item.key}-submenu`}
        >
          {item.children.map((c) =>
            c.children ? (
              <NavGroup
                key={c.key}
                item={c}
                open={!!openGroups?.[c.key]}
                onToggle={() => onToggleChild?.(c.key)}
                onNavigate={onNavigate}
                badgeFor={badgeFor}
                openGroups={openGroups}
                onToggleChild={onToggleChild}
              />
            ) : (
              <NavItem key={c.to} item={c} onNavigate={onNavigate} badge={badgeFor(c.to)} nested />
            )
          )}
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [pwLoading, setPwLoading] = useState(false);
  // Saring menu sesuai role. Untuk menu utama bergrup, submenu disaring dulu;
  // kalau tidak ada submenu yang boleh diakses, menu utamanya disembunyikan.
  const items = NAV.map((n) => {
    if (!n.children) return n.roles?.includes(user?.role) ? n : null;
    const children = n.children
      .map((c) => {
        if (!c.children) return c.roles?.includes(user?.role) ? c : null;
        const sub = c.children.filter((g) => g.roles?.includes(user?.role));
        return sub.length ? { ...c, children: sub } : null;
      })
      .filter(Boolean);
    return children.length ? { ...n, children } : null;
  }).filter(Boolean);
  const [customTeeNew, setCustomTeeNew] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const { pathname } = useLocation();
  // Status buka/tutup menu bergrup disimpan di localStorage supaya tetap sama
  // saat pindah halaman (Next.js me-mount ulang layout tiap navigasi).
  const [openGroups, setOpenGroups] = useState({});

  useEffect(() => {
    let saved = {};
    try { saved = JSON.parse(window.localStorage.getItem("dnsw.nav.groups") || "{}") || {}; } catch { saved = {}; }
    // Menu utama otomatis terbuka kalau salah satu submenunya sedang aktif.
    const next = { ...saved };
    NAV.forEach((n) => {
      const hit = (c) =>
        c.children ? c.children.some(hit) : pathname === c.to || pathname.startsWith(`${c.to}/`);
      if (n.children?.some(hit)) {
        next[n.key] = true;
        n.children.forEach((c) => { if (c.children?.some(hit)) next[c.key] = true; });
      }
    });
    setOpenGroups(next);
  }, [pathname]);

  const toggleGroup = useCallback((key) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try { window.localStorage.setItem("dnsw.nav.groups", JSON.stringify(next)); } catch { /* abaikan */ }
      return next;
    });
  }, []);

  const badgeFor = (to) => {
    if (to === "/app/chat") return chatUnread;
    if (to === "/custom-tees") return customTeeNew;
    return 0;
  };
  const lastChatUnread = useRef(0);
  const chatFirstLoad = useRef(true);

  // Badge chat pelanggan + bunyi/notifikasi saat ada pesan baru.
  useEffect(() => {
    if (!["Owner", "Manager", "Kasir"].includes(user?.role)) return;
    let alive = true;
    const load = async () => {
      try {
        const { data } = await api.get("/chat/unread");
        if (!alive) return;
        const total = Number(data?.unread_messages || 0);
        setChatUnread(total);
        if (!chatFirstLoad.current && total > lastChatUnread.current) {
          playChatBeep();
          notifyBrowser(
            `Pesan baru dari ${data?.latest?.customer_name || "pelanggan"}`,
            data?.latest?.preview || "Buka menu Chat Pelanggan untuk membalas",
          );
        }
        lastChatUnread.current = total;
        chatFirstLoad.current = false;
      } catch { /* badge opsional */ }
    };
    load();
    const id = window.setInterval(load, 15000);
    return () => { alive = false; window.clearInterval(id); };
  }, [user?.role]);

  // Badge pesanan Custom Tees baru (hanya untuk role yang punya menunya).
  useEffect(() => {
    if (!["Owner", "Manager", "Kasir"].includes(user?.role)) return;
    let alive = true;
    const load = async () => {
      try {
        const { data } = await api.get("/custom-tees/orders/count");
        if (alive) setCustomTeeNew(Number(data?.new || 0));
      } catch { /* badge opsional */ }
    };
    load();
    const id = window.setInterval(load, 30000);
    return () => { alive = false; window.clearInterval(id); };
  }, [user?.role]);

  // Restore a previously-connected Bluetooth printer on ANY page/refresh so the
  // link stays alive for cashiers regardless of the landing route. Re-runs when
  // the account changes because printer config is scoped per user.
  useEffect(() => {
    if (!user?.id) return;
    restorePrinterConnection().catch(() => {});
  }, [user?.id]);

  const changePassword = async () => {
    if (pw.new_password !== pw.confirm) return toast.error("Konfirmasi password tidak cocok");
    if (pw.new_password.length < 6) return toast.error("Password baru minimal 6 karakter");
    setPwLoading(true);
    try {
      await api.post("/auth/change-password", { current_password: pw.current_password, new_password: pw.new_password });
      toast.success("Password berhasil diubah");
      setPwOpen(false);
      setPw({ current_password: "", new_password: "", confirm: "" });
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar */}
      <aside
        className={`fixed z-40 flex h-full w-64 shrink-0 flex-col border-r border-border bg-card transition-transform duration-300 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        data-testid="sidebar"
      >
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-border px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-neutral-900 p-1">
            <img src="/logo.png" alt="Daneswara POS" className="h-full w-full object-contain" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight">Daneswara POS</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-4">
          {(items || []).map((n) =>
            n.children ? (
              <NavGroup
                key={n.key}
                item={n}
                open={!!openGroups[n.key]}
                onToggle={() => toggleGroup(n.key)}
                onNavigate={() => setOpen(false)}
                badgeFor={badgeFor}
                openGroups={openGroups}
                onToggleChild={toggleGroup}
              />
            ) : (
              <NavItem key={n.to} item={n} onNavigate={() => setOpen(false)} badge={badgeFor(n.to)} />
            ),
          )}
        </nav>
        <div className="w-full shrink-0 border-t border-border p-4">
          <Button
            onClick={() => navigate("/pos")}
            className="w-full gap-2 font-semibold"
            data-testid="open-pos-button"
          >
            <ShoppingCart className="h-4 w-4" /> Buka Kasir POS
          </Button>
        </div>
      </aside>

      {open && (
        <div data-testid="layout-div-1" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />
      )}

      {/* Main */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-16 items-center justify-between border-b border-border bg-card/80 px-4 backdrop-blur-xl lg:px-8">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setOpen(!open)} data-testid="menu-toggle">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Selamat datang</p>
              <p className="font-display text-sm font-semibold">{user?.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <PrinterStatusBadge />
            <span className="hidden rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground sm:inline-block">
              {user?.role}
            </span>
            <Button variant="ghost" size="icon" onClick={toggle} data-testid="theme-toggle">
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setPwOpen(true)} data-testid="change-password-button" title="Ubah Password">
              <KeyRound className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={logout} data-testid="logout-button">
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          <Outlet />
        </main>
      </div>

      <Dialog open={pwOpen} onOpenChange={setPwOpen}>
        <DialogContent data-testid="change-password-dialog">
          <DialogHeader><DialogTitle>Ubah Password</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Password Lama</Label>
              <Input type="password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} data-testid="current-password-input" />
            </div>
            <div className="space-y-1">
              <Label>Password Baru</Label>
              <Input type="password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} data-testid="new-password-input" />
            </div>
            <div className="space-y-1">
              <Label>Konfirmasi Password Baru</Label>
              <Input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} data-testid="confirm-password-input" />
            </div>
          </div>
          <DialogFooter>
            <Button data-testid="layout-button-1" variant="outline" onClick={() => setPwOpen(false)}>Batal</Button>
            <Button onClick={changePassword} disabled={pwLoading} data-testid="submit-change-password">
              {pwLoading ? "Menyimpan..." : "Simpan Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
