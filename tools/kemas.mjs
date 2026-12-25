#!/usr/bin/env node
// Kumpul jadual posting, sulitkan, tolak ke cabang `data`. Guna: node tools/kemas.mjs [--push] [--semak]
// Baca sahaja pada Zernio. Kunci API kekal di Mac; yang naik ke GitHub hanyalah teks tersulit.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { webcrypto as wc, randomBytes } from 'node:crypto';

const APP = path.resolve(import.meta.dirname, '..');
const REPO = path.resolve(APP, '../..');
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
  if (/beg kuning/.test(t)) return 'Affiliate';
  if (/#politikmalaysia|bn dah keluar/.test(t) || /BN Keluar/.test(src)) return 'Isu Semasa';
  if (/\/Tutorial\//.test(src) || /#tipsiphone|#iphone|#ios/.test(t)) return 'Tutorial';
  if (/\/Bedah Bisnes\//.test(src)) return 'Bedah Bisnes';
  if (/\/(Isu Semasa|Automotif)\//.test(src) || /#protons70|#owners70/.test(t)) return 'Automotif';
  return 'Affiliate';
}
const firstLine = (s) => (s || '').split('\n').map((x) => x.trim()).find(Boolean) || '(tiada teks)';
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

// Item dari fail pelan automasi, ikut folder video: kategori sebenar, dan slot video ujian yang Hafiz post sendiri.
function pelan() {
  const out = new Map();
  for (const root of [...roots].reverse()) { // REPO utama terakhir, jadi ia yang menang
    const dir = path.join(root, 'Tools/automasi/pelan');
    for (const f of ls(dir)) if (f.name.endsWith('.json')) {
      for (const i of readJson(path.join(dir, f.name), {}).item || []) if (i.src) out.set(i.src, { ...i, tarikh: f.name.slice(0, 10) });
    }
  }
  return out;
}

// Video siap dalam folder Edited/<versi>, 14 hari terakhir.
function stok() {
  const out = new Map();
  const since = Date.now() - 14 * 864e5;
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
        if (!mp4.length || !cap) continue;
        const mtime = fs.statSync(path.join(p, mp4[0])).mtimeMs;
        if (mtime < since) continue;
        const rel = path.relative(root, p);
        const prev = out.get(rel);
        if (prev && prev.mtime >= mtime) continue;
        out.set(rel, { rel, mtime, fail: mp4.find((f) => f.endsWith('final.mp4')) || mp4[0], caption: fs.readFileSync(path.join(p, cap), 'utf8').trim() });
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

  const conv = (p) => (p.platforms || []).map((pl) => {
    const q = src.get(p._id);
    const tk = pl.platform === 'tiktok';
    const w = words(p.content);
    const hit = tk && !q ? S.find((s) => same(w, s.w)) : null;
    const loc = q?.src || hit?.rel || '';
    return {
      id: p._id, ch: pl.platform, at: pl.publishedAt || pl.scheduledFor || p.scheduledFor, st: pl.status === 'pending' ? p.status : (pl.status || p.status),
      kat: tk ? (q?.kategori || kategori(p.content, loc)) : 'Threads',
      tajuk: cut(loc ? path.basename(/^v\d+$/.test(path.basename(loc)) ? path.dirname(path.dirname(loc)) : loc) : firstLine(p.content), 90),
      teks: cut(p.content || '', 420), url: pl.platformPostUrl || null, err: pl.errorMessage ? cut(pl.errorMessage, 160) : null,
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
    posts.push({ id: h._id, ch: 'tiktok', at: h.publishedAt, st: 'published', kat: kategori(h.content), tajuk: cut(firstLine(h.content), 90), teks: cut(h.content || '', 420), url, err: null });
  }
  // Post Zernio yang tiada di profil, sedangkan post selepasnya ada: mungkin dah dipadam di TikTok.
  const profil = new Set(hist.map((h) => vidId(h.platformPostUrl)));
  const terkini = Math.max(...hist.map((h) => Date.parse(h.publishedAt)));
  for (const p of posts) if (p.ch === 'tiktok' && p.st === 'published' && vidId(p.url) && !profil.has(vidId(p.url)) && Date.parse(p.at) < terkini) p.hilang = true;
  const known = [...sch, ...pub, ...draft, ...fail, ...partial, ...hist].map((p) => words(p.content));
  const PL = pelan();
  const sendiri = (i) => (i?.uji?.cara === 'app' ? `Post sendiri ${+i.tarikh.slice(8)}/${+i.tarikh.slice(5, 7)} ${i.uji.slot}: ` : '');
  const belum = S.filter((s) => !/madi|otak rakyat|kliki/i.test(s.rel) && !known.some((k) => same(s.w, k)))
    .map((s) => ({ jenis: 'video', kat: PL.get(s.rel)?.kategori || kategori(s.caption, s.rel), tajuk: cut(sendiri(PL.get(s.rel)) + s.fail.replace(/( final)?\.mp4$/, ''), 90), teks: cut(s.caption, 420), siap: new Date(s.mtime).toISOString() }))
    .sort((a, b) => b.siap.localeCompare(a.siap));
  const tq = readJson(path.join(REPO, 'Tools/threads-zernio/queue.json'), {}).posts || [];
  const threads = tq.filter((e) => ['draft', 'pending'].includes(e.status))
    .map((e) => ({ jenis: 'threads', kat: 'Threads', tajuk: cut(firstLine(e.text), 90), teks: cut(e.text || '', 420), at: `${e.at.replace(' ', 'T')}:00+08:00` }));
  // Affiliate 30 hari terakhir: melalui Zernio dan manual, terbaru dulu.
  const lama = Date.now() - HARI_LINK * 864e5;
  const aff = new Map();
  for (const p of pub.flatMap(conv)) if (p.ch === 'tiktok' && p.st === 'published' && vidId(p.url)) aff.set(vidId(p.url), { ...p, src: src.has(p.id) });
  for (const h of hist) {
    const v = vidId(h.platformPostUrl);
    if (v && !aff.has(v)) aff.set(v, { id: h._id, at: h.publishedAt, kat: kategori(h.content), tajuk: cut(firstLine(h.content), 90), teks: cut(h.content || '', 420), url: h.platformPostUrl });
  }
  // `kategori` jatuh ke Affiliate bila tak pasti, jadi tanpa rekod queue caption mesti sebut beg kuning.
  const affiliate = [...aff.values()].filter((p) => p.kat === 'Affiliate' && (p.src || /beg kuning/i.test(p.teks)) && Date.parse(p.at) > lama && (profil.has(vidId(p.url)) || Date.parse(p.at) >= terkini))
    .sort((a, b) => b.at.localeCompare(a.at)).map(({ id, at, kat, tajuk, teks, url }) => ({ id, at, kat, tajuk, teks, url }));
  const link = await semakLink(affiliate);
  return { v: 1, dikemas: new Date().toISOString(), posts, belum: [...belum, ...threads], link, tugas: tugas() };
}

function kunci() {
  const f = path.join(APP, '.kunci');
  if (!fs.existsSync(f)) fs.writeFileSync(f, randomBytes(32).toString('base64url'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}
async function sulit(obj) {
  const k = await wc.subtle.importKey('raw', Buffer.from(kunci(), 'base64url'), 'AES-GCM', false, ['encrypt']);
  const iv = randomBytes(12);
  const ct = await wc.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), ct: Buffer.from(ct).toString('base64') });
}
function push(file) {
  const git = (a, o = {}) => execFileSync('git', ['-C', APP, ...a], { encoding: 'utf8', timeout: 60000, ...o }).trim();
  const blob = git(['hash-object', '-w', file]);
  const tree = git(['mktree'], { input: `100644 blob ${blob}\tdata.enc.json\n` });
  const c = git(['commit-tree', tree, '-m', 'data']);
  git(['push', '-q', '-f', 'origin', `${c}:refs/heads/data`]); // satu commit sahaja: data lama tak disimpan
}

const d = await kumpul();
const kira = (a, f) => a.reduce((o, x) => ((o[f(x)] = (o[f(x)] || 0) + 1), o), {});
console.log(JSON.stringify({ posts: kira(d.posts, (p) => `${p.ch}/${p.st}`), kategori: kira(d.posts.filter((p) => p.st === 'scheduled'), (p) => p.kat), belum: kira(d.belum, (p) => `${p.jenis}/${p.kat}`), tugas: d.tugas.length, link: { affiliate: d.link.jumlah, belum: d.link.belum.filter((p) => p.pasti).length, takDapatSemak: d.link.belum.filter((p) => !p.pasti).length } }));
if (args.has('--semak')) for (const b of d.belum.filter((x) => x.jenis === 'video')) console.log(b.siap.slice(0, 16), b.kat, '|', b.tajuk);
if (args.has('--semak')) for (const b of d.link.belum) console.log(b.pasti ? 'BELUM LINK' : 'tak dapat disemak', b.at.slice(0, 16), '|', b.tajuk);
const out = path.join(APP, 'data.enc.json');
fs.writeFileSync(out, await sulit(d));
if (args.has('--push')) { push(out); console.log('Data dihantar.'); }
