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
      const hay = [e.note, (e.music && e.music.title) || '', (e.music && e.music.url) || '',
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
        items.push({
          kind: 'music', date: e.date, authorId: e.authorId, entryId: e.id,
          title: e.music.title || 'أغنية اليوم', url: e.music.url,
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
    isVideoPhoto, libraryItems, filterLibrary,
    iso, parse
  };
})();
