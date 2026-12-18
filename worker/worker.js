/* =========================================================
   worker.js — باك إند «يُؤنِس» (Cloudflare Worker + KV)
   ---------------------------------------------------------
   الدخول بجوجل فقط، ولحسابين بس. التحقق من الإيميل بيحصل
   هنا على السيرفر (tokeninfo + whitelist)، مش في الواجهة.
   شكل الخانة زي ما واجهة tol-app بتستخدمه بالظبط:
   { id, date, authorId, mood, achievement, relation, note,
     icon, photo, music:{kind,url,title}|null, createdAt }
   photo و music.url للملفات المرفوعة بيبقوا "media:<key>".
   ========================================================= */

const ALLOWED = [
  { id: 'mahmoud', name: 'محمود', email: 'mahmoudahezza@gmail.com' },
  { id: 'zeinab', name: 'زينه', email: 'zeinab90hdt@gmail.com' }
];

const RELATIONS = ['tamam', 'meshtaq', 'mutaaker', 'baeed', 'etsalemna'];
const ICONS = ['heart', 'star', 'moon', 'sun', 'coffee', 'music', 'gift', 'spark'];
const PHOTO_MAX = 5 * 1024 * 1024;
const MUSIC_MAX = 8 * 1024 * 1024;
const ENTRIES_KEY = 'entries:all';

function corsHeaders(env, request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = origin === env.ALLOWED_ORIGIN ? origin : env.ALLOWED_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function json(env, request, status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, corsHeaders(env, request))
  });
}

/* التحقق من توكن جوجل + الـ whitelist. بيرجع المستخدم أو Response خطأ */
async function authenticate(env, request) {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return { error: json(env, request, 401, { error: 'unauthorized' }) };

  let info;
  try {
    const res = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token));
    if (!res.ok) return { error: json(env, request, 401, { error: 'unauthorized' }) };
    info = await res.json();
  } catch (e) {
    return { error: json(env, request, 401, { error: 'unauthorized' }) };
  }

  if (info.aud !== env.GOOGLE_CLIENT_ID) return { error: json(env, request, 401, { error: 'unauthorized' }) };
  if (info.email_verified !== 'true' && info.email_verified !== true) {
    return { error: json(env, request, 401, { error: 'unauthorized' }) };
  }
  const email = String(info.email || '').toLowerCase();
  const user = ALLOWED.find(u => u.email === email);
  if (!user) return { error: json(env, request, 403, { error: 'not_allowed' }) };
  return { user };
}

async function readEntries(env) {
  const raw = await env.YOUNES_KV.get(ENTRIES_KEY);
  if (!raw) return [];
  try { const list = JSON.parse(raw); return Array.isArray(list) ? list : []; }
  catch (e) { return []; }
}

async function writeEntries(env, list) {
  await env.YOUNES_KV.put(ENTRIES_KEY, JSON.stringify(list));
}

const isIntIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isMediaRef = v => typeof v === 'string' && /^media:[A-Za-z0-9-]+$/.test(v);

/* تحقق صارم من الخانة، وبيرجع نسخة نضيفة أو null */
function cleanEntry(body, user) {
  if (!body || typeof body !== 'object') return null;
  if (typeof body.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) return null;
  const d = new Date(body.date + 'T00:00:00Z');
  if (isNaN(d) || d.toISOString().slice(0, 10) !== body.date) return null;
  if (!isIntIn(body.mood, 1, 5)) return null;
  if (!(body.achievement == null || isIntIn(body.achievement, 1, 5))) return null;
  if (!RELATIONS.includes(body.relation)) return null;
  if (typeof body.note !== 'string' || body.note.length > 600) return null;
  if (!ICONS.includes(body.icon)) return null;
  if (!(body.photo == null || isMediaRef(body.photo))) return null;

  let music = null;
  if (body.music != null) {
    const m = body.music;
    if (typeof m !== 'object') return null;
    if (m.kind !== 'link' && m.kind !== 'file') return null;
    if (typeof m.url !== 'string' || !m.url || m.url.length > 2048) return null;
    if (m.kind === 'file' && !isMediaRef(m.url)) return null;
    if (m.kind === 'link' && !/^https?:\/\//i.test(m.url)) return null;
    if (m.title != null && (typeof m.title !== 'string' || m.title.length > 200)) return null;
    music = { kind: m.kind, url: m.url, title: m.title || '' };
  }

  return {
    id: body.date + '-' + user.id,
    date: body.date,
    authorId: user.id,
    mood: body.mood,
    achievement: body.achievement == null ? null : body.achievement,
    relation: body.relation,
    note: body.note,
    icon: body.icon,
    photo: body.photo || null,
    music
  };
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }

    const auth = await authenticate(env, request);
    if (auth.error) return auth.error;
    const user = auth.user;

    if (path === '/me' && request.method === 'GET') {
      return json(env, request, 200, { id: user.id, name: user.name, email: user.email });
    }

    if (path === '/entries' && request.method === 'GET') {
      const list = await readEntries(env);
      list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      return json(env, request, 200, list);
    }

    if (path === '/entries' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json(env, request, 400, { error: 'bad_json' }); }
      if (body && body.authorId && body.authorId !== user.id) {
        return json(env, request, 403, { error: 'not_your_entry' });
      }
      const entry = cleanEntry(body, user);
      if (!entry) return json(env, request, 400, { error: 'invalid_entry' });

      const list = await readEntries(env);
      const idx = list.findIndex(e => e.date === entry.date && e.authorId === user.id);
      if (idx >= 0) {
        entry.createdAt = list[idx].createdAt;
        list[idx] = entry;
      } else {
        entry.createdAt = new Date().toISOString();
        list.push(entry);
      }
      await writeEntries(env, list);
      return json(env, request, 200, entry);
    }

    const delMatch = /^\/entries\/(.+)$/.exec(path);
    if (delMatch && request.method === 'DELETE') {
      const id = decodeURIComponent(delMatch[1]);
      const list = await readEntries(env);
      const target = list.find(e => e.id === id);
      if (!target) return json(env, request, 404, { error: 'not_found' });
      if (target.authorId !== user.id) return json(env, request, 403, { error: 'not_your_entry' });
      await writeEntries(env, list.filter(e => e.id !== id));
      return json(env, request, 200, { ok: true });
    }

    if (path === '/upload' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json(env, request, 400, { error: 'bad_json' }); }
      const kind = body && body.kind;
      const contentType = String((body && body.content_type) || '');
      if (kind !== 'photo' && kind !== 'music') return json(env, request, 400, { error: 'bad_kind' });
      if (kind === 'photo' && !contentType.startsWith('image/')) return json(env, request, 400, { error: 'bad_type' });
      if (kind === 'music' && !contentType.startsWith('audio/')) return json(env, request, 400, { error: 'bad_type' });
      if (typeof body.data_base64 !== 'string' || !body.data_base64) {
        return json(env, request, 400, { error: 'bad_file' });
      }
      let bytes;
      try { bytes = base64ToBytes(body.data_base64); }
      catch (e) { return json(env, request, 400, { error: 'bad_file' }); }
      const max = kind === 'photo' ? PHOTO_MAX : MUSIC_MAX;
      if (bytes.byteLength > max) return json(env, request, 413, { error: 'too_large' });

      const key = crypto.randomUUID();
      await env.YOUNES_KV.put('media:' + key, bytes, { metadata: { contentType, kind, owner: user.id } });
      return json(env, request, 200, { key });
    }

    const mediaMatch = /^\/media\/([A-Za-z0-9-]+)$/.exec(path);
    if (mediaMatch && request.method === 'GET') {
      const got = await env.YOUNES_KV.getWithMetadata('media:' + mediaMatch[1], 'arrayBuffer');
      if (!got || !got.value) return json(env, request, 404, { error: 'not_found' });
      const ct = (got.metadata && got.metadata.contentType) || 'application/octet-stream';
      return new Response(got.value, {
        status: 200,
        headers: Object.assign({ 'Content-Type': ct, 'Cache-Control': 'private, max-age=86400' }, corsHeaders(env, request))
      });
    }

    return json(env, request, 404, { error: 'not_found' });
  }
};
