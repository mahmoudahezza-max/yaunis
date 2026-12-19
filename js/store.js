/* =========================================================
   store.js — الحالة في مكان واحد + الحسابات (إحصائيات السنة)
   ========================================================= */
window.TolStore = (function () {
  const cfg = window.TOL_CONFIG;

  const state = {
    entries: [],
    user: null,
    view: 'today',
    drafts: {},
    year: cfg.year,
    draft: { mood: 0, achievement: 0, relation: '', note: '', icon: '', photo: null }
  };

  /* ---------- أدوات تاريخ ---------- */
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

  /* ---------- تحميل ---------- */
  async function init() {
    state.entries = await window.TolApi.seedIfEmpty();
    state.user = await window.TolApi.getSession();
    return state;
  }

  function userById(id) {
    return cfg.allowedUsers.find(u => u.id === id) || { id: id, name: 'مجهول', initials: '؟' };
  }

  /* ---------- كتابة ---------- */
  async function save(payload) {
    const prev = state.entries.find(e => e.date === payload.date && e.authorId === payload.authorId);
    const entry = {
      id: payload.id || (payload.date + '-' + payload.authorId),
      date: payload.date,
      authorId: payload.authorId,
      mood: payload.mood,
      achievement: payload.achievement,
      relation: payload.relation,
      note: payload.note,
      icon: payload.icon,
      photo: payload.photo || null,
      music: payload.music || null,
      /* وقت الكتابة الحقيقي: بيفضل زي ما هو لو الخانة بتتعدل */
      createdAt: (prev && prev.createdAt) || payload.createdAt || new Date().toISOString()
    };
    await window.TolApi.saveEntry(entry);
    const i = state.entries.findIndex(e => e.date === entry.date && e.authorId === entry.authorId);
    if (i >= 0) state.entries[i] = entry; else state.entries.push(entry);
    return entry;
  }

  async function remove(id) {
    await window.TolApi.deleteEntry(id);
    state.entries = state.entries.filter(e => e.id !== id);
  }

  /* ---------- قراءة ---------- */
  const byDate = date => state.entries.filter(e => e.date === date);
  const mineToday = date => state.entries.find(e => e.date === date && state.user && e.authorId === state.user.id);

  function sortedDesc() {
    return state.entries.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  function forYear(year) {
    return state.entries.filter(e => parse(e.date).getFullYear() === year);
  }

  /* فلترة البحث: نص + شخص + مزاج + صورة/موسيقى + تاريخ (يوم معين و/أو سنة و/أو شهر) */
  function filterEntries(rows, f) {
    const q = (f.q || '').trim().toLowerCase();
    return rows.filter(e => {
      if (f.author && f.author !== 'all' && e.authorId !== f.author) return false;
      if (f.mood && e.mood !== f.mood) return false;
      if (f.photo && !e.photo) return false;
      if (f.music && !(e.music && e.music.url)) return false;
      if (f.date && e.date !== f.date) return false;
      if (f.year && +e.date.slice(0, 4) !== f.year) return false;
      if (f.month && +e.date.slice(5, 7) !== f.month) return false;
      if (!q) return true;
      const rel = (cfg.relations.find(r => r.id === e.relation) || {}).label || '';
      const hay = [e.note, e.music ? musicDisplayTitle(e.music) : '', (e.music && e.music.title) || '',
                   rel, e.date].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  /* ---------- مكتبة الصور والموسيقى ---------- */
  const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  /* الصورة ممكن تكون فيديو لو الرابط/البيانات بتقول كده */
  function isVideoPhoto(photo) {
    const s = String(photo || '');
    return /^data:video\//i.test(s) || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(s);
  }

  /* اسم الأغنية اللي يظهر للناس: العنوان المحفوظ لو حقيقي، وإلا نشتقه من اللينك.
     عمرنا ما نعرض لينك خام ولا كلمة «لينك» ولا اسم موقع لوحده. */
  const GENERIC_TITLES = ['أغنية اليوم', 'أغنية يوتيوب', 'أغنية سبوتيفاي', 'أغنية', 'لينك', 'موسيقى'];
  function prettySlug(s) {
    let t = String(s || '');
    try { t = decodeURIComponent(t); } catch (e) {}
    return t.replace(/\.(mp3|m4a|ogg|wav|flac|aac)$/i, '')
      .replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /* أسماء حقيقية اتجابت قبل كده من يوتيوب/سبوتيفاي، محفوظة على الجهاز */
  const TITLE_CACHE_KEY = 'yaunis-music-titles';
  let titleCache = {};
  try { titleCache = JSON.parse(localStorage.getItem(TITLE_CACHE_KEY) || '{}') || {}; } catch (e) { titleCache = {}; }

  function musicDisplayTitle(music) {
    if (!music) return 'أغنية اليوم';
    const rawTitle = String(music.title || '').trim();
    const url = String(music.url || '').trim();
    if (url && titleCache[url]) return titleCache[url];
    /* عنوان محفوظ حقيقي (مش عام، ومش لينك، ومش اسم موقع) */
    if (rawTitle && GENERIC_TITLES.indexOf(rawTitle) < 0 &&
        !/^https?:\/\//i.test(rawTitle) &&
        !(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(rawTitle) &&
          !/\.(mp3|m4a|ogg|wav|flac|aac)$/i.test(rawTitle))) {
      /* اسم ملف يتنضف، والعنوان الحقيقي يفضل زي ما هو بشرطته */
      return /\.(mp3|m4a|ogg|wav|flac|aac)$/i.test(rawTitle)
        ? (prettySlug(rawTitle) || rawTitle) : rawTitle;
    }
    if (/^data:/i.test(url)) return 'أغنية مرفوعة';
    let u = null;
    try { u = new URL(url); } catch (e) {}
    if (!u) return rawTitle && GENERIC_TITLES.indexOf(rawTitle) < 0 ? rawTitle : 'أغنية اليوم';
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const parts = u.pathname.split('/').filter(Boolean);
    /* ملف صوتي مباشر: اسم الملف من غير الامتداد */
    if (/\.(mp3|m4a|ogg|wav|flac|aac)$/i.test(u.pathname)) {
      const name = prettySlug(parts[parts.length - 1] || '');
      /* مقاطع بحث الأغاني أسماء ملفاتها أرقام، فالعنوان المحفوظ هو الاسم الحقيقي */
      if (name && !/^\d+$/.test(name)) return name;
      return rawTitle || 'أغنية اليوم';
    }
    if (host === 'soundcloud.com' || host === 'm.soundcloud.com') {
      const name = parts.map(prettySlug).filter(Boolean).join(' - ');
      if (name) return name;
    }
    if (host === 'youtu.be' || /(^|\.)youtube\.com$/.test(host)) return 'أغنية يوتيوب';
    if (host === 'open.spotify.com' || /(^|\.)spotify\.com$/.test(host)) return 'أغنية سبوتيفاي';
    /* أي موقع تاني: آخر جزء مفهوم من المسار، وإلا اسم عام نضيف */
    const last = prettySlug(parts[parts.length - 1] || '');
    if (last && last.length > 2 && !/^\d+$/.test(last)) return last;
    return 'أغنية اليوم';
  }

  /* مصدر الأغنية كلمة صغيرة للعرض، من غير «لينك» */
  function musicSourceLabel(music) {
    if (!music || !music.url) return '';
    if (music.kind === 'file' || /^data:/i.test(music.url)) return 'ملف مرفوع';
    let host = '';
    try { host = new URL(music.url).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) {}
    if (/audio-ssl\.itunes\.apple\.com|\.mzstatic\.com/i.test(music.url)) return 'مقطع أغنية';
    if (host === 'youtu.be' || /(^|\.)youtube\.com$/.test(host)) return 'يوتيوب';
    if (/(^|\.)spotify\.com$/.test(host)) return 'سبوتيفاي';
    if (/(^|\.)soundcloud\.com$/.test(host)) return 'ساوندكلاود';
    if (/\.(mp3|m4a|ogg|wav|flac|aac)$/i.test(music.url)) return 'ملف صوتي';
    return 'أغنية';
  }

  /* الاسم العام اللي محتاج يتبدل باسم حقيقي من اللينك نفسه */
  function needsRealMusicTitle(music) {
    if (!music || !music.url || titleCache[music.url]) return false;
    const shown = musicDisplayTitle(music);
    return shown === 'أغنية يوتيوب' || shown === 'أغنية سبوتيفاي';
  }

  /* جلب الاسم الحقيقي لأغنية يوتيوب/سبوتيفاي اتحفظت من غير اسم.
     بنسأل خدمة oEmbed الرسمية، ولو المتصفح منعها بنجرّب noembed.
     أي فشل يسيب الاسم العام زي ما هو، من غير ما يعطّل المكتبة. */
  const titleRequests = {};
  async function resolveMusicTitle(music) {
    if (!needsRealMusicTitle(music)) return musicDisplayTitle(music);
    const url = String(music.url).trim();
    if (titleRequests[url]) return titleRequests[url];
    titleRequests[url] = (async () => {
      let host = '';
      try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return musicDisplayTitle(music); }
      const endpoints = [];
      if (host === 'youtu.be' || /(^|\.)youtube\.com$/.test(host)) {
        endpoints.push('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url));
      } else if (/(^|\.)spotify\.com$/.test(host)) {
        endpoints.push('https://open.spotify.com/oembed?url=' + encodeURIComponent(url));
      }
      endpoints.push('https://noembed.com/embed?url=' + encodeURIComponent(url));
      for (const endpoint of endpoints) {
        try {
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
          const res = await fetch(endpoint, ctrl ? { signal: ctrl.signal } : undefined);
          if (timer) clearTimeout(timer);
          if (!res.ok) continue;
          const data = await res.json();
          let title = String((data && data.title) || '').trim();
          const author = String((data && data.author_name) || '').trim();
          if (title && author && /(^|\.)spotify\.com$/.test(host) &&
              title.toLowerCase().indexOf(author.toLowerCase()) < 0) {
            title = title + ' - ' + author;
          }
          if (!title || GENERIC_TITLES.indexOf(title) >= 0) continue;
          titleCache[url] = title;
          try { localStorage.setItem(TITLE_CACHE_KEY, JSON.stringify(titleCache)); } catch (e) {}
          return title;
        } catch (e) { /* جرّب اللي بعده */ }
      }
      return musicDisplayTitle(music);
    })();
    try { return await titleRequests[url]; }
    finally { delete titleRequests[url]; }
  }

  /* كل الصور/الفيديوهات أو كل الموسيقى من كل الخانات وكل السنين، الأحدث الأول */
  function libraryItems(kind) {
    const items = [];
    sortedDesc().forEach(e => {
      if (kind === 'photos') {
        if (e.photo) items.push({
          kind: 'photos', date: e.date, authorId: e.authorId, entryId: e.id,
          photo: e.photo, isVideo: isVideoPhoto(e.photo),
          note: e.note || '', createdAt: e.createdAt || ''
        });
      } else if (e.music && e.music.url) {
        const fullTitle = musicDisplayTitle(e.music);
        const splitAt = fullTitle.lastIndexOf(' - ');
        items.push({
          kind: 'music', date: e.date, authorId: e.authorId, entryId: e.id,
          title: splitAt > 0 ? fullTitle.slice(0, splitAt) : fullTitle,
          artist: splitAt > 0 ? fullTitle.slice(splitAt + 3) : '',
          fullTitle: fullTitle, url: e.music.url,
          source: musicSourceLabel(e.music),
          musicKind: e.music.kind || 'link',
          note: e.note || '', createdAt: e.createdAt || ''
        });
      }
    });
    return items;
  }

  /* فلترة المكتبة: نص (نوت/عنوان/اسم/تاريخ) + شخص + سنة */
  function filterLibrary(items, f) {
    const q = String((f && f.q) || '').trim().toLowerCase()
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    return items.filter(it => {
      if (f && f.author && f.author !== 'all' && it.authorId !== f.author) return false;
      if (f && f.year && +it.date.slice(0, 4) !== f.year) return false;
      if (!q) return true;
      const d = parse(it.date);
      const hay = [
        it.note, it.title || '', it.url || '', userById(it.authorId).name,
        it.date, String(d.getDate()), MONTHS_AR[d.getMonth()], String(d.getFullYear()),
        it.isVideo ? 'فيديو' : (it.kind === 'photos' ? 'صورة' : 'موسيقى أغنية')
      ].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  /* ---------- ترتيب نتايج بحث الأغاني: الأصلي الأول، والغريب ورا ---------- */
  function normalizeSearchText(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  const SONG_NOISE = [
    'karaoke', 'tribute', 'cover', 'instrumental', 'remix', 'sped up', 'speed up',
    'nightcore', 'ringtone', 'originally performed', 'made famous', 'in the style of',
    '8d audio', 'slowed', 'reverb', 'lofi version', 'piano version', 'guitar version',
    'كاريوكي', 'ريمكس', 'موسيقي فقط', 'بدون كلمات', 'نغمه'
  ];
  const SONG_SOFT_NOISE = ['live', 'acoustic', 'version', 'edit', 'mix', 'لايف', 'حفله'];
  function rankSongResults(query, rows) {
    const q = normalizeSearchText(query);
    const qTokens = q ? q.split(' ') : [];
    const askedNoise = SONG_NOISE.concat(SONG_SOFT_NOISE)
      .filter(w => q.indexOf(normalizeSearchText(w)) >= 0);
    const scored = (rows || []).map((r, i) => {
      const title = normalizeSearchText(r.title);
      const artist = normalizeSearchText(r.artist);
      const both = (title + ' ' + artist).trim();
      let score = Math.max(0, 50 - i) * 0.2;
      if (q && title === q) score += 120;
      else if (q && title.indexOf(q) === 0) score += 70;
      else if (q && title.indexOf(q) >= 0) score += 55;
      if (q && artist === q) score += 90;
      else if (q && artist.indexOf(q) >= 0) score += 45;
      let matched = 0;
      qTokens.forEach(t => {
        if (title.split(' ').indexOf(t) >= 0) { score += 14; matched++; }
        else if (title.indexOf(t) >= 0) { score += 8; matched++; }
        if (artist.split(' ').indexOf(t) >= 0) { score += 12; if (title.indexOf(t) < 0) matched++; }
        else if (artist.indexOf(t) >= 0) score += 6;
      });
      if (qTokens.length && matched >= qTokens.length) score += 30;
      else score -= (qTokens.length - matched) * 18;
      let noise = 0;
      SONG_NOISE.forEach(w => {
        const nw = normalizeSearchText(w);
        if (askedNoise.indexOf(w) < 0 && both.indexOf(nw) >= 0) { score -= 80; noise++; }
      });
      SONG_SOFT_NOISE.forEach(w => {
        const nw = normalizeSearchText(w);
        if (askedNoise.indexOf(w) < 0 && (' ' + both + ' ').indexOf(' ' + nw + ' ') >= 0) score -= 22;
      });
      return { row: r, score: score, noise: noise, index: i, key: title + '|' + artist };
    });
    const hasClean = scored.some(x => x.noise === 0 && x.score > 0);
    const pool = hasClean ? scored.filter(x => x.noise === 0) : scored;
    const seen = {};
    return pool
      .sort((a, b) => (b.score - a.score) || (a.index - b.index))
      .filter(x => {
        if (seen[x.key]) return false;
        seen[x.key] = 1;
        return true;
      })
      .slice(0, 15)
      .map(x => x.row);
  }

  /* ---------- إحصائيات السنة ---------- */
  function stats(year) {
    const rows = forYear(year);
    const days = {};
    rows.forEach(e => {
      days[e.date] = days[e.date] || { mood: [], ach: [] };
      days[e.date].mood.push(e.mood);
      days[e.date].ach.push(e.achievement || 0);
    });

    const dayKeys = Object.keys(days).sort();
    const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

    const dayAvgMood = {};
    const dayAvgAch = {};
    dayKeys.forEach(k => {
      dayAvgMood[k] = avg(days[k].mood);
      dayAvgAch[k] = avg(days[k].ach);
    });

    const moods = dayKeys.map(k => dayAvgMood[k]);
    const good = moods.filter(m => m >= 3.75).length;
    const bad = moods.filter(m => m <= 2.25).length;

    /* أطول سلسلة أيام متتالية */
    let streak = 0, best = 0, prev = null;
    dayKeys.forEach(k => {
      if (prev && (parse(k) - parse(prev)) / 86400000 === 1) streak++;
      else streak = 1;
      best = Math.max(best, streak);
      prev = k;
    });

    /* متوسطات شهرية */
    const monthly = { mood: Array(12).fill(0), ach: Array(12).fill(0), count: Array(12).fill(0) };
    dayKeys.forEach(k => {
      const m = parse(k).getMonth();
      monthly.mood[m] += dayAvgMood[k];
      monthly.ach[m] += dayAvgAch[k];
      monthly.count[m]++;
    });
    for (let m = 0; m < 12; m++) {
      if (monthly.count[m]) {
        monthly.mood[m] = monthly.mood[m] / monthly.count[m];
        monthly.ach[m] = monthly.ach[m] / monthly.count[m];
      }
    }

    /* توزيع المزاج */
    const dist = [0, 0, 0, 0, 0];
    dayKeys.forEach(k => {
      const v = Math.round(dayAvgMood[k]);
      dist[Math.max(1, Math.min(5, v)) - 1]++;
    });

    return {
      total: dayKeys.length,
      good: good,
      bad: bad,
      streak: best,
      avgMood: avg(moods),
      avgAch: avg(dayKeys.map(k => dayAvgAch[k])),
      monthly: monthly,
      dist: dist,
      dayAvgMood: dayAvgMood,
      dayAvgAch: dayAvgAch,
      dayCount: Object.fromEntries(dayKeys.map(k => [k, days[k].mood.length]))
    };
  }

  /* أرشيف السنين: فولدر لكل سنة فيها خانات + السنة الحالية دايماً */
  function archiveYears() {
    const years = new Set([cfg.year]);
    state.entries.forEach(e => years.add(parse(e.date).getFullYear()));
    return Array.from(years).sort((a, b) => b - a).map(year => {
      const rows = forYear(year);
      const s = stats(year);
      return { year: year, days: s.total, entries: rows.length, avgMood: s.avgMood, current: year === cfg.year };
    });
  }

  return {
    state, init, save, remove, byDate, mineToday, sortedDesc, forYear, filterEntries, stats, archiveYears, userById,
    isVideoPhoto, libraryItems, filterLibrary, musicDisplayTitle, musicSourceLabel,
    needsRealMusicTitle, resolveMusicTitle, normalizeSearchText, rankSongResults,
    iso, parse
  };
})();
