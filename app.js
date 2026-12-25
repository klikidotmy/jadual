'use strict';
const DATA = 'https://raw.githubusercontent.com/klikidotmy/jadual/data/data.enc.json';
const LOKAL = location.hostname === 'localhost';
const TZ = 'Asia/Kuala_Lumpur';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const simpan = { get: (k) => { try { return localStorage.getItem('jadual.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('jadual.' + k, v); } catch { /* mod peribadi */ } } };
let data = null, tab = simpan.get('tab') || 'jadual', tapis = 'Semua', ralat = '';

// Pautan setup: #k=<kunci>. Simpan dalam peranti, kemudian buang dari bar alamat.
const m = location.hash.match(/^#k=([\w-]{43})$/);
if (m) { simpan.set('kunci', m[1]); history.replaceState(null, '', location.pathname); }

const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function buka(enc, kunci) {
  const k = await crypto.subtle.importKey('raw', b64(kunci), 'AES-GCM', false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(enc.iv) }, k, b64(enc.ct));
  return JSON.parse(new TextDecoder().decode(pt));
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
const kelas = (k) => 'k-' + k.toLowerCase().replace(/\s+/g, '-');
const platform = { tiktok: 'TikTok', threads: 'Threads' };
const organik = (p) => p.ch === 'tiktok' && p.kat !== 'Affiliate';
const LEWAT = 15 * 6e4;
const lewat = (p) => p.st === 'scheduled' && Date.parse(p.at) < Date.now() - LEWAT;
// Data lama tak boleh membuktikan post lewat: hanya kira jika data diambil selepas masa post.
const sahLewat = (p) => lewat(p) && Date.parse(data.dikemas) > Date.parse(p.at) + LEWAT;
const ikut = (p) => tapis === 'Semua' || p.kat === tapis;

function baris(p, kiri, tag) {
  const meta = [p.kat, p.ch && p.kat !== 'Threads' ? platform[p.ch] : ''].filter(Boolean).join(' · ');
  const link = /^https:\/\/(www\.)?(tiktok|threads)\.(com|net)\//.test(p.url || '') ? `<br><a href="${esc(p.url)}" target="_blank" rel="noopener">Buka post</a>` : '';
  return `<details><summary><span class="jam">${esc(kiri)}</span><span><span class="tajuk">${esc(p.tajuk)}</span><span class="meta"><i class="dot ${kelas(p.kat)}"></i>${esc(meta)}</span></span>${tag || '<span></span>'}</summary><div class="isi">${esc(p.teks)}${link}</div></details>`;
}
function ikutHari(list, buat, turun) {
  const g = new Map();
  for (const p of list) { const k = hariKey(p.at); g.set(k, [...(g.get(k) || []), p]); }
  return [...g].sort((a, b) => (turun ? b[0].localeCompare(a[0]) : a[0].localeCompare(b[0]))).map(([k, a]) => {
    const org = a.filter(organik).length, af = a.filter((p) => p.kat === 'Affiliate').length, th = a.filter((p) => p.ch === 'threads').length;
    const kira = [org && `${org} organik`, af && `${af} affiliate`, th && `${th} Threads`].filter(Boolean).join(', ');
    return `<div class="hari"><h2>${esc(namaHari(k))}</h2><span>${kira}</span></div><div class="senarai">${a.map(buat).join('')}</div>`;
  }).join('');
}
function cip(list) {
  const kats = [...new Set(list.map((p) => p.kat))].sort();
  if (tapis !== 'Semua' && !kats.includes(tapis)) tapis = 'Semua';
  if (kats.length < 2) return '';
  return `<div class="tapis" role="group" aria-label="Tapis kategori">${['Semua', ...kats].map((k) => `<button data-tapis="${esc(k)}" aria-pressed="${k === tapis}">${esc(k)}</button>`).join('')}</div>`;
}
const kosong = (t, s) => `<div class="kosong"><h2>${t}</h2><p>${s}</p></div>`;

function skrinJadual() {
  const asc = (a, b) => Date.parse(a.at) - Date.parse(b.at);
  const sch = data.posts.filter((p) => p.st === 'scheduled').sort(asc);
  const depan = sch.filter((p) => !lewat(p));
  const gagal = data.posts.filter((p) => p.st === 'failed' || p.st === 'partial');
  const tertunggak = sch.filter(sahLewat);
  const next = depan.find((p) => Date.parse(p.at) > Date.now());
  const tk = depan.filter((p) => p.ch === 'tiktok');
  const org = depan.filter(organik);
  const akhir = (a) => (a.length ? pendek(new Date(a[a.length - 1].at)) : '–');
  let h = '';
  if (gagal.length) h += `<section class="amaran"><h2>${gagal.length} post gagal</h2>${gagal.map((p) => `<p><strong>${esc(p.tajuk)}</strong> (${esc(platform[p.ch])}, ${pendek(new Date(p.at))} ${jam(p.at)})${p.err ? `<br>${esc(p.err)}` : ''}</p>`).join('')}</section>`;
  if (tertunggak.length) h += `<section class="amaran kuning"><h2>${tertunggak.length} post dah lepas masa tapi belum keluar</h2>${tertunggak.map((p) => `<p>${esc(p.tajuk)}, sepatutnya ${jam(p.at)}</p>`).join('')}</section>`;
  if (next) h += `<section class="hero"><p>Post seterusnya, ${esc(namaHari(hariKey(next.at)).split(',')[0].toLowerCase())} ${jam(next.at)}</p><p class="bila">${tempoh(Date.parse(next.at) - Date.now())} lagi</p><p class="apa">${esc(next.tajuk)}</p><p>${esc(next.kat)}${next.kat === 'Threads' ? '' : ' · ' + platform[next.ch]}</p></section>`;
  h += `<div class="fakta"><div><strong>${depan.length}</strong><span>dalam jadual</span></div><div><strong>${akhir(org)}</strong><span>organik terakhir</span></div><div><strong>${akhir(tk.filter((p) => !organik(p)))}</strong><span>affiliate terakhir</span></div></div>`;
  if (!depan.length) return h + kosong('Jadual kosong', 'Tiada post akan datang di Zernio.');
  return h + cip(depan) + ikutHari(depan.filter(ikut), (p) => baris(p, jam(p.at)));
}
function skrinBelum() {
  const draf = data.posts.filter((p) => p.st === 'draft').map((p) => ({ ...p, tahan: 1 }));
  const semua = [...draf, ...data.belum];
  if (!semua.length) return kosong('Semua dah dijadualkan', 'Tiada draf atau video siap yang tertinggal.');
  const f = semua.filter(ikut);
  const blok = (t, s, a, buat) => (a.length ? `<div class="hari"><h2>${t}</h2><span>${a.length}</span></div><div class="senarai">${a.map(buat).join('')}</div>${s ? `<p class="nota">${s}</p>` : ''}` : '');
  return cip(semua)
    + blok('Ditahan di Zernio', 'Ada tarikh cadangan, tapi takkan keluar selagi statusnya draf.', f.filter((p) => p.tahan), (p) => baris(p, pendek(new Date(p.at)), '<span class="tag warn">Draf</span>'))
    + blok('Video siap', 'Video 14 hari terakhir yang captionnya tak jumpa di TikTok atau Zernio. Kalau caption ditukar masa post manual, video tu masih muncul di sini.', f.filter((p) => p.jenis === 'video'), (p) => baris({ ...p, ch: '' }, pendek(new Date(p.siap))))
    + blok('Draf Threads', 'Tugas pagi akan lulus dan jadualkan 48 jam ke depan.', f.filter((p) => p.jenis === 'threads'), (p) => baris(p, pendek(new Date(p.at)), `<span class="tag">${jam(p.at)}</span>`));
}
// Affiliate yang dah keluar tapi belum ada link produk. `pasti` = halaman TikTok dah dibaca dan memang tiada produk.
const tanda = () => { try { return JSON.parse(simpan.get('link')) || {}; } catch { return {}; } };
function senaraiLink() {
  const l = data.link, t = tanda(), semak = l ? Date.parse(l.semak) : 0;
  const had = Date.now() - 7 * 864e5;
  // Post yang masanya tiba selepas data terakhir: anggap dah keluar, belum ada pautan video.
  const baru = data.posts.filter((p) => p.ch === 'tiktok' && p.kat === 'Affiliate' && p.st === 'scheduled' && Date.parse(p.at) < Date.now() && !sahLewat(p)).map((p) => ({ ...p, baru: 1 }));
  const semua = [...baru, ...(l?.belum || [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  // Tanda manual gugur bila semakan selepas itu masih mengesahkan tiada link.
  const ditanda = (p) => t[p.id] && !(p.pasti && semak > t[p.id]);
  return {
    kerja: semua.filter((p) => !ditanda(p) && (p.baru || p.pasti || Date.parse(p.at) > had)).map((p) => ({ ...p, ulang: !!t[p.id] })),
    siap: semua.filter(ditanda),
    lama: semua.filter((p) => !ditanda(p) && !p.baru && !p.pasti && Date.parse(p.at) <= had).length,
  };
}
function skrinLink() {
  if (!data.link) return kosong('Belum ada semakan', 'Senarai ni muncul lepas data dikemas kini sekali lagi.');
  const { kerja, siap, lama } = senaraiLink();
  const kad = (p) => {
    const nota = p.ulang ? 'Kau dah tanda, tapi TikTok masih tiada produk' : p.baru ? 'Baru keluar ikut jadual' : p.pasti ? '' : 'Tak dapat disemak';
    const url = /^https:\/\/www\.tiktok\.com\//.test(p.url || '') ? p.url : 'https://www.tiktok.com/@bangsoreview';
    return `<div class="kerja"><span class="tajuk">${esc(p.tajuk)}</span><span class="meta">${esc([pendek(new Date(p.at)) + ' ' + jam(p.at), nota].filter(Boolean).join(' · '))}</span><div class="aksi"><a href="${esc(url)}" target="_blank" rel="noopener">${p.url ? 'Buka video' : 'Buka profil'}</a><button data-link="${esc(p.id)}">Dah link</button></div></div>`;
  };
  let h = kerja.length
    ? `<div class="hari"><h2>Belum link produk</h2><span>${kerja.length} video</span></div><div class="senarai">${kerja.map(kad).join('')}</div>`
    : kosong('Semua dah ada link', `Tiada video affiliate ${data.link.hari} hari terakhir yang tertinggal link produk.`);
  if (siap.length) h += `<div class="hari"><h2>Kau tanda dah link</h2><span>${siap.length}</span></div><div class="senarai">${siap.map((p) => `<div class="baris"><span class="jam">${pendek(new Date(p.at))}</span><span class="tajuk">${esc(p.tajuk)}</span><button class="batal" data-batal="${esc(p.id)}">Batal</button></div>`).join('')}</div>`;
  return h + `<p class="nota">Disemak ${pendek(new Date(data.link.semak))} ${jam(data.link.semak)} dari halaman video di TikTok. "Dah link" disimpan dalam peranti ni; semakan seterusnya akan sahkan.${lama ? ` ${lama} video lama belum sempat disemak.` : ''}</p>`;
}
function skrinKeluar() {
  const a = data.posts.filter((p) => p.st === 'published').sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
  if (!a.length) return kosong('Belum ada post', 'Tiada post keluar dalam 7 hari terakhir.');
  return cip(a) + ikutHari(a.filter(ikut), (p) => baris(p, jam(p.at), p.hilang && '<span class="tag warn">Tiada di profil</span>'), true) + '<p class="nota">7 hari terakhir, termasuk yang dipost manual di TikTok.</p>';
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
  return `<div class="hari"><h2>Tugas Claude</h2><span>${t.length}</span></div><div class="senarai">${t.map((x) => {
    const siap = x.at && Date.parse(x.at) < Date.now();
    const bila = x.at ? `Sekali, ${pendek(new Date(x.at))} ${jam(x.at)}` : cron(x.cron);
    const last = x.last ? `, terakhir jalan ${pendek(new Date(x.last))} ${jam(x.last)}` : '';
    return `<div class="baris tugas"><span class="jam">${x.at ? jam(x.at) : /^\d+ \d+ /.test(x.cron) ? cron(x.cron).slice(-5) : ''}</span><span><span class="tajuk">${esc(x.nama)}</span><span class="meta">${esc(bila + last)}</span></span><span class="tag ${!x.aktif ? 'warn' : ''}">${!x.aktif ? 'Mati' : siap ? 'Masa dah lepas' : 'Aktif'}</span></div>`;
  }).join('')}</div><p class="nota">Tugas ni jalan di Mac. Claude mesti terbuka dan Mac tak tidur.</p>`;
}
function skrinSambung() {
  return `<form class="sambung" id="sambung"><h2>Sambung peranti ni</h2><p>Data jadual disulitkan. Buka pautan setup sekali, atau tampal kunci di sini.</p><label for="k">Kunci</label><input id="k" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="utama">Sambung</button><p class="ralat" role="alert">${esc(ralat)}</p></form>`;
}

function lukis() {
  const v = $('#view'), ada = !!simpan.get('kunci') && !!data;
  $('.tabs').hidden = !ada;
  document.querySelectorAll('.tabs button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  if (!ada) {
    v.innerHTML = !simpan.get('kunci') ? skrinSambung() : ralat ? kosong('Data tak dapat dibuka', esc(ralat)) : kosong('Memuatkan', 'Mengambil jadual terkini.');
    $('#sync').textContent = '';
    return;
  }
  const umur = Date.now() - Date.parse(data.dikemas), s = $('#sync');
  s.textContent = `${ralat ? ralat + ' ' : ''}Data ${umur < 9e4 ? 'baru sahaja' : tempoh(umur) + ' lepas'}`;
  s.classList.toggle('lama', umur > 3 * 36e5 || !!ralat);
  const buka = new Set([...v.querySelectorAll('details[open] .tajuk')].map((e) => e.textContent));
  $('#kira-link').textContent = (data.link && senaraiLink().kerja.length) || '';
  v.innerHTML = { jadual: skrinJadual, link: skrinLink, belum: skrinBelum, keluar: skrinKeluar, tugas: skrinTugas }[tab]();
  v.querySelectorAll('details').forEach((d) => { if (buka.has($('.tajuk', d).textContent)) d.open = true; });
}
const tabNampak = () => $('.tabs [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
async function muat() {
  const k = simpan.get('kunci');
  if (!k) return lukis();
  $('#refresh').classList.add('busy');
  try {
    const r = await fetch(`${LOKAL ? 'data.enc.json' : DATA}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('net');
    const teks = await r.text();
    try { data = await buka(JSON.parse(teks), k); } catch { throw new Error('kunci'); }
    simpan.set('data', teks); ralat = '';
  } catch (e) {
    if (e.message === 'kunci' && !data) { ralat = 'Kunci tak padan. Semak pautan setup.'; simpan.set('kunci', ''); } else ralat = 'Tak dapat kemas kini.';
  }
  $('#refresh').classList.remove('busy');
  lukis();
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]'), c = e.target.closest('[data-tapis]'), l = e.target.closest('[data-link],[data-batal]');
  if (l) {
    const s = tanda(), id = l.dataset.link || l.dataset.batal;
    if (l.dataset.link) s[id] = Date.now(); else delete s[id];
    for (const k in s) if (s[k] < Date.now() - 45 * 864e5) delete s[k];
    simpan.set('link', JSON.stringify(s)); lukis(); $('#view').focus({ preventScroll: true });
  }
  if (t) { tab = t.dataset.tab; tapis = 'Semua'; simpan.set('tab', tab); lukis(); scrollTo(0, 0); tabNampak(); }
  if (c) { const x = c.parentElement.scrollLeft; tapis = c.dataset.tapis; lukis(); const n = $('.tapis'); if (n) { n.scrollLeft = x; n.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true }); } }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const k = ($('#k').value.trim().match(/([\w-]{43})$/) || [])[1];
  if (!k) { ralat = 'Kunci tak lengkap.'; return lukis(); }
  simpan.set('kunci', k); ralat = ''; muat();
});
$('#refresh').addEventListener('click', muat);
document.addEventListener('visibilitychange', () => { if (!document.hidden) muat(); });
setInterval(() => { if (!document.hidden && data) lukis(); }, 3e4);
setInterval(() => { if (!document.hidden) muat(); }, 5 * 6e4);

(async () => {
  if (!['jadual', 'link', 'belum', 'keluar', 'tugas'].includes(tab)) tab = 'jadual';
  const lama = simpan.get('data'), k = simpan.get('kunci');
  if (lama && k) { try { data = await buka(JSON.parse(lama), k); } catch { /* ambil semula */ } }
  lukis();
  tabNampak();
  await muat();
})();
if ('serviceWorker' in navigator && !LOKAL) navigator.serviceWorker.register('sw.js');
