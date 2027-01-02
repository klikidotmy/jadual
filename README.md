# jadual.

PWA untuk pantau semua post TikTok, Facebook dan Threads dalam satu garis masa, dan apa yang kena dibuat sendiri.

- **Jadual**: satu hari satu skrin. Lima titik bawah tarikh = Review, Leman, Pelita (TikTok), Facebook, Threads; titik kosong bermakna tiada post.
- **Kena buat**: post yang gagal, link produk yang belum dipasang, video yang kena dipost sendiri.
- **Stok**: jadual setiap platform sampai bila, video siap yang belum berjadual, draf.
- **Tugas**: tugas berjadual Claude.

Repo ni simpan **kod sahaja**. `tools/kemas.mjs` jalan di Mac: baca Zernio (baca sahaja), folder `Edit Video` dan tugas Claude, sulitkan dengan AES-256-GCM, kemudian tolak dua fail tersulit ke cabang `data` (tanpa sejarah): `data.enc.json` dan `gambar.enc` (cover kecil, berubah hanya bila ada cover baru). App buka fail tu dengan kunci yang disimpan dalam peranti.

- Kemas kini: `node tools/kemas.mjs --push` (tambah `--semak` untuk senarai video yang belum dijadualkan)
- **Facebook** tiada API untuk profil personal. Sumbernya jadual dalam `Tools/facebook-reels/JADUAL.md` + caption dari `Edit Video/Facebook */CAPTION.md`, dan statusnya disemak dengan Creator Dashboard setiap malam (larian D). Post yang lepas masa tapi belum disemak dilabel "Belum disahkan", bukan "dah keluar".
- **Leman dan Pelita**: dibaca dari Buffer (termasuk post manual di profil). Akaun yang belum disambung ikut `Tools/threads-zernio/tiktok_queue_<akaun>.json`, dan dilabel belum disahkan selepas masanya lepas. Item `pending` muncul dalam Stok sebagai belum berjadual.
- Reel Facebook berstatus `belum` dalam JADUAL.md muncul dalam Stok sebagai "tunggu kau drag".
- **Kau post**: video ujian (`uji.cara: app` dalam `Tools/automasi/pelan`) yang dipost sendiri melalui app TikTok.
- Uji dari salinan lain: `JADUAL_REPO=<repo utama> node tools/kemas.mjs`, kemudian buka melalui `localhost` (app baca fail tempatan).
- **Belum link**: video affiliate 30 hari terakhir yang belum ada link produk. API Zernio tak beritahu, jadi `kemas.mjs` baca halaman awam video sendiri: `isECVideo: 1` = produk dah dipasang. Satu-satu, maksimum 30 video setiap larian, dan berhenti bila TikTok tak beri data. Video begitu dilabel "tak dapat disemak", bukan "belum link". Yang dah ada link disimpan dalam `link.json` (tak masuk Git) dan tak dibaca lagi.
- Butang "Dah link" dan "Abaikan" simpan tanda dalam peranti sahaja; tanda gugur kalau semakan selepas itu masih nampak tiada produk.
- `.kunci`: kunci penyulitan, tak masuk Git. Peranti baru dibuka dengan `<app>/#k=<kunci>`.
- Kunci bocor: padam `.kunci`, jalankan `kemas.mjs --push`, sambung semula peranti.
- `tugas-sekali.json` (tak masuk Git): tugas sekali jalan, `[{"nama","at"}]`.
- API key Zernio kekal dalam `Tools/threads-zernio/.env` di Mac.
