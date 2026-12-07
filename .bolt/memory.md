# Project memory

## Product intent & audience

- Aplikasi dengan form booking tanpa backend/database: isian form dikirim sebagai pesan WhatsApp (wa.me link) ke pemilik.
- Layanan: pendamping pribadi hari wisuda di Solo Raya & Yogyakarta (brand: GradsmateAssist).
- Pengguna bahasa Indonesia; UI dan komunikasi dalam Bahasa Indonesia.
- Tidak ada kebutuhan rekapan/arsip pengajuan — pengguna secara eksplisit menolak penyimpanan data pengajuan.

## Brand personality & voice

- Praktis, langsung, dan hangat/santai (mis. copy share link: "Butuh pendamping/teman wisuda? bisa ke gradsmateassist yaa").
- Fokus pada alur booking yang sederhana bagi pengunjung.

## Visual design & UX direction

- Pola utama: form → validasi → generate pesan WhatsApp → buka link WhatsApp.
- Social preview: default Bolt dihapus; judul tab & og:title memakai "Butuh pendamping/teman wisuda? Bisa ke GradsmateAssist yaa", deskripsi "Pendamping pribadi hari wisudamu di Solo Raya & Yogyakarta. Ayoo, booking sekarang!" — tanpa og:image saat ini.
- Stack: Vite + React, Tailwind, lucide-react, path alias `@/`.

## Decisions, constraints & rationale

- Data pengajuan tidak disimpan di mana pun; tabel rekapan di database sudah dihapus (keputusan eksplisit pengguna).
- Pengiriman sepenuhnya via WhatsApp — menghindari kebutuhan backend.
- Share link dibersihkan dari branding Bolt; tanpa gambar default, memakai copy promosi wisuda sebagai judul/deskripsi (permintaan eksplisit pengguna).

## Open questions & assumptions

- Asumsi: nomor WhatsApp tujuan sudah dikonfigurasi di kode form.
- Belum dikonfirmasi: apakah og:image akan memakai logo GradsmateAssist (sudah ditawarkan, user belum menjawab).
- Belum diketahui: apakah ada data lain (non-booking) yang masih perlu backend/database.
- Risiko: data pengajuan tidak bisa ditelusuri kembali; konfirmasi sebelum menambahkan penyimpanan lagi.