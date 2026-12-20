/* =========================================================
   reports.js — تقارير يُؤنِس (أسبوعي / شهري / سنوي)
   وحدة منفصلة: بتقرأ الخانات المحمّلة بس، من غير أي تغيير
   في السيرفر أو في باقي الشاشات. التقرير قابل للطباعة.
   ========================================================= */
(function (root) {
  'use strict';

  /* ===================== منطق نقي (بيتختبر في Node) ===================== */
  const DAY_MS = 86400000;
  const pad = n => String(n).padStart(2, '0');

  /* تاريخ يوم بس (YYYY-MM-DD) بنحسبه بـ UTC عشان مفيش لخبطة توقيت */
  function parseDay(s) {
    const p = String(s).split('-').map(Number);
    return Date.UTC(p[0], p[1] - 1, p[2]);
  }
  function isoDay(ms) {
    const d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  const addDays = (s, n) => isoDay(parseDay(s) + n * DAY_MS);
  const diffDays = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY_MS);

  /* النهاردة بتوقيت القاهرة، زي سنة الموقع */
  function cairoToday(now) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(now || new Date());
  }

  /* حدود الفترة اللي فيها اليوم ده. الأسبوع من السبت للجمعة. */
  function periodRange(type, anchor) {
    const ms = parseDay(anchor);
    const d = new Date(ms);
    if (type === 'week') {
      const offset = (d.getUTCDay() + 1) % 7; /* السبت = ٠ */
      const start = isoDay(ms - offset * DAY_MS);
      return { type: type, start: start, end: addDays(start, 6), days: 7 };
    }
    if (type === 'month') {
      const y = d.getUTCFullYear(), m = d.getUTCMonth();
      const start = isoDay(Date.UTC(y, m, 1));
      const end = isoDay(Date.UTC(y, m + 1, 0));
      return { type: type, start: start, end: end, days: diffDays(start, end) + 1 };
    }
    const y = d.getUTCFullYear();
    const start = y + '-01-01', end = y + '-12-31';
    return { type: 'year', start: start, end: end, days: diffDays(start, end) + 1 };
  }

  /* الفترة اللي قبلها/اللي بعدها (بنحرّك نقطة الارتكاز) */
  function shiftAnchor(type, anchor, dir) {
    const r = periodRange(type, anchor);
    if (type === 'week') return addDays(anchor, dir * 7);
    const d = new Date(parseDay(r.start));
    if (type === 'month') return isoDay(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + dir, 1));
    return isoDay(Date.UTC(d.getUTCFullYear() + dir, 0, 1));
  }

  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const round1 = v => Math.round(v * 10) / 10;

  /* تجميع خانات الفترة على أيام */
  function groupDays(entries, range) {
    const byDay = {};
    (entries || []).forEach(e => {
      if (!e || e.date < range.start || e.date > range.end) return;
      (byDay[e.date] = byDay[e.date] || []).push(e);
    });
    return Object.keys(byDay).sort().map(date => {
      const rows = byDay[date].slice().sort((a, b) => String(a.authorId).localeCompare(String(b.authorId)));
      return {
        date: date,
        entries: rows,
        avgMood: avg(rows.map(e => e.mood || 0)),
        avgAch: avg(rows.map(e => e.achievement || 0)),
        both: rows.length >= 2,
        photos: rows.filter(e => e.photo).length,
        songs: rows.filter(e => e.music && e.music.url).length,
        noteChars: rows.reduce((n, e) => n + String(e.note || '').length, 0)
      };
    });
  }

  /* ترتيب اقتراح أحلى الأيام: مزاج عالي، الاتنين كتبوا، صورة وأغنية، نوت أطول */
  function dayScore(day) {
    return day.avgMood * 10 + day.avgAch * 2 + (day.both ? 6 : 0) +
      day.photos * 3 + day.songs * 3 + Math.min(day.noteChars / 60, 5);
  }
  function rankDays(days) {
    return (days || []).slice().sort((a, b) =>
      (dayScore(b) - dayScore(a)) || (a.date < b.date ? -1 : 1));
  }

  /* خانات منحنى المزاج: أسبوع/شهر = كل يوم، سنة = متوسط كل شهر */
  function moodBuckets(entries, range, users) {
    const buckets = [];
    if (range.type === 'year') {
      const y = +range.start.slice(0, 4);
      for (let m = 0; m < 12; m++) {
        buckets.push({
          label: String(m + 1),
          start: y + '-' + pad(m + 1) + '-01',
          end: isoDay(Date.UTC(y, m + 1, 0))
        });
      }
    } else {
      for (let i = 0; i < range.days; i++) {
        const date = addDays(range.start, i);
        buckets.push({ label: String(+date.slice(8, 10)), start: date, end: date });
      }
    }
    buckets.forEach(b => {
      const rows = (entries || []).filter(e => e.date >= b.start && e.date <= b.end);
      b.count = new Set(rows.map(e => e.date)).size;
      b.entries = rows.length;
      b.byUser = {};
      (users || []).forEach(u => {
        const mine = rows.filter(e => e.authorId === u.id);
        b.byUser[u.id] = mine.length ? round1(avg(mine.map(e => e.mood || 0))) : null;
      });
      b.avgMood = rows.length ? round1(avg(rows.map(e => e.mood || 0))) : null;
    });
    return buckets;
  }

  /* أعمدة النشاط: أسبوع = أيام، شهر = أسابيع الشهر، سنة = شهور */
  function activityBuckets(entries, range) {
    if (range.type === 'month') {
      const out = [];
      for (let s = 0; s < range.days; s += 7) {
        const start = addDays(range.start, s);
        const end = addDays(range.start, Math.min(s + 6, range.days - 1));
        out.push({ label: (+start.slice(8, 10)) + '–' + (+end.slice(8, 10)), start: start, end: end });
      }
      out.forEach(b => {
        b.count = new Set((entries || [])
          .filter(e => e.date >= b.start && e.date <= b.end).map(e => e.date)).size;
      });
      return out;
    }
    return moodBuckets(entries, range, []).map(b => ({ label: b.label, start: b.start, end: b.end, count: b.count }));
  }

  /* إحصائيات الفترة كلها */
  function reportStats(entries, range, today, users) {
    const rows = (entries || []).filter(e => e && e.date >= range.start && e.date <= range.end);
    const days = groupDays(rows, range);
    const elapsed = today < range.start ? 0
      : Math.min(range.days, diffDays(range.start, today) + 1);

    const perUser = {};
    (users || []).forEach(u => {
      const mine = rows.filter(e => e.authorId === u.id);
      perUser[u.id] = {
        id: u.id, name: u.name, count: mine.length,
        avgMood: round1(avg(mine.map(e => e.mood || 0))),
        avgAch: round1(avg(mine.map(e => e.achievement || 0))),
        photos: mine.filter(e => e.photo).length,
        songs: mine.filter(e => e.music && e.music.url).length
      };
    });

    const moodDist = [0, 0, 0, 0, 0];
    const relationDist = {};
    const iconCount = {};
    rows.forEach(e => {
      const m = Math.max(1, Math.min(5, Math.round(e.mood || 0)));
      if (e.mood) moodDist[m - 1]++;
      if (e.relation) relationDist[e.relation] = (relationDist[e.relation] || 0) + 1;
      if (e.icon) iconCount[e.icon] = (iconCount[e.icon] || 0) + 1;
    });
    const topOf = obj => Object.keys(obj).sort((a, b) => obj[b] - obj[a])[0] || '';

    /* أطول سلسلة أيام ورا بعض فيها تسجيل */
    let streak = 0, bestStreak = 0, prev = null;
    days.forEach(day => {
      streak = (prev && diffDays(prev, day.date) === 1) ? streak + 1 : 1;
      bestStreak = Math.max(bestStreak, streak);
      prev = day.date;
    });

    const ranked = rankDays(days);
    return {
      range: range,
      entries: rows.length,
      daysWritten: days.length,
      bothDays: days.filter(d => d.both).length,
      elapsedDays: elapsed,
      completion: elapsed ? Math.round(days.length / elapsed * 100) : 0,
      avgMood: round1(avg(rows.map(e => e.mood || 0))),
      avgAch: round1(avg(rows.map(e => e.achievement || 0))),
      goodDays: days.filter(d => d.avgMood >= 3.75).length,
      badDays: days.filter(d => d.avgMood <= 2.25).length,
      photos: rows.filter(e => e.photo).length,
      songs: rows.filter(e => e.music && e.music.url).length,
      streak: bestStreak,
      perUser: perUser,
      moodDist: moodDist,
      relationDist: relationDist,
      topRelation: topOf(relationDist),
      topIcon: topOf(iconCount),
      topIconCount: iconCount[topOf(iconCount)] || 0,
      bestDay: ranked[0] || null,
      days: days,
      ranked: ranked
    };
  }

  /* ===================== أرشيف الفترة الأوفلاين =====================
     ملف HTML واحد بيتحفظ على الجهاز ويتفتح من غير نت:
     الصور والأغاني المرفوعة جواه data URI، والأغاني الخارجية
     (يوتيوب/ساوندكلاود/مقطع بحث) بمشغّلها ولينكها ودي بس
     اللي محتاجة نت. البناء هنا نقي وبيتختبر في Node، وجلب
     الميديا من السيرفر بيحصل في جزء المتصفح تحت. */
  const escHtml = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const arNum = n => String(n).replace(/[0-9]/g, d => AR_DIGITS[+d]);
  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function arFullDate(s) {
    const d = new Date(parseDay(s));
    return AR_DAYS[d.getUTCDay()] + ' ' + arNum(d.getUTCDate()) + ' ' +
      AR_MONTHS[d.getUTCMonth()] + ' ' + arNum(d.getUTCFullYear());
  }

  /* اسم ملف آمن: من غير رموز ممنوعة في ويندوز/ماك، ومسافات بشرطة */
  function sanitizeFilename(name) {
    return String(name || 'يُؤنِس')
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'يُؤنِس';
  }

  /* يُؤنِس-أسبوع-2026-12-13-إلى-2026-12-19.html
     يُؤنِس-شهر-2026-12.html */
  function archiveFilename(range) {
    if (range.type === 'month') {
      return sanitizeFilename('يُؤنِس-شهر-' + range.start.slice(0, 7)) + '.html';
    }
    const label = range.type === 'week' ? 'أسبوع' : 'فترة';
    return sanitizeFilename('يُؤنِس-' + label + '-' + range.start + '-إلى-' + range.end) + '.html';
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return arNum(n) + ' بايت';
    if (n < 1024 * 1024) return arNum(Math.round(n / 1024)) + ' كيلوبايت';
    return arNum((n / (1024 * 1024)).toFixed(1)) + ' ميجا';
  }

  /* وش مزاج صغير بنفس ألوان الموقع */
  function archiveFace(v) {
    const colors = { 1: '#CFC6BE', 2: '#E0C4B4', 3: '#E7CBA8', 4: '#DD9E88', 5: '#C4605F' };
    const mouths = {
      1: 'M11 22.4 q6 -5 12 0', 2: 'M11.6 21.6 q5.4 -3 10.8 0',
      3: 'M11.6 21 h10.8', 4: 'M11 19.8 q6 4.4 12 0', 5: 'M10.4 19.2 q6.6 6.4 13.2 0'
    };
    const m = Math.max(1, Math.min(5, Math.round(v || 3)));
    return '<svg viewBox="0 0 34 34" class="face" aria-hidden="true">' +
      '<circle cx="17" cy="17" r="16" fill="' + colors[m] + '"/>' +
      '<circle cx="12.2" cy="13.6" r="1.75" fill="#3A2A26"/>' +
      '<circle cx="21.8" cy="13.6" r="1.75" fill="#3A2A26"/>' +
      '<path d="' + mouths[m] + '" stroke="#3A2A26" stroke-width="1.9" fill="none" stroke-linecap="round"/></svg>';
  }

  /* ستايل الأرشيف: نفس روح الموقع، كله جوا الملف */
  const ARCHIVE_CSS = [
    '*{box-sizing:border-box}html{direction:rtl}',
    'body{margin:0;background:#FBF6F1;color:#2C211E;',
    'font-family:"Noto Sans Arabic","Tajawal","Cairo",system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.8}',
    '.wrap{max-width:900px;margin:0 auto;padding:28px 18px 60px}',
    '.cover{text-align:center;padding:26px 10px 30px;border-bottom:1px dashed #E6D3C7;margin-bottom:30px}',
    '.cover img{width:104px;height:104px;object-fit:contain;border-radius:26px;box-shadow:0 18px 40px -18px rgba(96,52,42,.45)}',
    '.eyebrow{color:#C4605F;font-weight:700;font-size:13px;margin:14px 0 4px}',
    '.cover h1{font-size:clamp(26px,5vw,38px);margin:0;letter-spacing:-.5px}',
    '.cover .sub{color:#9C8A82;font-size:14px;margin:8px 0 0}',
    '.cover .names{color:#A64A4C;font-weight:700;font-size:17px;margin:14px 0 0}',
    '.cover .names span{color:#C4605F}',
    '.stats{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin:20px 0 0}',
    '.stat{background:#FFF9F5;border:1px solid #EFE0D6;border-radius:16px;padding:8px 18px;font-size:13.5px;color:#6C5A53}',
    '.stat b{color:#2C211E;font-size:16px}',
    '.offline-note{background:#F2E4CB;border:1px solid #E6D3C7;border-radius:16px;',
    'padding:12px 18px;font-size:13.5px;color:#6C5A53;margin:0 0 26px;text-align:center}',
    '.day{background:#FFF9F5;border:1px solid #EFE0D6;border-radius:26px;padding:22px;',
    'margin-bottom:22px;box-shadow:0 2px 6px rgba(72,42,32,.06),0 12px 24px -18px rgba(72,42,32,.35)}',
    '.day__head{display:flex;align-items:center;gap:14px;margin-bottom:18px}',
    '.day__no{width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;border-radius:50%;',
    'background:#C4605F;color:#fff;font-weight:700;font-size:17px}',
    '.day__head h2{margin:0;font-size:19px}',
    '.day__head p{margin:0;color:#9C8A82;font-size:12.5px}',
    '.entries{display:grid;grid-template-columns:1fr;gap:18px}',
    '.entries.is-two{grid-template-columns:1fr 1fr}',
    '@media(max-width:640px){.entries.is-two{grid-template-columns:1fr}.day{padding:16px}}',
    '.entry{min-width:0}',
    '.entry__head{display:flex;align-items:center;gap:9px;margin-bottom:12px}',
    '.entry__head b{font-size:15.5px}',
    '.avatar{width:34px;height:34px;flex:0 0 34px;display:grid;place-items:center;border-radius:50%;',
    'background:#F5DAD4;color:#A64A4C;font-weight:700}',
    '.avatar.blue{background:#DCE3F2;color:#54679C}',
    '.entry__mood{margin-inline-start:auto;display:flex;align-items:center;gap:6px;font-size:13px;color:#6C5A53}',
    '.face{width:26px;height:26px}',
    '.entry__photo{border-radius:18px;overflow:hidden;margin-bottom:12px;background:#F8EDE6}',
    '.entry__photo img,.entry__photo video{width:100%;display:block;max-height:520px;object-fit:cover}',
    '.entry__note{margin:0 0 12px;font-size:15.5px;white-space:pre-wrap;word-break:break-word}',
    '.entry__facts{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13px;color:#6C5A53;margin-bottom:12px}',
    '.music{background:#F7E5DE;border-radius:16px;padding:12px 14px}',
    '.music__title{margin:0 0 8px;font-weight:700;font-size:14px;color:#A64A4C;word-break:break-word}',
    '.music audio{width:100%}',
    '.music__embed{border-radius:12px;overflow:hidden}',
    '.music__embed iframe{width:100%;border:0;display:block}',
    '.music__embed--youtube iframe{aspect-ratio:16/9}',
    '.music__embed--spotify iframe{height:152px}',
    '.music__embed--soundcloud iframe{height:166px}',
    '.music__ext{font-size:12px;color:#9C8A82;margin:8px 0 0}',
    '.music__ext a{color:#A64A4C}',
    '.empty{text-align:center;color:#9C8A82;padding:40px 0}',
    'footer{text-align:center;color:#9C8A82;font-size:13px;margin-top:36px}',
    '@media print{body{background:#fff}.day{break-inside:avoid;box-shadow:none}}'
  ].join('');

  /* أغنية واحدة في الأرشيف. musicResolved بييجي جاهز من المتصفح:
     { title, src } لملف جوا الملف أو صوت خارجي، أو
     { title, embedSrc, embedKind, externalUrl } لمشغّل خارجي، أو
     { title, externalUrl } للينك بس. */
  function archiveMusic(m) {
    if (!m || !m.title) return '';
    let inner = '<p class="music__title">♪ ' + escHtml(m.title) + '</p>';
    if (m.embedSrc) {
      inner += '<div class="music__embed music__embed--' + escHtml(m.embedKind || 'youtube') + '">' +
        '<iframe src="' + escHtml(m.embedSrc) + '" title="' + escHtml(m.title) + '" loading="lazy" ' +
        'allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowfullscreen ' +
        'referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    } else if (m.src) {
      inner += '<audio controls preload="metadata" src="' + escHtml(m.src) + '"></audio>';
    }
    if (m.needsInternet) {
      inner += '<p class="music__ext">الأغنية دي من برا الملف وبتحتاج نت عشان تشتغل' +
        (m.externalUrl
          ? ' · <a href="' + escHtml(m.externalUrl) + '" target="_blank" rel="noopener">افتحها من مصدرها</a>'
          : '') + '</p>';
    }
    return '<div class="music">' + inner + '</div>';
  }

  /* بناء ملف الأرشيف كله. days: [{date, entries:[{authorName, authorTone,
     mood, moodLabel, relationLabel, achievement, note, photoSrc,
     photoIsVideo, musicResolved}]}] مرتبة من الأقدم للأحدث. */
  function buildArchiveHtml(opts) {
    const range = opts.range;
    const days = opts.days || [];
    const entriesCount = days.reduce((n, d) => n + d.entries.length, 0);
    const photos = days.reduce((n, d) => n + d.entries.filter(e => e.photoSrc).length, 0);
    const songs = days.reduce((n, d) => n + d.entries.filter(e => e.musicResolved).length, 0);
    const hasExternal = days.some(d => d.entries.some(e =>
      e.musicResolved && e.musicResolved.needsInternet));
    const typeLabel = range.type === 'week' ? 'أرشيف أسبوع' : 'أرشيف شهر';
    const title = opts.periodTitle || (arFullDate(range.start) + ' – ' + arFullDate(range.end));

    const daysHtml = days.length ? days.map((day, idx) => {
      const entries = day.entries.map(e =>
        '<div class="entry">' +
          '<div class="entry__head">' +
            '<span class="avatar' + (e.authorTone === 'blue' ? ' blue' : '') + '">' +
              escHtml(String(e.authorName || '؟').slice(0, 1)) + '</span>' +
            '<b>' + escHtml(e.authorName || '') + '</b>' +
            '<span class="entry__mood">' + archiveFace(e.mood) + escHtml(e.moodLabel || '') + '</span>' +
          '</div>' +
          (e.photoSrc
            ? '<div class="entry__photo">' + (e.photoIsVideo
                ? '<video controls playsinline preload="metadata" src="' + escHtml(e.photoSrc) + '"></video>'
                : '<img src="' + escHtml(e.photoSrc) + '" alt="صورة اليوم" loading="lazy" />') + '</div>'
            : '') +
          '<p class="entry__note">' + escHtml(e.note || '—') + '</p>' +
          '<div class="entry__facts">' +
            '<span>حالة العلاقة: ' + escHtml(e.relationLabel || '—') + '</span>' +
            '<span>الإنجاز ' + arNum(e.achievement || 0) + '/٥</span>' +
          '</div>' +
          archiveMusic(e.musicResolved) +
        '</div>').join('');
      return '<article class="day">' +
        '<header class="day__head"><span class="day__no">' + arNum(idx + 1) + '</span>' +
        '<div><h2>' + arFullDate(day.date) + '</h2>' +
        '<p>' + (day.entries.length > 1 ? 'كتبتوا سوا' : 'خانة واحدة') + '</p></div></header>' +
        '<div class="entries' + (day.entries.length > 1 ? ' is-two' : '') + '">' + entries + '</div>' +
      '</article>';
    }).join('') : '<p class="empty">الفترة دي مفيهاش أيام متسجلة.</p>';

    return '<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<head>\n<meta charset="utf-8" />\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1" />\n' +
      '<title>يُؤنِس · ' + escHtml(title) + '</title>\n' +
      '<style>' + ARCHIVE_CSS + '</style>\n</head>\n<body>\n<div class="wrap">\n' +
      '<header class="cover">' +
        (opts.logoSrc ? '<img src="' + escHtml(opts.logoSrc) + '" alt="يُؤنِس" />' : '') +
        '<p class="eyebrow">' + typeLabel + ' · يُؤنِس</p>' +
        '<h1>' + escHtml(title) + '</h1>' +
        '<p class="sub">' + arFullDate(range.start) + ' – ' + arFullDate(range.end) + '</p>' +
        '<p class="names">' + (opts.names || []).map(escHtml).join(' <span>♥</span> ') + '</p>' +
        '<div class="stats">' +
          '<span class="stat"><b>' + arNum(days.length) + '</b> يوم متسجل</span>' +
          '<span class="stat"><b>' + arNum(entriesCount) + '</b> خانة</span>' +
          '<span class="stat"><b>' + arNum(photos) + '</b> صورة</span>' +
          '<span class="stat"><b>' + arNum(songs) + '</b> أغنية</span>' +
        '</div>' +
      '</header>\n' +
      '<p class="offline-note">الملف ده نسختكم من الفترة دي، بيفتح على أي جهاز من غير نت' +
        (hasExternal ? '، ما عدا الأغاني اللي جاية من برا (يوتيوب وساوندكلاود ومقاطع البحث) دي بتحتاج نت.' : '.') +
      '</p>\n' +
      daysHtml + '\n' +
      '<footer>يُؤنِس · يومياتنا · اتعمل الأرشيف يوم ' + arFullDate(opts.generatedOn || cairoToday()) + '</footer>\n' +
      '</div>\n</body>\n</html>';
  }

  const pure = {
    parseDay, isoDay, addDays, diffDays, cairoToday,
    periodRange, shiftAnchor, groupDays, dayScore, rankDays,
    moodBuckets, activityBuckets, reportStats,
    escHtml, sanitizeFilename, archiveFilename, formatBytes,
    arFullDate, buildArchiveHtml
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* ===================== العرض في المتصفح ===================== */
  const cfg = root.TOL_CONFIG;
  const S = root.TolStore;
  const UI = root.TolUI;
  const esc = UI.esc || (v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

  const state = {
    type: 'month',
    anchor: cairoToday(),
    selected: {},       /* مفتاح الفترة -> { 'YYYY-MM-DD': true } */
    wired: false
  };
  const periodKey = r => r.type + ':' + r.start;
  const USER_COLORS = ['#C4605F', '#7E8FB8'];

  function periodTitle(r) {
    if (r.type === 'year') return 'سنة ' + UI.num(r.start.slice(0, 4));
    if (r.type === 'month') {
      const d = S.parse(r.start);
      return UI.MONTHS[d.getMonth()] + ' ' + UI.num(d.getFullYear());
    }
    return UI.fmtShort(r.start) + ' – ' + UI.fmtFull(r.end);
  }
  const TYPE_LABEL = { week: 'تقرير أسبوعي', month: 'تقرير شهري', year: 'تقرير سنوي' };

  /* منحنى مزاج الاتنين، بفجوات مكان الأيام الفاضية */
  function moodCurve(buckets) {
    const W = 820, H = 280, padBox = { t: 24, r: 20, b: 36, l: 44 };
    const innerW = W - padBox.l - padBox.r, innerH = H - padBox.t - padBox.b;
    const x = i => padBox.l + (buckets.length < 2 ? innerW / 2 : innerW / (buckets.length - 1) * i);
    const y = v => padBox.t + innerH - (Math.max(0, Math.min(5, v)) / 5) * innerH;
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="كيرف المزاج">';
    svg += '<g class="chart-grid">';
    for (let v = 0; v <= 5; v++) {
      svg += '<line x1="' + padBox.l + '" y1="' + y(v).toFixed(1) + '" x2="' + (W - padBox.r) +
        '" y2="' + y(v).toFixed(1) + '"' + (v ? ' stroke-dasharray="3 5"' : '') + '/>';
    }
    svg += '</g><g class="chart-axis">';
    for (let v = 1; v <= 5; v++) {
      svg += '<text x="' + (padBox.l - 12) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + UI.num(v) + '</text>';
    }
    const step = buckets.length > 14 ? 5 : 1;
    buckets.forEach((b, i) => {
      if (i % step && i !== buckets.length - 1) return;
      const label = state.type === 'year' ? UI.MONTHS[i].slice(0, 4) : UI.num(b.label);
      svg += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle">' + esc(label) + '</text>';
    });
    svg += '</g>';

    cfg.allowedUsers.forEach((u, ui) => {
      /* قطّع الخط عند الفجوات بدل ما ينزل لصفر */
      let run = [];
      const runs = [];
      buckets.forEach((b, i) => {
        const v = b.byUser[u.id];
        if (v == null) { if (run.length) runs.push(run); run = []; }
        else run.push({ x: x(i), y: y(v), v: v });
      });
      if (run.length) runs.push(run);
      runs.forEach(pts => {
        if (pts.length > 1) {
          let d = 'M' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
          for (let i = 1; i < pts.length; i++) {
            const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p2 = pts[i], p3 = pts[i + 1] || p2;
            d += ' C' + (p1.x + (p2.x - p0.x) * .18).toFixed(1) + ' ' + (p1.y + (p2.y - p0.y) * .18).toFixed(1) +
              ', ' + (p2.x - (p3.x - p1.x) * .18).toFixed(1) + ' ' + (p2.y - (p3.y - p1.y) * .18).toFixed(1) +
              ', ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
          }
          svg += '<path class="chart-line" d="' + d + '" stroke="' + USER_COLORS[ui] + '"/>';
        }
        pts.forEach(p => {
          svg += '<circle class="chart-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) +
            '" r="4.4" fill="' + USER_COLORS[ui] + '"><title>' + esc(u.name) + ' · ' + UI.num(p.v) + '</title></circle>';
        });
      });
    });
    return svg + '</svg>';
  }

  function statTiles(s) {
    const tiles = [
      { cls: 'stat--ink', label: 'أيام متسجلة', value: UI.num(s.daysWritten),
        sub: 'من ' + UI.num(s.elapsedDays) + ' يوم عدّوا · ' + UI.num(s.completion) + '٪' },
      { cls: 'stat--rose', label: 'متوسط المزاج', value: UI.num(s.avgMood.toFixed(1)) + ' / ٥',
        sub: UI.num(s.goodDays) + ' يوم حلو · ' + UI.num(s.badDays) + ' يوم وحش' },
      { cls: 'stat--gold', label: 'أيام كتبتوا فيها سوا', value: UI.num(s.bothDays),
        sub: 'من ' + UI.num(s.entries) + ' خانة' },
      { cls: 'stat--sage', label: 'أطول سلسلة', value: UI.num(s.streak),
        sub: 'أيام ورا بعض' }
    ];
    return tiles.map(t =>
      '<div class="stat ' + t.cls + '"><p class="stat__label">' + t.label + '</p>' +
      '<p class="stat__value">' + t.value + '</p><p class="stat__sub">' + t.sub + '</p></div>').join('');
  }

  function personTiles(s) {
    return cfg.allowedUsers.map((u, i) => {
      const p = s.perUser[u.id];
      return '<div class="report-person">' +
        '<div class="report-person__head">' + UI.avatar(u) +
          '<b>' + esc(u.name) + '</b>' +
          '<span class="report-person__dot" style="background:' + USER_COLORS[i] + '"></span></div>' +
        '<div class="report-person__nums">' +
          '<span><b>' + UI.num(p.count) + '</b> يوم كتب</span>' +
          '<span><b>' + UI.num(p.avgMood.toFixed(1)) + '</b> متوسط المزاج</span>' +
          '<span><b>' + UI.num(p.avgAch.toFixed(1)) + '</b> متوسط الإنجاز</span>' +
          '<span><b>' + UI.num(p.photos) + '</b> صورة</span>' +
          '<span><b>' + UI.num(p.songs) + '</b> أغنية</span>' +
        '</div></div>';
    }).join('');
  }

  function relationBars(s) {
    const max = Math.max.apply(null, cfg.relations.map(r => s.relationDist[r.id] || 0).concat([1]));
    return '<div class="hbars">' + cfg.relations.map(r => {
      const v = s.relationDist[r.id] || 0;
      return '<div class="hrow"><span class="hrow__label report-hrow__label">' + esc(r.label) + '</span>' +
        '<span class="hrow__track"><span class="hrow__fill" style="width:' + Math.round(v / max * 100) + '%"></span></span>' +
        '<span class="hrow__val">' + UI.num(v) + '</span></div>';
    }).join('') + '</div>';
  }

  /* كارت يوم مختار في التقرير: صورة وكلام وأغنية، من غير مشغّل */
  function reportDayCard(day, idx) {
    const entries = day.entries.map(e => {
      const u = S.userById(e.authorId);
      const mood = (cfg.moods.find(m => m.value === e.mood) || {}).label || '';
      const song = e.music && e.music.url ? S.musicDisplayTitle(e.music) : '';
      return '<div class="report-entry">' +
        '<div class="report-entry__head">' + UI.avatar(u, 'avatar--sm') + '<b>' + esc(u.name) + '</b>' +
          '<span class="report-entry__mood">' + UI.face(e.mood, 'report-face') + esc(mood) + '</span></div>' +
        (e.photo ? '<div class="report-entry__photo">' + UI.mediaTag(e.photo, '', false) + '</div>' : '') +
        '<p class="report-entry__note">' + esc(e.note || '—') + '</p>' +
        '<div class="report-entry__facts">' +
          '<span>' + UI.icon(e.icon || 'heart', 'ic--sm') + esc(UI.relLabel(e.relation)) + '</span>' +
          '<span>إنجاز ' + UI.num(e.achievement || 0) + '/٥</span>' +
          (song ? '<span class="report-entry__song">' + UI.icon('music', 'ic--sm') + esc(song) + '</span>' : '') +
        '</div></div>';
    }).join('');
    return '<article class="report-day">' +
      '<header class="report-day__head">' +
        '<span class="report-day__no">' + UI.num(idx + 1) + '</span>' +
        '<div><h4>' + UI.fmtFull(day.date) + '</h4>' +
        '<p>متوسط مزاج اليوم ' + UI.num(day.avgMood.toFixed(1)) + ' / ٥' +
          (day.both ? ' · كتبتوا سوا' : '') + '</p></div>' +
      '</header>' +
      '<div class="report-day__entries' + (day.entries.length > 1 ? ' is-two' : '') + '">' + entries + '</div>' +
    '</article>';
  }

  function selectedSet(range) {
    const key = periodKey(range);
    if (!state.selected[key]) state.selected[key] = {};
    return state.selected[key];
  }

  function render() {
    const box = document.querySelector('#report-body');
    if (!box) return;
    const oldList = box.querySelector('.report-picker__list');
    const pickerScroll = oldList ? oldList.scrollTop : 0;
    const range = periodRange(state.type, state.anchor);
    const today = cairoToday();
    const s = reportStats(S.state.entries, range, today, cfg.allowedUsers);
    const sel = selectedSet(range);
    const chosen = s.days.filter(d => sel[d.date]);
    const buckets = moodBuckets(S.state.entries, range, cfg.allowedUsers);
    const activity = activityBuckets(S.state.entries, range);
    const donut = root.TolCharts.donut({
      values: s.moodDist,
      colors: ['var(--mood-1)', 'var(--mood-2)', 'var(--mood-3)', 'var(--mood-4)', 'var(--mood-5)'],
      labels: cfg.moods.map(m => m.label), centerLabel: 'خانة'
    });

    document.querySelectorAll('[data-report-type]').forEach(b =>
      b.classList.toggle('is-on', b.dataset.reportType === state.type));
    const titleEl = document.querySelector('#report-period-title');
    if (titleEl) titleEl.textContent = TYPE_LABEL[state.type] + ' · ' + periodTitle(range);
    const nextBtn = document.querySelector('[data-report-nav="next"]');
    if (nextBtn) nextBtn.disabled = range.end >= today;

    const picker = s.days.length
      ? '<div class="report-picker__list">' + s.days.slice().reverse().map(day => {
          const first = day.entries[0];
          const names = day.entries.map(e => S.userById(e.authorId).name).join(' و');
          const note = (day.entries.map(e => e.note).filter(Boolean)[0] || '');
          return '<label class="report-pick' + (sel[day.date] ? ' is-on' : '') + '">' +
            '<input type="checkbox" data-report-pick="' + day.date + '"' + (sel[day.date] ? ' checked' : '') + ' />' +
            (first.photo
              ? '<span class="report-pick__thumb">' + UI.mediaTag(first.photo, '', false) + '</span>'
              : '<span class="report-pick__thumb report-pick__thumb--empty">' + UI.icon(first.icon || 'heart') + '</span>') +
            '<span class="report-pick__body"><b>' + UI.fmtFull(day.date) + '</b>' +
              '<small>' + esc(names) + ' · مزاج ' + UI.num(day.avgMood.toFixed(1)) +
              (day.photos ? ' · صورة' : '') + (day.songs ? ' · أغنية' : '') + '</small>' +
              (note ? '<span class="report-pick__note">' + esc(note) + '</span>' : '') +
            '</span>' +
            '<span class="report-pick__check">' + UI.icon('check', 'ic--sm') + '</span>' +
          '</label>';
        }).join('') + '</div>'
      : '<p class="report-empty">مفيش أيام متسجلة في الفترة دي لسه.</p>';

    box.innerHTML =
      /* اختيار أحلى الأيام (مش بيطبع) */
      '<article class="card report-controls">' +
        '<header class="card__head"><div>' +
          '<h3 class="card__title">اختاروا أحلى أيام الفترة</h3>' +
          '<p class="card__sub">علّموا على الأيام اللي عايزينها تظهر بكروتها في التقرير، أي عدد يعجبكم</p></div>' +
          '<span class="chip chip--ghost">' + UI.num(chosen.length) + ' يوم مختار</span></header>' +
        '<div class="report-picker__tools">' +
          '<button type="button" class="chip-opt" data-report-top="5">أحلى ٥ أيام</button>' +
          '<button type="button" class="chip-opt" data-report-top="10">أحلى ١٠ أيام</button>' +
          '<button type="button" class="chip-opt" data-report-top="all">كل الأيام</button>' +
          '<button type="button" class="chip-opt" data-report-top="0">شيل الكل</button>' +
        '</div>' + picker +
      '</article>' +

      /* التقرير نفسه (هو ده اللي بيطبع) */
      '<div class="report-sheet" id="report-sheet">' +
        '<header class="report-cover">' +
          '<img class="report-cover__logo" src="assets/logo.png" alt="يُؤنِس" />' +
          '<p class="eyebrow">' + TYPE_LABEL[state.type] + '</p>' +
          '<h3 class="report-cover__title">' + esc(periodTitle(range)) + '</h3>' +
          '<p class="report-cover__sub">' + UI.fmtFull(range.start) + ' – ' + UI.fmtFull(range.end) + '</p>' +
          '<p class="report-cover__names">' +
            cfg.allowedUsers.map(u => esc(u.name)).join(' <span aria-hidden="true">♥</span> ') + '</p>' +
        '</header>' +

        (s.entries
          ? '<section class="report-section"><h3 class="report-section__title">الفترة في أرقام</h3>' +
              '<div class="stats report-stats">' + statTiles(s) + '</div>' +
              '<div class="report-people">' + personTiles(s) + '</div>' +
              '<p class="report-line">' +
                UI.num(s.photos) + ' صورة · ' + UI.num(s.songs) + ' أغنية' +
                (s.topRelation ? ' · أكتر حالة علاقة: ' + esc(UI.relLabel(s.topRelation)) : '') +
                (s.topIcon ? ' · أكتر أيقونة اتكررت ' + UI.num(s.topIconCount) + ' مرة' : '') +
                (s.bestDay ? ' · أحلى يوم: ' + UI.fmtFull(s.bestDay.date) : '') +
              '</p></section>' +

            '<section class="report-section"><h3 class="report-section__title">كيرف المزاج</h3>' +
              '<div class="legend report-legend">' + cfg.allowedUsers.map((u, i) =>
                '<span class="legend__item"><i class="swatch" style="background:' + USER_COLORS[i] + '"></i>' +
                esc(u.name) + '</span>').join('') + '</div>' +
              '<div class="chart">' + moodCurve(buckets) + '</div></section>' +

            '<div class="year-grid report-grid">' +
              '<section class="report-section"><h3 class="report-section__title">توزيع المزاج</h3>' +
                '<div class="donut-wrap">' + donut.svg + '<div class="donut-legend">' +
                cfg.moods.map((m, i) =>
                  '<div class="donut-legend__row"><i class="swatch" style="background:var(--mood-' + (i + 1) + ')"></i>' +
                  '<span>' + esc(m.label) + '</span><b>' + UI.num(s.moodDist[i]) + '</b></div>').join('') +
                '</div></div></section>' +
              '<section class="report-section"><h3 class="report-section__title">حالة العلاقة</h3>' +
                relationBars(s) +
                '<h3 class="report-section__title report-section__title--sub">أيام التسجيل</h3>' +
                root.TolCharts.bars({
                  values: activity.map(b => b.count),
                  labels: activity.map(b => state.type === 'year'
                    ? UI.MONTHS[+b.start.slice(5, 7) - 1].slice(0, 4)
                    : UI.num(b.label))
                }) +
              '</section>' +
            '</div>'
          : '<p class="report-empty report-empty--sheet">الفترة دي لسه فاضية، مفيش خانات متسجلة فيها.</p>') +

        '<section class="report-section report-days">' +
          '<h3 class="report-section__title">أحلى أيامنا</h3>' +
          (chosen.length
            ? chosen.map(reportDayCard).join('')
            : '<p class="report-empty">اختاروا أيام من فوق عشان كروتها تظهر هنا في التقرير.</p>') +
        '</section>' +

        '<footer class="report-foot">يُؤنِس · يومياتنا · اتعمل التقرير يوم ' + UI.fmtFull(today) + '</footer>' +
      '</div>';
    const newList = box.querySelector('.report-picker__list');
    if (newList && pickerScroll) newList.scrollTop = pickerScroll;
  }

  /* ===================== تنزيل أرشيف الفترة + النسخة الاحتياطية ===================== */
  function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  }

  /* أغنية الخانة جاهزة للأرشيف: المرفوعة بتتجاب وتتحط جوا الملف،
     والخارجية بمشغّلها ولينكها (وبتحتاج نت) */
  async function resolveMusic(music) {
    if (!music || !music.url) return null;
    const title = S.musicDisplayTitle(music);
    if (music.kind === 'file' || /^media:/.test(music.url) || /^data:/.test(music.url)) {
      return { title: title, src: await root.TolApi.mediaDataUrl(music.url), needsInternet: false };
    }
    const emb = UI.musicEmbed(music.url);
    if (emb && emb.kind === 'audio') {
      return { title: title, src: emb.src, externalUrl: music.url, needsInternet: true };
    }
    if (emb) {
      return { title: title, embedSrc: emb.src, embedKind: emb.kind, externalUrl: music.url, needsInternet: true };
    }
    return { title: title, externalUrl: music.url, needsInternet: true };
  }

  async function downloadArchive(btn) {
    if (state.type === 'year') {
      UI.toast('الأرشيف للأسبوع أو الشهر، اختار أسبوعي أو شهري الأول');
      return;
    }
    const range = periodRange(state.type, state.anchor);
    const days = groupDays(S.state.entries, range);
    if (!days.length) {
      UI.toast('الفترة دي مفيهاش أيام متسجلة، مفيش حاجة تتحفظ');
      return;
    }
    const mediaCount = days.reduce((n, d) => n + d.entries.filter(e =>
      e.photo || (e.music && e.music.url)).length, 0);
    const label = btn.querySelector('span') || btn;
    const original = label.textContent;
    btn.disabled = true;
    try {
      label.textContent = 'بجهّز الأرشيف...';
      UI.toast('بجهّز أرشيف الفترة، بجمع الصور والأغاني جوا ملف واحد...');
      let done = 0;
      const outDays = [];
      for (const day of days) {
        const entries = [];
        for (const e of day.entries) {
          const u = S.userById(e.authorId);
          let photoSrc = null;
          if (e.photo) {
            photoSrc = /^data:/.test(e.photo) ? e.photo : await root.TolApi.mediaDataUrl(e.photo);
            label.textContent = 'بجهّز الأرشيف... ' + UI.num(++done) + '/' + UI.num(mediaCount);
          }
          let musicResolved = null;
          if (e.music && e.music.url) {
            musicResolved = await resolveMusic(e.music);
            label.textContent = 'بجهّز الأرشيف... ' + UI.num(++done) + '/' + UI.num(mediaCount);
          }
          entries.push({
            authorName: u.name, authorTone: u.tone,
            mood: e.mood,
            moodLabel: (cfg.moods.find(m => m.value === e.mood) || {}).label || '',
            relationLabel: UI.relLabel(e.relation),
            achievement: e.achievement, note: e.note,
            photoSrc: photoSrc,
            photoIsVideo: /^data:video\//i.test(photoSrc || ''),
            musicResolved: musicResolved
          });
        }
        outDays.push({ date: day.date, entries: entries });
      }
      /* اللوجو جوا الملف كمان، ولو فشل الأرشيف يكمل من غيره */
      let logoSrc = null;
      try {
        const res = await fetch('assets/logo.png');
        if (res.ok) {
          const blob = await res.blob();
          logoSrc = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = reject;
            r.readAsDataURL(blob);
          });
        }
      } catch (e) { logoSrc = null; }

      const html = buildArchiveHtml({
        range: range, days: outDays, logoSrc: logoSrc,
        periodTitle: periodTitle(range),
        names: cfg.allowedUsers.map(u => u.name),
        generatedOn: cairoToday()
      });
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      if (blob.size > 25 * 1024 * 1024 &&
          !root.confirm('حجم ملف الأرشيف ' + formatBytes(blob.size) +
            ' عشان الصور والأغاني جواه. تنزّله كده؟')) {
        UI.toast('تمام، ما نزّلتش حاجة');
        return;
      }
      downloadBlob(blob, archiveFilename(range));
      UI.toast('الأرشيف نزل (' + formatBytes(blob.size) + ')، احفظه عندك وافتحه في أي وقت من غير نت');
    } catch (e) {
      UI.toast('الأرشيف ما نزلش، ممكن النت أو تسجيل الدخول خلص، جرّب تاني');
    } finally {
      btn.disabled = false;
      label.textContent = original;
    }
  }

  async function downloadBackup(btn) {
    const label = btn.querySelector('span') || btn;
    const original = label.textContent;
    btn.disabled = true;
    try {
      label.textContent = 'بجهّز النسخة...';
      UI.toast('بجهّز النسخة الاحتياطية الكاملة...');
      const data = await root.TolApi.backupEntries(S.state.entries);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      downloadBlob(blob, 'yaunis-backup-' + cairoToday() + '.json');
      UI.toast('النسخة نزلت (' + formatBytes(blob.size) + ')، فيها ' +
        UI.num(data.entries.length) + ' خانة من كل السنين');
    } catch (e) {
      UI.toast('النسخة ما نزلتش، جرّب تاني');
    } finally {
      btn.disabled = false;
      label.textContent = original;
    }
  }

  function wire() {
    if (state.wired) return;
    state.wired = true;
    const view = document.querySelector('#view-reports');
    if (!view) return;
    view.addEventListener('click', ev => {
      const typeBtn = ev.target.closest('[data-report-type]');
      if (typeBtn) {
        state.type = typeBtn.dataset.reportType;
        state.anchor = cairoToday();
        render();
        return;
      }
      const nav = ev.target.closest('[data-report-nav]');
      if (nav && !nav.disabled) {
        state.anchor = shiftAnchor(state.type, state.anchor, nav.dataset.reportNav === 'next' ? 1 : -1);
        render();
        return;
      }
      if (ev.target.closest('[data-report-print]')) { root.print(); return; }
      const archiveBtn = ev.target.closest('[data-archive-download]');
      if (archiveBtn && !archiveBtn.disabled) { downloadArchive(archiveBtn); return; }
      const backupBtn = ev.target.closest('[data-backup-download]');
      if (backupBtn && !backupBtn.disabled) { downloadBackup(backupBtn); return; }
      const top = ev.target.closest('[data-report-top]');
      if (top) {
        const range = periodRange(state.type, state.anchor);
        const s = reportStats(S.state.entries, range, cairoToday(), cfg.allowedUsers);
        const sel = selectedSet(range);
        Object.keys(sel).forEach(k => delete sel[k]);
        const n = top.dataset.reportTop === 'all' ? s.ranked.length : +top.dataset.reportTop;
        s.ranked.slice(0, n).forEach(d => { sel[d.date] = true; });
        render();
      }
    });
    view.addEventListener('change', ev => {
      const box = ev.target.closest('[data-report-pick]');
      if (!box) return;
      const sel = selectedSet(periodRange(state.type, state.anchor));
      if (box.checked) sel[box.dataset.reportPick] = true;
      else delete sel[box.dataset.reportPick];
      render();
    });
  }

  function show() { wire(); render(); }

  root.TolReports = Object.assign({}, pure, { show: show, render: render });
})(typeof window !== 'undefined' ? window : this);
