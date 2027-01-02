#!/usr/bin/env node
// Kumpul jadual posting, sulitkan, tolak ke cabang `data`. Guna: node tools/kemas.mjs [--push] [--semak]
// Baca sahaja pada Zernio. Kunci API kekal di Mac; yang naik ke GitHub hanyalah teks tersulit.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { webcrypto as wc, randomBytes, createHash } from 'node:crypto';

const APP = path.resolve(import.meta.dirname, '..');
const REPO = process.env.JADUAL_REPO || path.resolve(APP, '../..'); // JADUAL_REPO: uji dari salinan lain
const WT = path.join(REPO, '.claude/worktrees');
const API = 'https://zernio.com/api/v1';
const TIKTOK = '6b1ab8e7ef0e976d7c1c89f3';
const args = new Set(process.argv.slice(2));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const ls = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
const roots = [REPO, ...ls(WT).filter((e) => e.isDirectory()).map((e) => path.join(WT, e.name))];

function apiKey() {
  const t = fs.readFileSync(path.join(REPO, 'Tools/threads-zernio/.env'), 'utf8');
  const m = t.match(/^\s*ZERNIO_API_KEY\s*=\s*(.+)$/m);
  if (!m) throw new Error('ZERNIO_API_KEY tiada');
  return m[1].trim().replace(/^["']|["']$/g, '');
}
const KEY = apiKey();
async function get(p) {
  const r = await fetch(API + p, { headers: { Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error(`Zernio ${r.status} pada ${p.split('?')[0]}`);
  return r.json();
}
async function all(p) {
  const a = await get(`${p}&page=1`);
  const n = a.pagination?.pages || 1;
  const rest = await Promise.all(Array.from({ length: Math.max(0, n - 1) }, (_, i) => get(`${p}&page=${i + 2}`)));
  return [a, ...rest].flatMap((x) => x.posts || []);
}

const words = (s) => new Set((s || '').toLowerCase().replace(/#\S+/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean));
function same(a, b) {
  if (a.size < 4 || b.size < 4) return false;
  let n = 0; for (const w of a) if (b.has(w)) n++;
  return n / (a.size + b.size - n) >= 0.65 || n / Math.min(a.size, b.size) >= 0.85;
}

function kategori(text, src = '') {
  const t = (text || '').toLowerCase();
  if (/^fail kes/.test(t) || /#failkes/.test(t)) return 'Fail Kes';
  if (/^bedah bisnes/.test(t) || /#bedahbisnes/.test(t)) return 'Bedah Bisnes';
  if (/#pelita\b/.test(t) || /\/Islamik\//.test(src)) return 'Pelita';
  if (/#lawak\b/.test(t) || /\/Lawak\//.test(src)) return 'Lawak';
  if (/beg kuning/.test(t)) return 'Affiliate';
  if (/#politikmalaysia|bn dah keluar/.test(t) || /BN Keluar/.test(src)) return 'Isu Semasa';
  if (/\/Tutorial\//.test(src) || /#tipsiphone|#iphone|#ios/.test(t)) return 'Tutorial';
  if (/\/Bedah Bisnes\//.test(src)) return 'Bedah Bisnes';
  if (/\/(Isu Semasa|Automotif)\//.test(src) || /#protons70|#owners70/.test(t)) return 'Automotif';
  return 'Affiliate';
}
// Folder video yang ada, dan cover di dalamnya (terus, atau dalam v1/v2 yang terbaru).
function cover(src) {
  if (!src) return null;
  for (const root of roots) {
    const d = path.join(root, src);
    const sub = ls(d).filter((e) => e.isDirectory() && /^v\d+$/.test(e.name)).map((e) => path.join(d, e.name)).sort().reverse();
    for (const x of [d, ...sub]) {
      const f = ls(x).map((e) => e.name).filter((n) => /cover.*\.png$/i.test(n)).sort()[0];
      if (f) return path.join(x, f);
    }
  }
  return null;
}
const GAMBAR = path.join(APP, '.gambar');
const guna = new Map(); // kunci gambar -> fail cover
function gambar(src) {
  const f = cover(src);
  if (!f) return null;
  const k = createHash('sha1').update(`${path.basename(f)}|${src}|${fs.statSync(f).mtimeMs}`).digest('hex').slice(0, 10);
  guna.set(k, f);
  return k;
}
// Satu pek gambar kecil, disulitkan berasingan supaya app muat turun semula hanya bila ada cover baru.
async function pekGambar() {
  fs.mkdirSync(GAMBAR, { recursive: true });
  const fail = (k) => path.join(GAMBAR, `${k}.webp`);
  const perlu = [...guna].filter(([k]) => !fs.existsSync(fail(k))).map(([k, f]) => [f, fail(k)]);
  if (perlu.length) {
    try { execFileSync('/usr/bin/python3', [path.join(import.meta.dirname, 'gambar.py')], { input: JSON.stringify(perlu), encoding: 'utf8', timeout: 90000, stdio: ['pipe', 'pipe', 'inherit'] }); } catch (e) { console.error(`Gambar tak lengkap: ${e.message.split('\n')[0]}`); }
  }
  const isi = {};
  for (const k of [...guna.keys()].sort()) if (fs.existsSync(fail(k))) isi[k] = fs.readFileSync(fail(k)).toString('base64');
  if (!Object.keys(isi).length) return null;
  const h = createHash('sha1').update(JSON.stringify(isi)).digest('hex').slice(0, 16);
  const out = path.join(APP, 'gambar.enc'), cap = path.join(GAMBAR, 'pek');
  if (!fs.existsSync(out) || !fs.existsSync(cap) || fs.readFileSync(cap, 'utf8') !== h) {
    const { iv, ct } = await sulitBait(JSON.stringify({ _: h, ...isi }));
    fs.writeFileSync(out, Buffer.concat([iv, ct]));
    fs.writeFileSync(cap, h);
  }
  return h;
}

// Facebook: profil personal tiada API, jadi sumbernya jadual dalam JADUAL.md yang disemak dengan Creator Dashboard.
const BULAN = { jan: 1, feb: 2, mac: 3, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, ogo: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dis: 12, dec: 12 };
const HARI = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// Tarikh dalam rekod tiada tahun: ambil tahun yang paling dekat dengan hari ini.
function masaMY(hari, bulan, jam) {
  const b = BULAN[bulan.toLowerCase()], y = new Date().getFullYear();
  if (!b) return null;
  return [y - 1, y, y + 1].map((t) => new Date(`${t}-${String(b).padStart(2, '0')}-${String(hari).padStart(2, '0')}T${jam.padStart(5, '0')}:00+08:00`))
    .sort((x, z) => Math.abs(x - Date.now()) - Math.abs(z - Date.now()))[0];
}
function facebook(S, katSrc) {
  let md = '';
  try { md = fs.readFileSync(path.join(REPO, 'Tools/facebook-reels/JADUAL.md'), 'utf8'); } catch { return { posts: [], belum: [], semak: null }; }
  const cap = new Map(); // masa -> caption dan folder video, dari Edit Video/Facebook */CAPTION.md
  for (const e of ls(path.join(REPO, 'Edit Video'))) {
    if (!e.isDirectory() || !e.name.startsWith('Facebook')) continue;
    let t = ''; try { t = fs.readFileSync(path.join(REPO, 'Edit Video', e.name, 'CAPTION.md'), 'utf8'); } catch { continue; }
    for (const x of t.split(/^## /m).slice(1)) {
      const w = x.match(/^\S+ (\d{1,2}) (\w{3}), (\d{1,2}:\d{2})/m), at = w && masaMY(w[1], w[2], w[3]);
      if (at) cap.set(+at, { src: path.dirname(x.match(/^Sumber: `([^`]+)`/m)?.[1] || ''), teks: (x.match(/```\n([\s\S]*?)\n```/)?.[1] || '').trim() });
    }
  }
  const semakan = md.match(/^Disemak dengan Facebook: (\d{4}-\d\d-\d\d) (\d\d:\d\d)/m);
  const posts = [], belum = [];
  for (const r of md.matchAll(/^\|[^|]*\|\s*(\w{3})\s+(\d{1,2})\s+(\w{3})\s*\|\s*(\d{1,2}:\d{2})\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|/gm)) {
    const [, h, d, b, jam, jenis, video, status] = r, at = masaMY(d, b, jam);
    if (!at) continue;
    const st = /^gagal/i.test(status) ? 'failed' : /^keluar/i.test(status) ? 'published' : /^scheduled/i.test(status) ? 'scheduled' : /^belum/i.test(status) && +at > Date.now() ? 'belum' : null;
    if (!st || +at < Date.now() - (st === 'failed' ? 14 : 7) * 864e5) continue;
    if (HARI[new Date(+at + 8 * 36e5).getUTCDay()] !== h.toLowerCase()) console.error(`JADUAL.md: hari tak padan dengan tarikh pada "${video}"`);
    const c = cap.get(+at), kata = [...words(video)];
    const jumpa = c?.src ? null : S.map((x) => ({ x, n: words(`${x.rel} ${x.fail}`) })).filter(({ n }) => kata.length > 1 && kata.every((k) => n.has(k))).sort((p, q) => p.n.size - q.n.size)[0]?.x;
    const src = c?.src || jumpa?.rel || '', teks = c?.teks || jumpa?.caption || '';
    const kat = /beg kuning|affiliate/i.test(jenis) ? 'Affiliate' : katSrc(src) || kategori(teks, src);
    if (st === 'belum') { belum.push({ jenis: 'video', ch: 'facebook', kat, tajuk: cut(video, 90), teks: cut(teks, TEKS), siap: at.toISOString(), untuk: new Date(+at + 8 * 36e5).toISOString().slice(0, 10), jam: jam.padStart(5, '0'), img: gambar(src) }); continue; }
    posts.push({ id: `fb-${at.toISOString()}`, ch: 'facebook', at: at.toISOString(), st, kat: kat === 'Affiliate' && /organi/i.test(jenis) ? 'Organik' : kat, tajuk: cut(video, 90), teks: cut(teks, TEKS), url: null, err: st === 'failed' ? cut(status, 160) : null, img: gambar(src) });
  }
  return { posts, belum, semak: semakan ? new Date(`${semakan[1]}T${semakan[2]}:00+08:00`).toISOString() : null };
}

// Akaun TikTok lain (@bangsoleman, @bangsopelita) ikut Buffer, yang turut nampak post manual di profil.
// Akaun yang belum disambung dibaca dari baris gilirnya sahaja: masa dirancang, bukan bukti dah keluar.
const LAIN = { leman: 'bangsoleman', pelita: 'bangsopelita' };
async function buffer(query, variables) {
  const k = fs.readFileSync(path.join(REPO, 'Tools/threads-zernio/.env.buffer'), 'utf8').match(/^BUFFER_API_KEY=(.+)$/m)?.[1].trim();
  if (!k) throw new Error('kunci tiada');
  const r = await fetch('https://api.buffer.com', { method: 'POST', headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(40000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.errors) throw new Error(`Buffer ${r.status} ${d.errors?.[0]?.message || ''}`.trim());
  return d.data;
}
async function akaunLain() {
  const posts = [], belum = [], sumber = {}, teks = [];
  let saluran = null;
  try {
    const s = new Map();
    for (const o of (await buffer('query{account{organizations{id}}}')).account.organizations)
      for (const c of (await buffer('query($i:ChannelsInput!){channels(input:$i){id name service isDisconnected isLocked}}', { i: { organizationId: o.id } })).channels)
        if (c.service === 'tiktok') s.set(c.name.replace(/^@/, '').toLowerCase(), { ...c, org: o.id });
    saluran = s;
  } catch (e) { console.error(`Buffer tak dapat dibaca: ${e.message}`); }
  const minggu = Date.now() - 7 * 864e5, MY = (at) => new Date(`${at.replace(' ', 'T')}:00+08:00`).toISOString();
  const tajuk = (src) => cut(path.basename(src.replace(/\/Edited(\/v\d+)?$/, '')), 90);
  for (const [ch, nama] of Object.entries(LAIN)) {
    const q = readJson(path.join(REPO, `Tools/threads-zernio/tiktok_queue_${ch}.json`), {}).posts || [];
    teks.push(...q.map((e) => e.caption || ''));
    const kat = (e) => (ch === 'pelita' ? 'Pelita' : e?.kategori === 'Leman' ? 'Leman' : 'Lawak');
    const c = saluran?.get(nama);
    let dari = null;
    if (c && !c.isDisconnected && !c.isLocked) {
      try {
        dari = (await buffer('query($i:PostsInput!){posts(input:$i,first:50){edges{node{id text dueAt sentAt status externalLink error{message}}}}}', { i: { organizationId: c.org, sort: [{ field: 'dueAt', direction: 'desc' }], filter: { channelIds: [c.id] } } })).posts.edges.map((e) => e.node);
      } catch (e) { console.error(`Buffer @${nama}: ${e.message}`); }
    }
    sumber[ch] = dari ? 'buffer' : c || !saluran ? 'ralat' : 'belum';
    for (const p of dari || []) {
      const st = { sent: 'published', error: 'failed', scheduled: 'scheduled', sending: 'scheduled' }[p.status], at = p.sentAt || p.dueAt;
      if (!st || !at || (['published', 'failed'].includes(st) && Date.parse(at) < minggu)) continue;
      const e = q.find((x) => x.post_id === p.id) || q.find((x) => (x.caption || '').trim() === (p.text || '').trim()) || q.find((x) => same(words(x.caption), words(p.text)));
      posts.push({ id: p.id, ch, at, st, kat: kat(e), tajuk: e ? tajuk(e.src) : cut(firstLine(p.text), 90), src: e?.src || '', teks: cut(p.text || '', TEKS), url: p.externalLink?.split('?')[0].replace('https://tiktok.com', 'https://www.tiktok.com') || null, err: p.error?.message ? cut(p.error.message, 160) : null });
    }
    for (const [i, e] of q.entries()) {
      const at = MY(e.at), isi = { kat: kat(e), tajuk: tajuk(e.src), src: e.src, teks: cut(e.caption || '', TEKS) };
      if (e.status === 'pending') belum.push({ jenis: 'video', ch, ...isi, siap: at, untuk: e.at.slice(0, 10), jam: e.at.slice(11) });
      else if (!dari && !e.masa_tak_pasti && Date.parse(at) > minggu) {
        // Tanpa Buffer, hanya yang dah nampak di profil dikira keluar.
        const keluar = e.status === 'keluar_manual';
        posts.push({ id: `${ch}-${e.post_id || i}`, ch, at, st: keluar ? 'published' : 'scheduled', takSah: true, ...(e.status === 'manual' && Date.parse(at) > Date.now() ? { sendiri: true, siap: true } : {}), ...isi, url: null, err: null });
      }
    }
  }
  return { posts, belum, sumber, teks };
}

const TEKS = 1200; // panjang caption yang dibawa ke app
const firstLine = (s) => (s || '').split('\n').map((x) => x.trim()).find(Boolean) || '(tiada teks)';
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

// Item dari fail pelan automasi, ikut folder video: kategori sebenar dan tarikh yang dirancang.
// UJI: video yang dipost sendiri (uji.cara = app), dari repo utama sahaja.
const UJI = new Map();
function pelan() {
  const out = new Map();
  for (const root of [...roots].reverse()) { // REPO utama terakhir, jadi ia yang menang
    const dir = path.join(root, 'Tools/automasi/pelan');
    for (const f of ls(dir)) if (f.name.endsWith('.json')) {
      const tarikh = f.name.slice(0, 10);
      for (const i of readJson(path.join(dir, f.name), {}).item || []) {
        if (i.src) out.set(i.src, { ...i, tarikh });
        if (root === REPO && i.uji?.cara === 'app') UJI.set(i.id, { ...i, at: new Date(`${tarikh}T${i.uji.slot}:00+08:00`).toISOString() });
      }
    }
  }
  return out;
}

// Semua folder Edited/<versi> yang ada caption. Yang mp4-nya dah dibuang masih berguna untuk tajuk dan cover.
function stok() {
  const out = new Map();
  for (const root of roots) {
    const base = path.join(root, 'Edit Video');
    (function walk(d, depth) {
      if (depth > 7) return;
      for (const e of ls(d)) {
        if (!e.isDirectory() || ['work', 'RAW', 'Audio', 'node_modules'].includes(e.name)) continue;
        const p = path.join(d, e.name);
        if (path.basename(d) !== 'Edited') { walk(p, depth + 1); continue; }
        const files = ls(p).map((x) => x.name);
        const mp4 = files.filter((f) => f.endsWith('.mp4')).sort();
        const cap = files.find((f) => f.endsWith('caption telegram.txt')) || files.find((f) => f.endsWith('caption.txt'));
        if (!cap) continue;
        const mtime = fs.statSync(path.join(p, mp4[0] || cap)).mtimeMs;
        const rel = path.relative(root, p);
        const prev = out.get(rel), ada = mp4.length > 0;
        // Worktree ada caption tanpa mp4 (video tak masuk Git): folder yang ada video mesti menang.
        if (prev && (prev.ada !== ada ? prev.ada : prev.mtime >= mtime)) continue;
        out.set(rel, { rel, mtime, ada, fail: mp4.find((f) => f.endsWith('final.mp4')) || mp4[0] || '', caption: fs.readFileSync(path.join(p, cap), 'utf8').trim() });
      }
    })(base, 0);
  }
  return [...out.values()];
}

function tugas() {
  const dir = path.join(os.homedir(), 'Library/Application Support/Claude/claude-code-sessions');
  const map = new Map();
  for (const a of ls(dir)) for (const b of ls(path.join(dir, a.name))) {
    for (const t of readJson(path.join(dir, a.name, b.name, 'scheduled-tasks.json'), {}).scheduledTasks || []) {
      const prev = map.get(t.id);
      if (!prev || (t.lastRunAt || '') > (prev.last || '')) {
        map.set(t.id, { nama: t.displayName || t.id, cron: t.cronExpression || null, at: t.fireAt || null, aktif: !!t.enabled, last: t.lastRunAt || null });
      }
    }
  }
  const sekali = readJson(path.join(APP, 'tugas-sekali.json'), []).filter((t) => Date.parse(t.at) > Date.now() - 864e5);
  return [...[...map.values()].filter((t) => t.cron || Date.parse(t.at) > Date.now() - 864e5), ...sekali.map((t) => ({ nama: t.nama, at: t.at, aktif: true }))];
}

// Link produk (beg kuning): halaman awam video sendiri bertanda isECVideo bila produk dah dipasang; API Zernio tak beritahu.
// Baca satu-satu dan berhenti bila TikTok tak beri data. Yang dah ada link disimpan dalam link.json, tak dibaca lagi.
const LINK = path.join(APP, 'link.json');
const vidId = (u) => u?.match(/video\/(\d+)/)?.[1];
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
async function adaLink(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'jadual-app/1.0' }, signal: AbortSignal.timeout(20000) });
  const m = (await r.text()).match(/__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)<\/script>/s);
  const v = m && JSON.parse(m[1]).__DEFAULT_SCOPE__?.['webapp.video-detail'];
  if (v?.statusCode === 10204) return 'padam';
  const it = v?.itemInfo?.itemStruct;
  if (it?.id !== vidId(url)) return null; // tak dapat dibaca: jangan anggap belum link
  return it.isECVideo === 1 ? 'ada' : 'belum';
}
async function semakLink(list) {
  const simpan = readJson(LINK, {});
  const kini = new Map(); // id video -> 'belum', hasil larian ni sahaja
  const perlu = list.filter((p) => !simpan[vidId(p.url)]).slice(0, 30);
  let jumpaAda = false, henti = false;
  for (const p of perlu) {
    let s = null;
    try { s = await adaLink(p.url); } catch { /* rangkaian: dikira tak dapat disemak */ }
    if (!s) { henti = true; break; }
    if (s === 'belum') kini.set(vidId(p.url), s); else { simpan[vidId(p.url)] = s; jumpaAda ||= s === 'ada'; }
    await tidur(700);
  }
  // Kawalan: kalau video yang pasti ada link pun nampak "belum", format TikTok dah berubah dan hasil ni tak boleh dipercayai.
  if (kini.size && !jumpaAda) {
    const k = list.find((p) => simpan[vidId(p.url)] === 'ada');
    if (k && (await adaLink(k.url).catch(() => null)) !== 'ada') { kini.clear(); henti = true; }
  }
  fs.writeFileSync(LINK, JSON.stringify(simpan));
  const belum = list.filter((p) => !simpan[vidId(p.url)]).map((p) => ({ ...p, pasti: kini.has(vidId(p.url)) }));
  return { semak: new Date().toISOString(), hari: HARI_LINK, jumlah: list.length, belum, henti };
}
const HARI_LINK = 30;

async function kumpul() {
  const [sch, pub, fail, partial, draft, hist] = await Promise.all([
    all('/posts?status=scheduled&limit=100'), all('/posts?status=published&limit=100'), all('/posts?status=failed&limit=100'),
    all('/posts?status=partial&limit=100'), all('/posts?status=draft&limit=100'),
    all(`/analytics?platform=tiktok&accountId=${TIKTOK}&limit=100`),
  ]);
  const queues = roots.map((r) => readJson(path.join(r, 'Tools/threads-zernio/tiktok_queue.json'), null)).filter(Boolean);
  const src = new Map(queues.flatMap((q) => q.posts || []).filter((e) => e.post_id).map((e) => [e.post_id, e]));
  const S = stok().map((s) => ({ ...s, w: words(s.caption) }));

  const cari = (teks) => { const w = words(teks); return S.find((s) => same(w, s.w))?.rel || ''; };
  const tajukLoc = (loc, teks) => cut(loc ? path.basename(/^v\d+$/.test(path.basename(loc)) ? path.dirname(path.dirname(loc)) : loc) : firstLine(teks), 90);

  const conv = (p) => (p.platforms || []).filter((pl) => pl.platform !== 'tiktok' || (pl.accountId?._id || pl.accountId) === TIKTOK).map((pl) => { // akaun lain datang dari Buffer
    const q = src.get(p._id);
    const tk = pl.platform === 'tiktok';
    const loc = q?.src || (tk ? cari(p.content) : '');
    return {
      id: p._id, ch: pl.platform, at: pl.publishedAt || pl.scheduledFor || p.scheduledFor, st: pl.status === 'pending' ? p.status : (pl.status || p.status),
      kat: tk ? (q?.kategori || kategori(p.content, loc)) : 'Threads',
      tajuk: tajukLoc(loc, p.content), src: loc,
      teks: cut(p.content || '', TEKS), url: pl.platformPostUrl || null, err: pl.errorMessage ? cut(pl.errorMessage, 160) : null,
    };
  });
  const minggu = Date.now() - 7 * 864e5;
  const posts = [...sch, ...fail, ...partial, ...draft, ...pub].flatMap(conv).filter((p) => !['published', 'failed'].includes(p.st) || Date.parse(p.at) > minggu);
  // Post manual (bukan melalui Zernio) dalam 7 hari terakhir.
  const urls = new Set(posts.map((p) => p.url).filter(Boolean));
  for (const h of hist) {
    const url = h.platformPostUrl;
    if (!url || urls.has(url) || Date.parse(h.publishedAt) < minggu) continue;
    const vid = url.match(/video\/(\d+)/)?.[1];
    if (vid && [...urls].some((u) => u.includes(vid))) continue;
    const loc = cari(h.content);
    posts.push({ id: h._id, ch: 'tiktok', at: h.publishedAt, st: 'published', kat: kategori(h.content, loc), tajuk: tajukLoc(loc, h.content), src: loc, teks: cut(h.content || '', TEKS), url, err: null });
  }
  // Post Zernio yang tiada di profil, sedangkan post selepasnya ada: mungkin dah dipadam di TikTok.
  const profil = new Set(hist.map((h) => vidId(h.platformPostUrl)));
  const terkini = Math.max(...hist.map((h) => Date.parse(h.publishedAt)));
  for (const p of posts) if (p.ch === 'tiktok' && p.st === 'published' && vidId(p.url) && !profil.has(vidId(p.url)) && Date.parse(p.at) < terkini) p.hilang = true;
  const lain = await akaunLain();
  posts.push(...lain.posts);
  const known = [...[...sch, ...pub, ...draft, ...fail, ...partial, ...hist].map((p) => p.content), ...lain.teks].map(words);
  const PL = pelan();
  // Video ujian yang dipost sendiri melalui app TikTok: tiada di Zernio, jadi ambil dari fail pelan.
  const muzik = readJson(path.join(REPO, 'Tools/threads-zernio/tiktok_queue.json'), {}).muzik_affiliate || [];
  const uji = [...UJI.values()].filter((i) => Date.parse(i.at) > Date.now() - 2 * 864e5 && !(i.caption && hist.some((h) => same(words(h.content), words(i.caption)))));
  for (const i of uji) {
    const m = muzik.length ? muzik[i.uji.pasang % muzik.length] : null;
    posts.push({ id: `app-${i.id}`, ch: 'tiktok', at: i.at, st: 'scheduled', sendiri: true, siap: ['siap', 'app'].includes(i.status), kat: i.kategori || 'Affiliate', tajuk: cut(i.tajuk, 90), src: i.src || '', teks: i.caption || '', url: null, err: null, lagu: m ? { nama: m.nama.replace(/\(\d+\)$/, ''), vol: i.format === 'teks' ? 45 : m.vol } : null });
  }
  const guna14 = Date.now() - 14 * 864e5, ujiSrc = new Set(uji.map((i) => i.src));
  // Versi lama (v1) video yang v2-nya dah masuk giliran bukan stok.
  const versi = (r) => (/\/Edited\/v\d+$/.test(r) ? path.dirname(r) : r), giliran = new Set([...src.values()].map((e) => versi(e.src)));
  // Satu video satu stok: versi lama (v1) digugurkan bila versi lebih baru dah siap.
  const noVersi = (r) => +(/\/Edited\/v(\d+)$/.exec(r)?.[1] || 0), baru = new Map();
  for (const s of S) if (s.ada) baru.set(versi(s.rel), Math.max(baru.get(versi(s.rel)) || 0, noVersi(s.rel)));
  const belum = S.filter((s) => s.ada && noVersi(s.rel) === baru.get(versi(s.rel)) && !giliran.has(versi(s.rel)) && s.mtime >= guna14 && !ujiSrc.has(s.rel) && !/madi|otak rakyat|kliki/i.test(s.rel) && !known.some((k) => same(s.w, k)))
    .map((s) => ({ jenis: 'video', kat: PL.get(s.rel)?.kategori || kategori(s.caption, s.rel), tajuk: cut(s.fail.replace(/( final)?\.mp4$/, ''), 90), teks: cut(s.caption, TEKS), siap: new Date(s.mtime).toISOString(), untuk: PL.get(s.rel)?.tarikh || null, img: gambar(s.rel) }))
    .sort((a, b) => b.siap.localeCompare(a.siap));
  const tq = readJson(path.join(REPO, 'Tools/threads-zernio/queue.json'), {}).posts || [];
  const threads = tq.filter((e) => ['draft', 'pending'].includes(e.status))
    .map((e) => ({ jenis: 'threads', kat: 'Threads', tajuk: cut(firstLine(e.text), 90), teks: cut(e.text || '', TEKS), at: `${e.at.replace(' ', 'T')}:00+08:00` }));
  // Affiliate 30 hari terakhir: melalui Zernio dan manual, terbaru dulu.
  const lama = Date.now() - HARI_LINK * 864e5;
  const aff = new Map();
  for (const p of pub.flatMap(conv)) if (p.ch === 'tiktok' && p.st === 'published' && vidId(p.url)) aff.set(vidId(p.url), { ...p, queue: src.has(p.id) });
  for (const h of hist) {
    const v = vidId(h.platformPostUrl);
    if (v && !aff.has(v)) aff.set(v, { id: h._id, at: h.publishedAt, kat: kategori(h.content), tajuk: tajukLoc(cari(h.content), h.content), src: cari(h.content), teks: cut(h.content || '', TEKS), url: h.platformPostUrl });
  }
  // `kategori` jatuh ke Affiliate bila tak pasti, jadi tanpa rekod queue caption mesti sebut beg kuning.
  const affiliate = [...aff.values()].filter((p) => p.kat === 'Affiliate' && (p.queue || /beg kuning/i.test(p.teks)) && Date.parse(p.at) > lama && (profil.has(vidId(p.url)) || Date.parse(p.at) >= terkini))
    .sort((a, b) => b.at.localeCompare(a.at)).map(({ id, at, kat, tajuk, teks, url, src: s }) => ({ id, at, kat, tajuk, teks, url, src: s }));
  const link = await semakLink(affiliate);
  const katQueue = new Map(queues.flatMap((q) => q.posts || []).map((e) => [e.src, e.kategori]));
  const fb = facebook(S, (s) => katQueue.get(s) || PL.get(s)?.kategori);
  // `src` (laluan fail) kekal di Mac; app hanya dapat kunci gambar.
  const kemasImg = ({ src: s, queue, ...p }) => ({ ...p, img: gambar(s) });
  link.belum = link.belum.map(kemasImg);
  const semua = [...posts.map(kemasImg), ...fb.posts];
  const belumLain = lain.belum.map(({ src: s, ...p }) => ({ ...p, img: gambar(s) }));
  return { v: 2, sumber: lain.sumber, dikemas: new Date().toISOString(), posts: semua, fb: { semak: fb.semak }, belum: [...belumLain, ...belum, ...fb.belum, ...threads], link, tugas: tugas(), gambar: await pekGambar() };
}

function kunci() {
  const f = path.join(APP, '.kunci');
  if (!fs.existsSync(f)) fs.writeFileSync(f, randomBytes(32).toString('base64url'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}
async function sulitBait(teks) {
  const k = await wc.subtle.importKey('raw', Buffer.from(kunci(), 'base64url'), 'AES-GCM', false, ['encrypt']);
  const iv = randomBytes(12);
  return { iv, ct: Buffer.from(await wc.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(teks))) };
}
async function sulit(obj) {
  const { iv, ct } = await sulitBait(JSON.stringify(obj));
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), ct: ct.toString('base64') });
}
function push(files) {
  const git = (a, o = {}) => execFileSync('git', ['-C', APP, ...a], { encoding: 'utf8', timeout: 60000, ...o }).trim();
  const tree = git(['mktree'], { input: files.map((f) => `100644 blob ${git(['hash-object', '-w', f])}\t${path.basename(f)}\n`).join('') });
  const c = git(['commit-tree', tree, '-m', 'data']);
  git(['push', '-q', '-f', 'origin', `${c}:refs/heads/data`]); // satu commit sahaja: data lama tak disimpan
}

const d = await kumpul();
const kira = (a, f) => a.reduce((o, x) => ((o[f(x)] = (o[f(x)] || 0) + 1), o), {});
console.log(JSON.stringify({ posts: kira(d.posts, (p) => `${p.ch}/${p.st}`), kategori: kira(d.posts.filter((p) => p.st === 'scheduled'), (p) => p.kat), belum: kira(d.belum, (p) => `${p.ch || p.jenis}/${p.kat}`), tugas: d.tugas.length, gambar: guna.size, fbDisemak: d.fb.semak, link: { affiliate: d.link.jumlah, belum: d.link.belum.filter((p) => p.pasti).length, takDapatSemak: d.link.belum.filter((p) => !p.pasti).length } }));
if (args.has('--semak')) for (const b of d.belum.filter((x) => x.jenis === 'video')) console.log(b.siap.slice(0, 16), b.kat, '|', b.tajuk);
if (args.has('--semak')) for (const b of d.link.belum) console.log(b.pasti ? 'BELUM LINK' : 'tak dapat disemak', b.at.slice(0, 16), '|', b.tajuk);
const out = path.join(APP, 'data.enc.json');
fs.writeFileSync(out, await sulit(d));
if (args.has('--push')) { push([out, ...(d.gambar ? [path.join(APP, 'gambar.enc')] : [])]); console.log('Data dihantar.'); }
