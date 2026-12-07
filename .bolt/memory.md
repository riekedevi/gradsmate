# Project memory

## Product intent & audience

- Aplikasi dengan fitur form booking yang bekerja tanpa backend/database: isian form langsung dikirim sebagai pesan WhatsApp (wa.me link) ke pemilik.
- Pengguna bahasa Indonesia; UI dan komunikasi dalam Bahasa Indonesia.
- Tidak ada kebutuhan rekapan/arsip pengajuan — pengguna secara eksplisit menolak penyimpanan data pengajuan.
- Ada ketertarikan pada tampilan link sharing (social preview): gambar default Bolt dihapus dari tag pratinjau agar tidak muncul saat link dibagikan.

## Brand personality & voice

- Praktis dan langsung; fokus pada alur pengajuan yang sederhana bagi pengunjung.

## Visual design & UX direction

- Form booking dengan validasi tetap dipertahankan; tampilan halaman tidak berubah saat penghapusan database dan image default.
- Pola yang dipakai: form → validasi → generate pesan WhatsApp → buka link WhatsApp.
- Social preview meta dibersihkan dari aset default Bolt; opsi ke depan: pakai logo "GradsmateAssist" sebagai og:image (ditawarkan, belum dikonfirmasi).
- Stack: Vite + React, Tailwind, lucide-react, path alias `@/`.

## Decisions, constraints & rationale

- Tabel rekapan pengajuan di database telah dihapus beserta data lama; form tidak menyimpan data ke mana pun (keputusan eksplisit pengguna).
- Gambar default Bolt dihapus dari tag pratinjau share link agar branding Bolt tidak muncul saat link disebar (permintaan eksplisit pengguna).
- Alur pengiriman sepenuhnya via WhatsApp, bukan penyimpanan server — menghindari kebutuhan backend.

## Open questions & assumptions

- Asumsi: nomor WhatsApp tujuan sudah dikonfigurasi di kode form.
- Belum dikonfirmasi: apakah pengguna ingin og:image memakai logo GradsmateAssist (sudah ditawarkan).
- Belum diketahui: apakah ada data lain (non-booking) yang masih perlu backend/database.
- Risiko: data pengajuan tidak bisa ditelusuri kembali jika pengguna berubah pikiran; konfirmasi sebelum menambahkan penyimpanan lagi.