# jadual.

PWA untuk pantau post yang dah dijadualkan, yang belum, dan yang dah keluar (TikTok + Threads), serta tugas berjadual Claude.

Repo ni simpan **kod sahaja**. `tools/kemas.mjs` jalan di Mac: baca Zernio (baca sahaja), folder `Edit Video` dan tugas Claude, sulitkan dengan AES-256-GCM, kemudian tolak satu fail tersulit ke cabang `data` (tanpa sejarah). App buka fail tu dengan kunci yang disimpan dalam peranti.

- Kemas kini: `node tools/kemas.mjs --push` (tambah `--semak` untuk senarai video yang belum dijadualkan)
- **Belum link**: video affiliate 30 hari terakhir yang belum ada link produk. API Zernio tak beritahu, jadi `kemas.mjs` baca halaman awam video sendiri: `isECVideo: 1` = produk dah dipasang. Satu-satu, maksimum 30 video setiap larian, dan berhenti bila TikTok tak beri data. Video begitu dilabel "tak dapat disemak", bukan "belum link". Yang dah ada link disimpan dalam `link.json` (tak masuk Git) dan tak dibaca lagi.
- Butang "Dah link" simpan tanda dalam peranti sahaja; tanda gugur kalau semakan selepas itu masih nampak tiada produk.
- `.kunci`: kunci penyulitan, tak masuk Git. Peranti baru dibuka dengan `<app>/#k=<kunci>`.
- Kunci bocor: padam `.kunci`, jalankan `kemas.mjs --push`, sambung semula peranti.
- `tugas-sekali.json` (tak masuk Git): tugas sekali jalan, `[{"nama","at"}]`.
- API key Zernio kekal dalam `Tools/threads-zernio/.env` di Mac.
