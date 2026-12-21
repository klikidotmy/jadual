# jadual.

PWA untuk pantau post yang dah dijadualkan, yang belum, dan yang dah keluar (TikTok + Threads), serta tugas berjadual Claude.

Repo ni simpan **kod sahaja**. `tools/kemas.mjs` jalan di Mac: baca Zernio (baca sahaja), folder `Edit Video` dan tugas Claude, sulitkan dengan AES-256-GCM, kemudian tolak satu fail tersulit ke cabang `data` (tanpa sejarah). App buka fail tu dengan kunci yang disimpan dalam peranti.

- Kemas kini: `node tools/kemas.mjs --push` (tambah `--semak` untuk senarai video yang belum dijadualkan)
- `.kunci`: kunci penyulitan, tak masuk Git. Peranti baru dibuka dengan `<app>/#k=<kunci>`.
- Kunci bocor: padam `.kunci`, jalankan `kemas.mjs --push`, sambung semula peranti.
- `tugas-sekali.json` (tak masuk Git): tugas sekali jalan, `[{"nama","at"}]`.
- API key Zernio kekal dalam `Tools/threads-zernio/.env` di Mac.
