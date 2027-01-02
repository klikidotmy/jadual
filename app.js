'use strict';
const LOKAL = location.hostname === 'localhost';
const ASAL = LOKAL ? '' : 'https://raw.githubusercontent.com/klikidotmy/jadual/data/';
const TZ = 'Asia/Kuala_Lumpur';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const simpan = { get: (k) => { try { return localStorage.getItem('jadual.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('jadual.' + k, v); } catch { /* mod peribadi */ } } };
// Bahagian terakhir diingat selagi app terbuka; buka semula sentiasa mula di Jadual.
const sesi = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } };
let data = null, tab = sesi('tab') || 'jadual', hari = '', plat = 'semua', ralat = '';

// Pautan setup: #k=<kunci>. Simpan dalam peranti, kemudian buang dari bar alamat.
const m = location.hash.match(/^#k=([\w-]{43})$/);
if (m) { simpan.set('kunci', m[1]); history.replaceState(null, '', location.pathname); }
// Pautan dibuka semasa app dah terbuka hanya menukar hash, jadi muat semula supaya kunci dibaca.
addEventListener('hashchange', () => { if (/^#k=/.test(location.hash)) location.reload(); });

const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function bukaBait(iv, ct, kunci) {
  const k = await crypto.subtle.importKey('raw', b64(kunci), 'AES-GCM', false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, ct)));
}
const buka = (enc, kunci) => bukaBait(b64(enc.iv), b64(enc.ct), kunci);

// Gambar cover: satu pek tersulit, disimpan dalam peranti dan dimuat semula hanya bila ada cover baru.
const gambar = new Map(); // kunci -> blob URL
let pek = '';
async function muatGambar() {
  const h = data?.gambar, k = simpan.get('kunci');
  if (!h || h === pek || !k) return;
  try {
    const stor = await caches.open('gambar-jadual').catch(() => null), kunciStor = new URL(`gambar-${h}`, location.href).href;
    let r = await stor?.match(kunciStor); const baru = !r;
    if (baru) r = await fetch(`${ASAL}gambar.enc?h=${h}`);
    if (!r.ok) return;
    const b = new Uint8Array(await r.arrayBuffer());
    const isi = await bukaBait(b.slice(0, 12), b.slice(12), k);
    if (baru && stor && isi._ === h) {
      for (const x of await stor.keys()) await stor.delete(x);
      await stor.put(kunciStor, new Response(b));
    }
    for (const [n, v] of Object.entries(isi)) if (n !== '_' && !gambar.has(n)) gambar.set(n, URL.createObjectURL(new Blob([b64(v)], { type: 'image/webp' })));
    if (isi._ === h) pek = h;
    lukis();
  } catch { /* tanpa gambar pun jadual tetap boleh dibaca */ }
}

const fmt = (o) => { const f = new Intl.DateTimeFormat('ms-MY', { timeZone: TZ, ...o }); return (d) => f.format(d); };
const jamF = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const jam = (at) => jamF.format(new Date(at));
const hariKey = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(at));
const tarikh = fmt({ weekday: 'long', day: 'numeric', month: 'short' });
const pendek = fmt({ day: 'numeric', month: 'short' });
function namaHari(key) {
  const beza = Math.round((Date.parse(key) - Date.parse(hariKey(Date.now()))) / 864e5);
  const t = tarikh(new Date(key + 'T12:00:00+08:00'));
  return beza === 0 ? `Hari ni, ${t}` : beza === 1 ? `Esok, ${t}` : beza === -1 ? `Semalam, ${t}` : t;
}
function tempoh(ms) {
  const min = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(min / 60), d = Math.floor(h / 24);
  return d ? `${d} hari ${h % 24} jam` : h ? `${h} jam ${min % 60} min` : `${min} min`;
}
const PLAT = {
  tiktok: { nama: 'Review', buka: 'https://www.tiktok.com/@bangsoreview' },
  leman: { nama: 'Leman', buka: 'https://www.tiktok.com/@bangsoleman' },
  pelita: { nama: 'Pelita', buka: 'https://www.tiktok.com/@bangsopelita' },
  facebook: { nama: 'Facebook', buka: 'https://www.facebook.com/professional_dashboard/content/content_library' },
  threads: { nama: 'Threads', buka: 'https://www.threads.com/@bangsoreview' },
};
const NOT = 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z';
const LOGO = {
  tiktok: `<svg viewBox="-7 -6 38 38" aria-hidden="true"><path fill="#25F4EE" d="${NOT}" transform="translate(-1 -.8)"/><path fill="#FE2C55" d="${NOT}" transform="translate(1 .8)"/><path fill="#fff" d="${NOT}"/></svg>`,
  facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M16.67 15.54l.53-3.47h-3.33v-2.25c0-.95.47-1.87 1.96-1.87h1.51V4.99s-1.37-.23-2.68-.23c-2.74 0-4.53 1.66-4.53 4.67v2.64H7.08v3.47h3.05V24h3.74v-8.46z"/></svg>',
  threads: '<svg viewBox="-6 -6 36 36" aria-hidden="true"><path fill="#fff" d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221z"/></svg>',
};
LOGO.leman = LOGO.pelita = LOGO.tiktok; // tiga akaun TikTok, warna berbeza
const lencana = (ch) => `<i class="lencana p-${ch}">${LOGO[ch]}</i>`;
const masa = (p) => Date.parse(p.at);
const LEWAT = 15 * 6e4;
const lewat = (p) => p.st === 'scheduled' && masa(p) < Date.now() - LEWAT;
// Data lama tak boleh membuktikan post lewat. Facebook dan post sendiri tak dibaca terus dari platform, jadi tak boleh dituduh lewat.
const sahLewat = (p) => lewat(p) && p.ch !== 'facebook' && !p.sendiri && !p.takSah && Date.parse(data.dikemas) > masa(p) + LEWAT;
const kosong = (t, s) => `<div class="kosong"><h2>${t}</h2><p>${s}</p></div>`;
const tajukSek = (t, n = '') => `<div class="sek"><h2>${t}</h2><span>${n}</span></div>`;

function kotak(p, ch) {
  const u = gambar.get(p.img);
  return `<span class="gb">${u ? `<img src="${u}" alt="" width="48" height="64">` : `<span class="tiada p-${ch || 'kosong'}">${ch ? LOGO[ch] : ''}</span>`}${u && ch ? lencana(ch) : ''}</span>`;
}
const pautan = (p) => (/^https:\/\/(www\.)?(tiktok|threads)\.(com|net)\//.test(p.url || '') ? [p.url, 'Buka post'] : [PLAT[p.ch].buka, `Buka ${PLAT[p.ch].nama}`]);
const aksi = (p) => { const [u, t] = pautan(p); return `<div class="aksi">${p.teks ? `<button data-salin="${esc(p.id)}">Salin caption</button>` : ''}<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a></div>`; };
function tanda1(p, belumLink) {
  if (p.st === 'failed' || p.st === 'partial') return '<span class="tag bad">Gagal</span>';
  if (p.hilang) return '<span class="tag warn">Tiada di profil</span>';
  if (belumLink?.has(p.id)) return '<span class="tag warn">Belum link</span>';
  if (p.st === 'published') return '<svg class="siap" viewBox="0 0 24 24" role="img" aria-label="Dah keluar"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  if (p.sendiri) return '<span class="tag warn">Kau post</span>';
  if (sahLewat(p)) return '<span class="tag bad">Belum keluar</span>';
  return lewat(p) ? '<span class="tag">Belum disahkan</span>' : '';
}
function baris(p, o = {}) {
  const meta = [p.ch && PLAT[p.ch].nama, p.kat !== (p.ch && PLAT[p.ch].nama) && p.kat, o.nota].filter(Boolean).join(' · ');
  const sendiri = p.sendiri ? `<p class="arah">${p.siap ? 'Post sendiri melalui app TikTok, jangan boost.' : 'Video belum siap.'}${p.lagu ? ` Lagu: ${esc(p.lagu.nama)}, volume ${p.lagu.vol}.` : ''}</p>` : '';
  return `<details class="pos" data-id="${esc(p.id || p.tajuk)}"><summary><span class="jam">${esc(o.kiri ?? jam(p.at))}</span>${kotak(p, p.ch)}<span class="ap"><span class="tajuk">${esc(p.tajuk)}</span><span class="meta">${esc(meta)}</span></span>${o.tag ?? tanda1(p, o.belumLink)}</summary><div class="isi">${sendiri}${p.err ? `<p class="arah">${esc(p.err)}</p>` : ''}<p>${esc(p.teks)}</p>${p.ch ? aksi(p) : ''}</div></details>`;
}

// Hari dari post terawal (7 hari lepas) sampai post terakhir berjadual, sekurang-kurangnya seminggu ke depan.
const dalamJadual = () => data.posts.filter((p) => p.st !== 'draft');
const tambah = (k, n) => new Date(Date.parse(k) + n * 864e5).toISOString().slice(0, 10);
function julat() {
  const ni = hariKey(Date.now()), ada = dalamJadual().map((p) => hariKey(p.at)).sort();
  const mula = [ada.find((k) => k >= tambah(ni, -7)) || ni, ni].sort()[0], akhir = [ada[ada.length - 1] || ni, tambah(ni, 6)].sort()[1];
  const out = []; for (let k = mula; k <= akhir; k = tambah(k, 1)) out.push(k);
  return out;
}
const kiraPlat = (list) => Object.fromEntries(Object.keys(PLAT).map((c) => [c, list.filter((p) => p.ch === c).length]));
const hariPendek = fmt({ weekday: 'short' }), nomborHari = fmt({ day: 'numeric' });
function jalurHari() {
  const ni = hariKey(Date.now()), g = new Map();
  for (const p of dalamJadual()) { const k = hariKey(p.at); g.set(k, [...(g.get(k) || []), p]); }
  return julat().map((k) => {
    const n = kiraPlat(g.get(k) || []), d = new Date(k + 'T12:00:00+08:00');
    const sebut = Object.entries(n).map(([c, x]) => `${PLAT[c].nama} ${x || 'tiada'}`).join(', ');
    return `<button data-hari="${k}" class="${k < ni ? 'lepas' : ''}" aria-pressed="${k === hari}" aria-label="${esc(tarikh(d))}: ${sebut}"><span>${k === ni ? 'Hari ni' : esc(hariPendek(d))}</span><strong>${nomborHari(d)}</strong><span class="titik">${Object.entries(n).map(([c, x]) => `<i class="${x ? 'p-' + c : ''}"></i>`).join('')}</span></button>`;
  }).join('');
}
function skrinJadual() {
  const ni = hariKey(Date.now()), semua = dalamJadual().filter((p) => hariKey(p.at) === hari).sort((a, b) => masa(a) - masa(b)), n = kiraPlat(semua);
  const belumLink = new Set(senaraiLink().kerja.map((p) => p.id));
  const list = semua.filter((p) => plat === 'semua' || p.ch === plat), b = (p) => baris(p, { belumLink });
  let h = `<div class="kepala"><h2>${esc(namaHari(hari).replace(/^(Hari ni|Esok|Semalam), /, ''))}</h2><span>${esc((namaHari(hari).match(/^(Hari ni|Esok|Semalam)/) || [''])[0])}</span></div>`;
  h += `<div class="plat" role="group" aria-label="Tapis platform">${[['semua', 'Semua', semua.length], ...Object.keys(PLAT).map((c) => [c, PLAT[c].nama, n[c]])].map(([c, t, x]) => `<button data-plat="${c}" aria-pressed="${c === plat}"><strong>${x}</strong><span>${c === 'semua' ? '' : `<i class="p-${c}"></i>`}${t}</span></button>`).join('')}</div>`;
  const tkh = pendek(new Date(hari + 'T12:00:00+08:00')), nama = plat === 'semua' ? 'post' : `post ${PLAT[plat].nama}`;
  if (!list.length) h += kosong(`Tiada ${nama}`, hari < ni ? `Tak ada yang keluar pada ${tkh}.` : `Belum ada yang dijadualkan untuk ${hari === ni ? 'hari ni' : tkh}.`);
  else if (hari !== ni) h += `<div class="senarai">${list.map(b).join('')}</div>`;
  else {
    // Yang dah lepas dilipat supaya post seterusnya terus nampak; yang bermasalah kekal di luar.
    const kini = Date.now(), dah = list.filter((p) => masa(p) <= kini && !sahLewat(p) && p.st !== 'failed'), lain = list.filter((p) => !dah.includes(p)), depan = lain.find((p) => masa(p) > kini);
    if (dah.length) h += `<details class="lipat" data-id="lipat-${hari}"><summary>${dah.length} dah lepas<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></summary><div class="senarai">${dah.map(b).join('')}</div></details>`;
    const sangkut = lain.filter((p) => masa(p) <= kini);
    if (sangkut.length) h += `<div class="senarai">${sangkut.map(b).join('')}</div>`;
    h += `<p class="kini"><strong data-jam></strong><span ${depan ? `data-lagi="${masa(depan)}"` : ''}>${depan ? '' : 'Semua dah keluar'}</span></p>`;
    h += `<div class="senarai">${lain.filter((p) => masa(p) > kini).map(b).join('')}</div>`;
  }
  const tunggu = data.belum.filter((p) => p.untuk === hari && (plat === 'semua' || (p.ch || 'tiktok') === plat)).length;
  if (tunggu) h += `<button class="esok tunggu" data-tab="stok"><span>${tunggu} video siap untuk ${hari === ni ? 'hari ni' : tkh}</span><span>Belum berjadual</span></button>`;
  const esok = tambah(hari, 1);
  if (julat().includes(esok)) { const x = dalamJadual().filter((p) => hariKey(p.at) === esok).length; h += `<button class="esok" data-hari="${esok}"><span>${esc(namaHari(esok))}</span><span>${x ? `${x} post` : 'Belum ada post'}</span></button>`; }
  if (data.fb?.semak) h += `<p class="nota">Review dan Threads dibaca dari Zernio${data.sumber?.leman === 'buffer' ? ', Leman dari Buffer' : ''}${data.sumber?.pelita === 'buffer' ? ', Pelita dari Buffer' : data.sumber?.pelita === 'belum' ? '. Pelita belum disambung, jadi ikut masa yang dirancang' : ''}. Facebook ikut rekod yang disemak ${pendek(new Date(data.fb.semak))} ${jam(data.fb.semak)}.</p>`;
  return h;
}
// Affiliate yang dah keluar tapi belum ada link produk. `pasti` = halaman TikTok dah dibaca dan memang tiada produk.
const tanda = () => { try { return JSON.parse(simpan.get('link')) || {}; } catch { return {}; } };
function senaraiLink() {
  const l = data.link, t = tanda(), semak = l ? Date.parse(l.semak) : 0;
  const had = Date.now() - 7 * 864e5;
  // Post yang masanya tiba selepas data terakhir: anggap dah keluar, belum ada pautan video.
  const baru = data.posts.filter((p) => p.ch === 'tiktok' && p.kat === 'Affiliate' && p.st === 'scheduled' && !p.sendiri && masa(p) < Date.now() && !sahLewat(p)).map((p) => ({ ...p, baru: 1 }));
  const semua = [...baru, ...(l?.belum || [])].sort((a, b) => masa(b) - masa(a));
  // Tanda manual gugur bila semakan selepas itu masih mengesahkan tiada link.
  const ditanda = (p) => t[p.id] && !(p.pasti && semak > t[p.id]);
  return {
    kerja: semua.filter((p) => !ditanda(p) && (p.baru || p.pasti || masa(p) > had)).map((p) => ({ ...p, ulang: !!t[p.id] })),
    siap: semua.filter(ditanda),
    lama: semua.filter((p) => !ditanda(p) && !p.baru && !p.pasti && masa(p) <= had).length,
  };
}
// Kunci ikut masa sekali, supaya post yang dijadualkan semula lalu gagal lagi tetap muncul.
const kunciRosak = (p) => `${p.id}@${p.at}`;
const semuaRosak = () => data.posts.filter((p) => p.st === 'failed' || p.st === 'partial' || sahLewat(p)).sort((a, b) => masa(b) - masa(a));
const bermasalah = () => { const t = tanda(); return semuaRosak().filter((p) => !t[kunciRosak(p)]); };
const postSendiri = () => data.posts.filter((p) => p.sendiri).sort((a, b) => masa(a) - masa(b));
const bilaPendek = (at) => `${pendek(new Date(at))} ${jam(at)}`;
// Lencana: masalah, link, dan video yang kena dipost sendiri dalam 24 jam.
const kiraBuat = () => bermasalah().length + senaraiLink().kerja.length + postSendiri().filter((p) => p.siap && masa(p) < Date.now() + 864e5).length;
function skrinBuat() {
  const rosak = bermasalah(), app = postSendiri(), { kerja, siap, lama } = senaraiLink();
  const kad = (p, nota, butang) => `<div class="kerja">${kotak(p, p.ch || 'tiktok')}<div><span class="tajuk">${esc(p.tajuk)}</span><span class="meta">${esc(nota)}</span>${butang}</div></div>`;
  let h = '';
  if (rosak.length) h += tajukSek('Tak keluar', rosak.length) + `<div class="senarai">${rosak.map((p) => { const [u, t] = pautan(p); return kad(p, `${PLAT[p.ch].nama} · ${bilaPendek(p.at)} · ${p.st === 'scheduled' ? 'Dah lepas masa' : 'Gagal'}`, `<div class="aksi"><a class="utama" href="${esc(u)}" target="_blank" rel="noopener">${t}</a><button data-link="${esc(kunciRosak(p))}">Abaikan</button></div>`); }).join('')}</div>`;
  if (kerja.length) h += tajukSek('Pasang link produk', kerja.length) + `<div class="senarai">${kerja.map((p) => {
    const nota = p.ulang ? 'Kau dah tanda, tapi TikTok masih tiada produk' : p.baru ? 'Baru keluar' : p.pasti ? '' : 'Tak dapat disemak';
    const url = /^https:\/\/www\.tiktok\.com\//.test(p.url || '') ? p.url : PLAT.tiktok.buka;
    return kad(p, [bilaPendek(p.at), nota].filter(Boolean).join(' · '), `<div class="aksi"><a class="utama" href="${esc(url)}" target="_blank" rel="noopener">${p.url ? 'Buka video' : 'Buka TikTok'}</a><button data-link="${esc(p.id)}">Dah link</button></div>`);
  }).join('')}</div>`;
  if (app.length) h += tajukSek('Post sendiri dalam app TikTok', app.length) + `<div class="senarai">${app.map((p) => kad(p, `${bilaPendek(p.at)} · ${p.siap ? 'Video ada dalam Telegram' : 'Video belum siap'}`, `${p.lagu ? `<p class="arah">Lagu: ${esc(p.lagu.nama)}, volume ${p.lagu.vol}</p>` : ''}${p.teks ? `<div class="aksi"><button data-salin="${esc(p.id)}">Salin caption</button></div>` : ''}`)).join('')}</div>`;
  if (!h) h = kosong('Tiada apa perlu dibuat', 'Semua post keluar ikut masa, dan semua affiliate dah ada link.');
  const t = tanda(), ditanda = [...siap.map((p) => [p, p.id, 'Dah link']), ...semuaRosak().filter((p) => t[kunciRosak(p)]).map((p) => [p, kunciRosak(p), 'Diabaikan'])];
  if (ditanda.length) h += tajukSek('Kau dah tanda', ditanda.length) + `<div class="senarai">${ditanda.map(([p, k, n]) => `<div class="tugas"><span class="ap"><span class="tajuk">${esc(p.tajuk)}</span><span class="meta">${n} · ${bilaPendek(p.at)}</span></span><button class="batal" data-batal="${esc(k)}">Batal</button></div>`).join('')}</div>`;
  return h + (data.link ? `<p class="nota">Link produk disemak ${bilaPendek(data.link.semak)} dari halaman video di TikTok. "Dah link" disimpan dalam peranti ni; semakan seterusnya akan sahkan.${lama ? ` ${lama} video lama belum sempat disemak.` : ''}</p>` : '');
}
function skrinStok() {
  const ni = hariKey(Date.now());
  // Threads memang dijadualkan 48 jam ke depan sahaja, jadi esok masih cukup.
  let h = tajukSek('Jadual sampai bila') + `<div class="senarai">${Object.keys(PLAT).map((c) => {
    const a = data.posts.filter((p) => p.ch === c && p.st === 'scheduled' && !p.sendiri && masa(p) > Date.now()).sort((x, y) => masa(x) - masa(y)), z = a[a.length - 1], k = z && hariKey(z.at);
    return `<div class="tugas">${lencana(c)}<span class="ap"><span class="tajuk">${z ? esc(namaHari(k)) : 'Kosong'}</span><span class="meta">${PLAT[c].nama} · ${a.length} post menunggu</span></span>${!z || k <= (c === 'threads' ? ni : tambah(ni, 1)) ? '<span class="tag warn">Nak habis</span>' : ''}</div>`;
  }).join('')}</div>`;
  const draf = data.posts.filter((p) => p.st === 'draft'), video = data.belum.filter((p) => p.jenis === 'video' && p.ch !== 'facebook'), fbBelum = data.belum.filter((p) => p.ch === 'facebook').sort((a, b) => a.siap.localeCompare(b.siap)), th = data.belum.filter((p) => p.jenis === 'threads').map((p) => ({ ...p, ch: 'threads' }));
  const ikutUntuk = [...video].sort((a, b) => (a.untuk || '9').localeCompare(b.untuk || '9'));
  const blok = (t, s, a, buat) => (a.length ? tajukSek(t, a.length) + `<div class="senarai">${a.map(buat).join('')}</div>${s ? `<p class="nota">${s}</p>` : ''}` : '');
  h += blok('Video siap, belum berjadual', 'Tarikh di kiri ialah hari yang dirancang. Video yang captionnya ditukar masa post manual mungkin masih muncul di sini.', ikutUntuk, (p) => baris(p, { nota: p.jam, kiri: p.untuk ? pendek(new Date(p.untuk + 'T12:00:00+08:00')) : '–', tag: '' }))
    + blok('Facebook, tunggu kau drag', 'Drag folder ke Bulk upload reels, jangan tekan Save, cakap "dah" dekat Claude.', fbBelum, (p) => baris(p, { nota: p.jam, kiri: pendek(new Date(p.siap)), tag: '' }))
    + blok('Draf Threads', 'Tugas pagi akan jadualkan 48 jam ke depan.', th, (p) => baris(p, { kiri: pendek(new Date(p.at)), nota: jam(p.at), tag: '' }))
    + blok('Ditahan di Zernio', 'Takkan keluar selagi statusnya draf.', draf, (p) => baris(p, { kiri: pendek(new Date(p.at)), tag: '<span class="tag warn">Draf</span>' }));
  return h;
}
const HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
function cron(c) {
  const [mi, h, dom, , dow] = c.split(' ');
  if (!/^\d+$/.test(mi) || !/^\d+$/.test(h)) return c;
  const t = `${h.padStart(2, '0')}:${mi.padStart(2, '0')}`;
  return dow !== '*' ? `Setiap ${dow.split(',').map((d) => HARI[d % 7] || d).join(', ')} ${t}` : dom !== '*' ? `Setiap ${dom} haribulan ${t}` : `Setiap hari ${t}`;
}
function skrinTugas() {
  const t = data.tugas;
  if (!t.length) return kosong('Tiada tugas', 'Tiada tugas Claude yang dijadualkan.');
  const pukul = (x) => (x.at ? jam(x.at) : cron(x.cron).slice(-5));
  return tajukSek('Tugas Claude', t.length) + `<div class="senarai">${[...t].sort((a, b) => pukul(a).localeCompare(pukul(b))).map((x) => {
    const siap = x.at && Date.parse(x.at) < Date.now();
    const bila = x.at ? `Sekali, ${bilaPendek(x.at)}` : cron(x.cron);
    const last = x.last ? `, terakhir jalan ${bilaPendek(x.last)}` : '';
    return `<div class="tugas"><span class="jam">${x.at ? jam(x.at) : /^\d+ \d+ /.test(x.cron) ? cron(x.cron).slice(-5) : ''}</span><span class="ap"><span class="tajuk">${esc(x.nama)}</span><span class="meta">${esc(bila + last)}</span></span>${!x.aktif ? '<span class="tag warn">Mati</span>' : siap ? '<span class="tag">Masa dah lepas</span>' : ''}</div>`;
  }).join('')}</div><p class="nota">Tugas ni jalan di Mac. Claude mesti terbuka dan Mac tak tidur.</p>`;
}
function skrinSambung() {
  return `<form class="sambung" id="sambung"><h2>Sambung peranti ni</h2><p>Data jadual disulitkan. Buka pautan setup sekali, atau tampal kunci di sini.</p><label for="k">Kunci</label><input id="k" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="utama">Sambung</button><p class="ralat" role="alert">${esc(ralat)}</p></form>`;
}

// Tulis semula hanya bila berubah, supaya tatal dan baris yang dibuka tak terganggu setiap 30 saat.
function pasang(el, html) {
  if (el.dataset.h === String(html.length) && el._h === html) return false;
  const buka = new Set([...el.querySelectorAll('details[open]')].map((d) => d.dataset.id));
  el.innerHTML = html; el._h = html; el.dataset.h = html.length;
  el.querySelectorAll('details').forEach((d) => { if (buka.has(d.dataset.id)) d.open = true; });
  return true;
}
const SKRIN = { jadual: skrinJadual, buat: skrinBuat, stok: skrinStok, claude: skrinTugas };
let hariLukis = hariKey(Date.now());
function lukis() {
  const v = $('#view'), ada = !!simpan.get('kunci') && !!data;
  $('#bar').hidden = !ada; $('#hari').hidden = !ada || tab !== 'jadual';
  if (!ada) {
    pasang(v, !simpan.get('kunci') ? skrinSambung() : ralat ? kosong('Data tak dapat dibuka', esc(ralat)) : kosong('Memuatkan', 'Mengambil jadual terkini.'));
    $('#sync').textContent = '';
    return;
  }
  document.querySelectorAll('.bar button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  const ni = hariKey(Date.now());
  if (!hari || (hari === hariLukis && ni !== hariLukis)) hari = ni; // lepas tengah malam, "hari ni" ikut berubah
  hariLukis = ni;
  const umur = Date.now() - Date.parse(data.dikemas), s = $('#sync');
  s.textContent = `${ralat ? ralat + ' ' : ''}Data ${umur < 9e4 ? 'baru sahaja' : tempoh(umur) + ' lepas'}`;
  s.classList.toggle('lama', umur > 3 * 36e5 || !!ralat);
  $('#kira').textContent = kiraBuat() || '';
  if (tab === 'jadual') { const j = $('#hari'), x = j.scrollLeft; if (pasang(j, jalurHari())) j.scrollLeft = x; }
  pasang(v, SKRIN[tab]());
  const l = $('[data-lagi]'), n = $('[data-jam]');
  if (n) n.textContent = jam(Date.now());
  if (l) l.textContent = `Seterusnya dalam ${tempoh(+l.dataset.lagi - Date.now())}`;
}
// Letak hari yang dipilih di tengah jalur.
const hariNampak = () => { const j = $('#hari'), b = j.querySelector('[aria-pressed=true]'); if (b) j.scrollLeft = b.offsetLeft - (j.clientWidth - b.offsetWidth) / 2; };
async function muat() {
  const k = simpan.get('kunci');
  if (!k) return lukis();
  $('#refresh').classList.add('busy');
  try {
    const r = await fetch(`${ASAL}data.enc.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('net');
    const teks = await r.text();
    try { data = await buka(JSON.parse(teks), k); } catch { throw new Error('kunci'); }
    simpan.set('data', teks); ralat = '';
  } catch (e) {
    if (e.message === 'kunci' && !data) { ralat = 'Kunci tak padan. Semak pautan setup.'; simpan.set('kunci', ''); } else ralat = 'Tak dapat kemas kini.';
  }
  $('#refresh').classList.remove('busy');
  lukis();
  muatGambar();
}

async function salin(b) {
  const p = data.posts.find((x) => x.id === b.dataset.salin); if (!p) return;
  const asal = b.textContent;
  let ok = true;
  try { await navigator.clipboard.writeText(p.teks); } catch { // pelayar yang sekat papan klip: guna cara lama
    const x = Object.assign(document.createElement('textarea'), { value: p.teks, readOnly: true });
    x.className = 'salinan'; b.after(x); x.select(); ok = document.execCommand('copy'); x.remove(); b.focus({ preventScroll: true });
  }
  b.textContent = ok ? 'Dah disalin' : 'Tak dapat salin';
  setTimeout(() => { b.textContent = asal; }, 1800);
}
document.addEventListener('click', (e) => {
  const cari = (s) => e.target.closest(s), t = cari('[data-tab]'), h = cari('[data-hari]'), c = cari('[data-plat]'), l = cari('[data-link],[data-batal]'), y = cari('[data-salin]');
  if (y) salin(y);
  if (l) {
    const s = tanda(), id = l.dataset.link || l.dataset.batal;
    if (l.dataset.link) s[id] = Date.now(); else delete s[id];
    for (const k in s) if (s[k] < Date.now() - 45 * 864e5) delete s[k];
    simpan.set('link', JSON.stringify(s)); lukis(); $('#view').focus({ preventScroll: true });
  }
  if (t) {
    if (t.dataset.tab === 'jadual' && tab === 'jadual') hari = hariKey(Date.now()); // tekan Jadual sekali lagi: balik ke hari ni
    tab = t.dataset.tab; sesi('tab', tab); lukis(); scrollTo(0, 0); hariNampak();
  }
  if (h) { const dalam = !!h.closest('#hari'); hari = h.dataset.hari; lukis(); scrollTo(0, 0); hariNampak(); $(dalam ? '#hari [aria-pressed=true]' : '#view').focus({ preventScroll: true }); }
  if (c) { plat = c.dataset.plat; lukis(); $(`[data-plat="${plat}"]`)?.focus({ preventScroll: true }); }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const k = ($('#k').value.trim().match(/([\w-]{43})$/) || [])[1];
  if (!k) { ralat = 'Kunci tak lengkap.'; return lukis(); }
  simpan.set('kunci', k); ralat = ''; muat();
});
$('#refresh').addEventListener('click', muat);
// Jalur hari melekat sebaik baris logo habis ditatal; masa tu baru ia perlukan latar pejal.
const tatal = () => document.documentElement.classList.toggle('tatal', scrollY >= $('.top').offsetHeight);
addEventListener('scroll', tatal, { passive: true }); tatal();
document.addEventListener('visibilitychange', () => { if (!document.hidden) muat(); });
setInterval(() => { if (!document.hidden && data) lukis(); }, 3e4);
setInterval(() => { if (!document.hidden) muat(); }, 5 * 6e4);

(async () => {
  if (!SKRIN[tab]) tab = 'jadual';
  const lama = simpan.get('data'), k = simpan.get('kunci');
  if (lama && k) { try { data = await buka(JSON.parse(lama), k); } catch { /* ambil semula */ } }
  lukis(); hariNampak(); muatGambar();
  await muat();
  hariNampak();
})();
if ('serviceWorker' in navigator && !LOKAL) navigator.serviceWorker.register('sw.js');
