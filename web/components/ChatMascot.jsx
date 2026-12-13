'use client';
/**
 * Ikon maskot Live Chat Daneswara.
 * ---------------------------------------------------------------------------
 * Satu sumber gambar WebP ringan dipakai di semua tempat (tombol apung, header
 * mobile, menu sidebar, kartu bantuan, dan inbox admin) supaya tampilannya
 * konsisten. Ukuran selalu diatur lewat prop `size` agar ikon tidak pernah
 * menutupi label atau tombol lain di halaman yang memakainya.
 *
 * Varian:
 *   face   — potongan wajah + headset (160px), paling terbaca di ukuran kecil
 *   head   — potongan kepala (256px) untuk tombol bulat / ikon besar
 *   avatar — versi 96px untuk ikon sebaris teks (14–24px)
 *   full   — maskot utuh + banner "Live Chat" (512px) untuk kartu/ilustrasi
 */
const SRC = {
  face: '/chat/mascot-face.webp',
  head: '/chat/mascot-head.webp',
  avatar: '/chat/mascot-avatar.webp',
  full: '/chat/mascot.webp',
};

export function ChatMascot({
  size = 24,
  variant = 'avatar',
  className = '',
  style,
  alt = 'Live Chat Daneswara',
}) {
  return (
    <img
      src={SRC[variant] || SRC.avatar}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 select-none object-contain ${className}`}
      style={{ width: size, height: size, ...style }}
    />
  );
}

/** Varian yang menerima `style` dari NavItem (width/height dari menu). */
export function ChatMascotIcon(props) {
  return <ChatMascot variant="face" size={18} alt="" {...props} />;
}

export default ChatMascot;
