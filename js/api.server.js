/* =========================================================
   api.server.js — طبقة الربط بالسيرفر (Cloudflare Worker)
   ---------------------------------------------------------
   نفس واجهة TolApi اللي التطبيق بيستخدمها
   (listEntries / saveEntry / deleteEntry / getSession /
   setSession / clearSession)، بس البيانات على السيرفر.
   اللي بيتحفظ في localStorage هو توكن جوجل بس، مش البيانات.
   الصور والملفات الصوتية بتترفع للسيرفر، وبتتجاب بتوكن
   وتتعرض blob — الحقول زي ما ui.js بيقراها بالظبط:
   photo و music.url ممكن يكونوا "media:<key>"، ومراقب
   صغير تحت بيبدّلهم بـ blob URL أول ما يظهروا في الصفحة.
   ========================================================= */
window.TolApi = (function () {
  const cfg = window.TOL_CONFIG;
  const BASE = cfg.apiBase;
  const TOKEN_KEY = cfg.storage.token;

  let lastAuthError = null; /* 'not_allowed' لو السيرفر رفض الحساب */

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } };
  const setToken = t => { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) {} };
  const dropToken = () => { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} };

  /* مهلة لأي طلب: من غيرها طلب معلّق يسيب الصفحة فاضية للأبد */
  async function fetchWithTimeout(url, options, ms) {
    if (!window.AbortController) return fetch(url, options);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms || 12000);
    try {
      return await fetch(url, Object.assign({}, options || {}, { signal: ctl.signal }));
    } finally {
      clearTimeout(timer);
    }
  }

  async function req(path, options) {
    const token = getToken();
    const res = await fetchWithTimeout(BASE + path, Object.assign({}, options || {}, {
      headers: Object.assign(
        { 'Content-Type': 'application/json' },
        token ? { 'Authorization': 'Bearer ' + token } : {},
        (options && options.headers) || {})
    }));
    if (res.status === 403) { lastAuthError = 'not_allowed'; throw new Error('not_allowed'); }
    if (res.status === 401) { lastAuthError = 'unauthorized'; throw new Error('unauthorized'); }
    if (!res.ok) throw new Error('api_' + res.status);
    return res.status === 204 ? null : res.json();
  }

  function userFromEmail(email) {
    return cfg.allowedUsers.find(u => u.email.toLowerCase() === String(email || '').toLowerCase()) || null;
  }

  /* ---------- رفع الميديا ---------- */
  /* dataURL → رفع للسيرفر → "media:<key>" */
  async function uploadDataUrl(kind, dataUrl) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(dataUrl || '');
    if (!m) throw new Error('bad_file');
    const contentType = m[1] || (kind === 'photo' ? 'image/jpeg' : 'audio/mpeg');
    const base64 = m[2] ? m[3] : btoa(unescape(encodeURIComponent(decodeURIComponent(m[3]))));
    const out = await req('/upload', {
      method: 'POST',
      body: JSON.stringify({ kind: kind, content_type: contentType, data_base64: base64 })
    });
    return 'media:' + out.key;
  }

  const isMediaRef = v => typeof v === 'string' && v.indexOf('media:') === 0;
  const isDataUrl = v => typeof v === 'string' && v.indexOf('data:') === 0;

  /* تجهيز الخانة قبل الإرسال: أي صورة/ملف جديد (dataURL) يترفع الأول */
  async function prepareEntry(entry) {
    const out = Object.assign({}, entry);
    if (isDataUrl(out.photo)) out.photo = await uploadDataUrl('photo', out.photo);
    else if (!isMediaRef(out.photo)) out.photo = null;
    if (out.music && out.music.kind === 'file' && isDataUrl(out.music.url)) {
      out.music = Object.assign({}, out.music, { url: await uploadDataUrl('music', out.music.url) });
    }
    return out;
  }

  /* ---------- عرض الميديا (blob بتوكن) ---------- */
  const blobCache = {};   /* key → blob URL */
  const blobPending = {}; /* key → Promise */

  function mediaBlobUrl(ref) {
    const key = ref.slice('media:'.length);
    if (blobCache[key]) return Promise.resolve(blobCache[key]);
    if (!blobPending[key]) {
      blobPending[key] = fetchWithTimeout(BASE + '/media/' + encodeURIComponent(key), {
        headers: { 'Authorization': 'Bearer ' + getToken() }
      }).then(res => {
        if (!res.ok) throw new Error('media_' + res.status);
        return res.blob();
      }).then(blob => {
        blobCache[key] = URL.createObjectURL(blob);
        return blobCache[key];
      }).catch(err => { delete blobPending[key]; throw err; });
    }
    return blobPending[key];
  }

  /* أي img/audio الـ src بتاعه "media:..." يتبدّل بـ blob URL */
  function hydrate(node) {
    if (!node || node.nodeType !== 1) return;
    const targets = [];
    if ((node.tagName === 'IMG' || node.tagName === 'AUDIO') && isMediaRef(node.getAttribute('src') || '')) targets.push(node);
    node.querySelectorAll && node.querySelectorAll('img[src^="media:"], audio[src^="media:"]')
      .forEach(n => targets.push(n));
    targets.forEach(n => {
      const ref = n.getAttribute('src');
      mediaBlobUrl(ref).then(url => {
        if (n.getAttribute('src') === ref) n.setAttribute('src', url);
      }).catch(() => {});
    });
  }

  if (window.MutationObserver && document.documentElement) {
    new MutationObserver(muts => {
      muts.forEach(m => {
        if (m.type === 'attributes') hydrate(m.target);
        m.addedNodes && m.addedNodes.forEach(hydrate);
      });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  }

  /* ---------- تسجيل الدخول بجوجل (Google Identity Services) ---------- */
  let gisReady = null;
  function loadGis() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
    if (!gisReady) {
      gisReady = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        const timer = setTimeout(() => { gisReady = null; reject(new Error('gis_load_timeout')); }, 12000);
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.onload = () => { clearTimeout(timer); resolve(); };
        s.onerror = () => { clearTimeout(timer); gisReady = null; reject(new Error('gis_load_failed')); };
        document.head.appendChild(s);
      });
    }
    return gisReady;
  }

  /* بيرجع المستخدم المسموح، أو يرمي Error('not_allowed') لحساب تالت */
  async function signInGoogle() {
    await loadGis();
    const credential = await new Promise((resolve, reject) => {
      let settled = false;
      google.accounts.id.initialize({
        client_id: cfg.googleClientId,
        callback: resp => {
          if (settled) return;
          settled = true;
          if (resp && resp.credential) resolve(resp.credential);
          else reject(new Error('google_cancelled'));
        }
      });
      google.accounts.id.prompt(notification => {
        if (settled) return;
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          /* One Tap مظهرش: زرار جوجل الرسمي في نفس مكان الزرار */
          const holder = document.getElementById('gis-button');
          if (holder) {
            holder.hidden = false;
            google.accounts.id.renderButton(holder, {
              type: 'standard', theme: 'outline', size: 'large',
              text: 'signin_with', shape: 'pill', locale: 'ar', width: 320
            });
          } else {
            settled = true;
            reject(new Error('google_unavailable'));
          }
        } else if (notification.isDismissedMoment() && notification.getDismissedReason() === 'credential_returned') {
          /* الـ callback هيكمّل */
        }
      });
    });
    setToken(credential);
    lastAuthError = null;
    try {
      const me = await req('/me');
      const user = userFromEmail(me.email);
      if (!user) { lastAuthError = 'not_allowed'; throw new Error('not_allowed'); }
      return user;
    } catch (err) {
      if (err.message === 'not_allowed') lastAuthError = 'not_allowed';
      throw err;
    }
  }

  return {
    name: 'server',

    get lastAuthError() { return lastAuthError; },

    signInGoogle: signInGoogle,

    async listEntries() {
      if (!getToken()) return [];
      try {
        return await req('/entries');
      } catch (err) {
        /* توكن جوجل بيخلص بعد حوالي ساعة: من غير المسكة دي
           أول تحميل بعد انتهائه يسيب الصفحة فاضية ومعلّقة.
           نمسح التوكن المنتهي ونرجع لشاشة الدخول عادي. */
        if (err.message === 'unauthorized') dropToken();
        return [];
      }
    },

    async saveEntry(entry) {
      const prepared = await prepareEntry(entry);
      return req('/entries', { method: 'POST', body: JSON.stringify(prepared) });
    },

    async deleteEntry(id) {
      await req('/entries/' + encodeURIComponent(id), { method: 'DELETE' });
      return true;
    },

    /* ميديا مرفوعة (media:<key>) كـ dataURL عشان تتحط جوا ملف
       الأرشيف أو النسخة الاحتياطية نفسه وتشتغل من غير سيرفر */
    async mediaDataUrl(ref) {
      if (isDataUrl(ref)) return ref;
      if (!isMediaRef(ref)) throw new Error('bad_media_ref');
      const res = await fetchWithTimeout(BASE + '/media/' + encodeURIComponent(ref.slice('media:'.length)), {
        headers: { 'Authorization': 'Bearer ' + getToken() }
      }, 60000);
      if (!res.ok) throw new Error('media_' + res.status);
      const blob = await res.blob();
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error('read_failed'));
        r.readAsDataURL(blob);
      });
    },

    /* نسخة احتياطية كاملة: كل الخانات، والصور والأغاني المرفوعة
       بتتجاب من السيرفر وتتحط جوا الملف نفسه (dataURL) عشان
       النسخة تفضل كاملة حتى لو السيرفر وقع */
    async backupEntries(entries) {
      const out = JSON.parse(JSON.stringify(entries || []));
      for (const e of out) {
        if (isMediaRef(e.photo)) e.photo = await this.mediaDataUrl(e.photo);
        if (e.music && isMediaRef(e.music.url)) e.music.url = await this.mediaDataUrl(e.music.url);
      }
      out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      return { app: 'yaunis', exportedAt: new Date().toISOString(), entries: out };
    },

    /* الجلسة: التوكن المحفوظ بيتأكد منه السيرفر */
    async getSession() {
      if (!getToken()) return null;
      try {
        const me = await req('/me');
        return userFromEmail(me.email);
      } catch (err) {
        if (err.message === 'unauthorized') dropToken();
        return null;
      }
    },
    async setSession(user) {
      /* الجلسة هي توكن جوجل نفسه، اتحفظ وقت الدخول */
      return user;
    },
    async clearSession() {
      dropToken();
      lastAuthError = null;
      if (window.google && google.accounts && google.accounts.id) {
        try { google.accounts.id.disableAutoSelect(); } catch (e) {}
      }
      return true;
    },

    /* مفيش ديمو في النسخة الحقيقية */
    seedIfEmpty() { return this.listEntries(); },
    resetDemo() { return Promise.resolve([]); },
    clearAll() { return Promise.resolve([]); }
  };
})();
