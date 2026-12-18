/* =========================================================
   ui.js — كل الرسم على الشاشة (DOM)
   ========================================================= */
window.TolUI = (function () {
  const cfg = window.TOL_CONFIG;
  const $ = sel => document.querySelector(sel);
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  /* ---------- أرقام وتواريخ بالعربي ---------- */
  const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const num = n => String(n).replace(/[0-9]/g, d => AR[+d]);
  const pad2 = n => (n < 10 ? '0' + n : '' + n);

  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtFull = s => {
    const d = parse(s);
    return DAYS[d.getDay()] + ' ' + num(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + num(d.getFullYear());
  };
  const fmtShort = s => {
    const d = parse(s);
    return num(d.getDate()) + ' ' + MONTHS[d.getMonth()];
  };
  /* الوقت اللي اتكتبت فيه الخانة: ساعة:دقيقة ص/م */
  const fmtTime = iso => {
    if (!iso) return '';
    const d = new Date(iso);
    let h = d.getHours();
    const m = d.getMinutes();
    const suffix = h < 12 ? 'ص' : 'م';
    h = h % 12; if (h === 0) h = 12;
    return num(h) + ':' + num(pad2(m)) + ' ' + suffix;
  };
  const fmtStamp = iso => fmtTime(iso) + ' · ' + fmtShort(new Date(iso).toISOString().slice(0, 10));

  /* ---------- وجوه المزاج ---------- */
  function face(v, cls) {
    const colors = { 1: '#CFC6BE', 2: '#E0C4B4', 3: '#E7CBA8', 4: '#DD9E88', 5: '#C4605F' };
    const mouths = {
      1: 'M11 22.4 q6 -5 12 0',
      2: 'M11.6 21.6 q5.4 -3 10.8 0',
      3: 'M11.6 21 h10.8',
      4: 'M11 19.8 q6 4.4 12 0',
      5: 'M10.4 19.2 q6.6 6.4 13.2 0'
    };
    return '<svg viewBox="0 0 34 34" class="' + (cls || 'mood__face') + '" aria-hidden="true">' +
      '<circle cx="17" cy="17" r="16" fill="' + (colors[v] || colors[3]) + '"/>' +
      '<circle cx="12.2" cy="13.6" r="1.75" fill="#3A2A26"/>' +
      '<circle cx="21.8" cy="13.6" r="1.75" fill="#3A2A26"/>' +
      '<path d="' + (mouths[v] || mouths[3]) + '" stroke="#3A2A26" stroke-width="1.9" fill="none" stroke-linecap="round"/>' +
      '</svg>';
  }

  const icon = (name, cls) => '<svg class="ic ' + (cls || '') + '"><use href="#i-' + (name || 'heart') + '"/></svg>';

  const avatar = (user, cls) =>
    '<span class="avatar ' + (cls || '') + '" data-user="' + user.id + '" title="' + user.name + '">' +
      icon(user.icon || 'heart', 'ic--avatar') +
    '</span>';

  const relLabel = id => (cfg.relations.find(r => r.id === id) || {}).label || '—';

  /* ---------- شاشة الدخول ---------- */
  function renderAllowList() {
    const ul = $('#allow-list');
    ul.innerHTML = '';
    cfg.allowedUsers.forEach(u => {
      const li = el('li');
      li.innerHTML = avatar(u, 'avatar--sm') +
        '<span>' + u.name + '</span>' +
        '<span class="who-mail">' + (u.email || 'هيضاف') + '</span>';
      ul.appendChild(li);
    });
  }

  /* ---------- كارت الخانة (قابل للكتابة) ---------- */
  function composerEditable(user, draft, entry) {
    const state = entry
      ? '<span class="chip chip--rose">هتتعدل · ' + fmtTime(entry.createdAt) + '</span>'
      : '<span class="chip chip--ghost">جديدة</span>';

    const moods = cfg.moods.map(m =>
      '<button type="button" class="mood' + (draft.mood === m.value ? ' is-on' : '') + '" data-act="mood" data-v="' + m.value + '">' +
        face(m.value) + '<span class="mood__label">' + m.label + '</span></button>').join('');

    const dots = [1, 2, 3, 4, 5].map(v =>
      '<button type="button" class="dot-btn' + (draft.achievement >= v ? ' is-on' : '') + '" data-act="ach" data-v="' + v + '"></button>').join('');

    const rels = cfg.relations.map(r =>
      '<button type="button" class="chip-opt' + (draft.relation === r.id ? ' is-on' : '') + '" data-act="rel" data-v="' + r.id + '">' + r.label + '</button>').join('');

    const icons = cfg.icons.map(n =>
      '<button type="button" class="icon-opt' + (draft.icon === n ? ' is-on' : '') + '" data-act="icon" data-v="' + n + '">' + icon(n) + '</button>').join('');

    const music = draft.music || {};
    const musicPreview = music.url
      ? (music.kind === 'file'
          ? '<audio class="audio" controls src="' + music.url + '"></audio>'
          : '<a class="music__link" href="' + music.url + '" target="_blank" rel="noopener">' + icon('music', 'ic--sm') + (music.title || music.url) + '</a>')
      : '';

    return '' +
    '<article class="card composer" data-user="' + user.id + '" data-editable="1">' +
      '<header class="card__head">' +
        '<div class="composer__who">' +
          avatar(user) +
          '<div><p class="composer__name">' + user.name + '</p>' +
          '<p class="card__sub">' + (entry ? 'خانته اتسجلت ' + fmtStamp(entry.createdAt) : 'لسه مكتبش النهاردة') + '</p></div>' +
        '</div>' + state +
      '</header>' +

      '<div class="field"><label class="field__label">المزاج</label><div class="moods">' + moods + '</div></div>' +

      '<div class="field field--row">' +
        '<div class="field__col"><label class="field__label">الإنجاز</label><div class="dots">' + dots + '</div></div>' +
        '<div class="field__col"><label class="field__label">حالة العلاقة</label><div class="chips">' + rels + '</div></div>' +
      '</div>' +

      '<div class="field">' +
        '<label class="field__label">نوت اليوم</label>' +
        '<textarea class="input input--area" rows="3" maxlength="' + cfg.limits.noteMax + '" data-field="note" ' +
          'placeholder="اكتب حاجة عن النهاردة…">' + (draft.note || '') + '</textarea>' +
        '<div class="field__count"><span data-field="note-count">' + num((draft.note || '').length) + '</span> حرف من ' + num(cfg.limits.noteMax) + '</div>' +
      '</div>' +

      '<div class="field"><label class="field__label">أيقونة اليوم</label><div class="icons">' + icons + '</div></div>' +

      '<div class="field">' +
        '<label class="field__label">صورة اليوم</label>' +
        '<div class="uploader">' +
          '<input type="file" accept="image/*" data-input="photo" hidden />' +
          (draft.photo
            ? '<div class="uploader__preview"><img src="' + draft.photo + '" alt="صورة اليوم" />' +
              '<button type="button" class="icon-btn icon-btn--onphoto" data-act="photo-clear">' + icon('close') + '</button></div>'
            : '<div class="uploader__empty" data-act="photo-pick">' + icon('camera', 'ic--lg') +
              '<span>ارفع صورة</span><small>JPG أو PNG · لحد ٥ ميجا</small></div>') +
        '</div>' +
      '</div>' +

      '<div class="field">' +
        '<label class="field__label">موسيقى اليوم</label>' +
        '<div class="music">' +
          '<div class="music__row">' +
            '<input class="input" data-field="musicLink" placeholder="حط لينك الأغنية (يوتيوب/سبوتيفاي)…" value="' + (music.kind === 'link' ? (music.url || '') : '') + '" />' +
            '<button type="button" class="icon-btn icon-btn--music" data-act="music-pick" title="ارفع ملف صوتي">' + icon('music') + '</button>' +
          '</div>' +
          '<input type="file" accept="audio/*" data-input="musicFile" hidden />' +
          musicPreview +
          (music.url ? '<button type="button" class="link-btn" data-act="music-clear">شيل الأغنية</button>' : '') +
        '</div>' +
      '</div>' +

      '<footer class="card__foot">' +
        '<div class="author-note">' + avatar(user, 'avatar--sm') + '<span>' + user.name + '</span></div>' +
        '<button type="button" class="btn btn--primary" data-act="save">' + icon('check') + '<span>احفظ خانتي</span></button>' +
      '</footer>' +
    '</article>';
  }

  /* ---------- كارت الخانة (قراءة فقط — بتاع الطرف التاني) ---------- */
  function composerReadonly(user, entry) {
    if (!entry) {
      return '<article class="card composer composer--empty" data-user="' + user.id + '">' +
        '<header class="card__head"><div class="composer__who">' + avatar(user) +
        '<div><p class="composer__name">' + user.name + '</p>' +
        '<p class="card__sub">خانته لسه فاضية النهاردة</p></div></div></header>' +
        '<div class="empty-state">' + icon('moon', 'ic--lg') + '<p>لسه مكتبش. لما يكتب، خانته هتظهر هنا.</p></div>' +
      '</article>';
    }
    const music = entry.music || {};
    return '<article class="card composer" data-user="' + user.id + '">' +
      '<header class="card__head"><div class="composer__who">' + avatar(user) +
        '<div><p class="composer__name">' + user.name + '</p>' +
        '<p class="card__sub">' + fmtStamp(entry.createdAt) + '</p></div></div>' +
        '<span class="chip chip--ghost">اتسجلت</span></header>' +
      '<div class="readonly">' +
        '<div class="readonly__mood">' + face(entry.mood) +
          '<div><b>' + (cfg.moods.find(m => m.value === entry.mood) || {}).label + '</b>' +
          '<span>' + relLabel(entry.relation) + ' · إنجاز ' + num(entry.achievement || 0) + '/٥</span></div>' +
          icon(entry.icon || 'heart', 'ic--lg') +
        '</div>' +
        (entry.photo ? '<div class="day-hero" style="margin:12px 0"><img src="' + entry.photo + '" alt="" /></div>' : '') +
        '<p class="day-note">' + (entry.note || '—') + '</p>' +
        (music.url ? (music.kind === 'file'
            ? '<audio class="audio" controls src="' + music.url + '"></audio>'
            : '<a class="music__link" href="' + music.url + '" target="_blank" rel="noopener">' + icon('music', 'ic--sm') + (music.title || music.url) + '</a>')
          : '') +
      '</div>' +
    '</article>';
  }

  /* ---------- الفيد ---------- */
  function feedCard(e, i) {
    const u = TolStore.userById(e.authorId);
    const music = e.music || {};
    return '<article class="feed-card" data-date="' + e.date + '" style="animation-delay:' + (i * 40) + 'ms">' +
      avatar(u, 'avatar--sm') +
      '<div class="feed-card__body">' +
        '<div class="feed-card__top">' +
          '<span class="feed-card__date">' + fmtShort(e.date) + ' · ' + fmtTime(e.createdAt) + '</span>' +
          '<span class="dot-mood" data-mood="' + e.mood + '"></span>' +
          (music.url ? icon('music', 'ic--sm') : '') +
        '</div>' +
        '<p class="feed-card__note">' + (e.note || '—') + '</p>' +
        '<div class="feed-card__meta">' + icon(e.icon || 'heart', 'ic--sm') + '<span>' + u.name + '</span>' +
          '<span>· ' + relLabel(e.relation) + '</span></div>' +
      '</div>' +
      (e.photo ? '<img class="feed-card__thumb" src="' + e.photo + '" alt="" />' : '') +
    '</article>';
  }

  function renderFeed(entries) {
    $('#feed').innerHTML = entries.slice(0, 8).map(feedCard).join('');
  }

  /* ---------- إحصائيات السنة ---------- */
  function renderStats(s) {
    const items = [
      { cls: 'stat--ink', label: 'أيام متسجلة', value: num(s.total), sub: 'من ' + num(365) + ' يوم في السنة' },
      { cls: 'stat--rose', label: 'أيام حلوة', value: num(s.good), sub: 'مزاج ٤ أو أكتر' },
      { cls: 'stat--gold', label: 'أيام وحشة', value: num(s.bad), sub: 'مزاج ٢ أو أقل' },
      { cls: 'stat--sage', label: 'أطول سلسلة', value: num(s.streak), sub: 'أيام ورا بعض' }
    ];
    $('#stats').innerHTML = items.map(it =>
      '<div class="stat ' + it.cls + '"><p class="stat__label">' + it.label + '</p>' +
      '<p class="stat__value">' + it.value + '</p><p class="stat__sub">' + it.sub + '</p></div>').join('');
  }

  function renderLine(s) {
    $('#chart-line').innerHTML = TolCharts.lineChart({
      labels: TolCharts.MONTHS_SHORT, yMax: 5,
      series: [
        { name: 'السعادة', color: '#C4605F', area: true, values: s.monthly.mood },
        { name: 'الإنجاز', color: '#C49A55', area: false, values: s.monthly.ach }
      ]
    });
  }

  function renderDonut(s) {
    const colors = ['var(--mood-1)', 'var(--mood-2)', 'var(--mood-3)', 'var(--mood-4)', 'var(--mood-5)'];
    const labels = ['وحش', 'مش حلو', 'عادي', 'حلو', 'مبسوط'];
    const d = TolCharts.donut({ values: s.dist, colors: colors, labels: labels, centerLabel: 'يوم' });
    $('#chart-donut').innerHTML = '<div class="donut-wrap">' + d.svg + '<div class="donut-legend">' +
      labels.map((l, i) => '<div class="donut-legend__row"><i class="swatch" style="background:' + colors[i] + '"></i>' +
        '<span>' + l + '</span><b>' + num(s.dist[i]) + '</b></div>').join('') + '</div></div>';
  }

  function renderBars(s) {
    $('#chart-bars').innerHTML = TolCharts.bars({ values: s.monthly.count, labels: TolCharts.MONTHS_SHORT });
  }

  function renderCalendar(year, s, onOpen) {
    const cal = $('#cal');
    cal.innerHTML = '';
    $('#cal-legend').innerHTML = ['وحش', 'مش حلو', 'عادي', 'حلو', 'مبسوط']
      .map((l, i) => '<span class="legend__item"><i class="swatch swatch--m' + (i + 1) + '"></i>' + l + '</span>').join('');

    for (let m = 0; m < 12; m++) {
      const box = el('div', 'cal-month');
      box.appendChild(el('p', 'cal-month__name', MONTHS[m]));
      const grid = el('div', 'cal-month__grid');
      const first = new Date(year, m, 1);
      const offset = (first.getDay() + 1) % 7;
      for (let i = 0; i < offset; i++) grid.appendChild(el('div', 'cal-day cal-day--empty'));
      const days = new Date(year, m + 1, 0).getDate();
      for (let d = 1; d <= days; d++) {
        const key = year + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
        const mood = s.dayAvgMood[key];
        const cell = el('button', 'cal-day');
        cell.type = 'button';
        cell.dataset.date = key;
        if (mood) {
          cell.dataset.mood = Math.max(1, Math.min(5, Math.round(mood)));
          cell.title = fmtShort(key) + ' · مزاج ' + num(Math.round(mood * 10) / 10);
        } else {
          cell.title = fmtShort(key) + ' · مفيش تسجيل';
          cell.style.opacity = '.55';
        }
        cell.addEventListener('click', () => onOpen(key));
        grid.appendChild(cell);
      }
      box.appendChild(grid);
      cal.appendChild(box);
    }
  }

  /* ---------- البحث: فلاتر + نتايج ---------- */
  function renderFilters(state) {
    const authors = [{ id: 'all', name: 'الكل' }].concat(cfg.allowedUsers);
    $('#filter-author').innerHTML = authors.map(a =>
      '<button type="button" class="chip-opt' + (state.author === a.id ? ' is-on' : '') + '" data-f="author" data-v="' + a.id + '">' +
      (a.id === 'all' ? 'الكل' : a.name) + '</button>').join('');

    const moods = [{ v: 0, l: 'أي مزاج' }].concat(cfg.moods.map(m => ({ v: m.value, l: m.label })));
    $('#filter-mood').innerHTML = moods.map(m =>
      '<button type="button" class="chip-opt' + (state.mood === m.v ? ' is-on' : '') + '" data-f="mood" data-v="' + m.v + '">' + m.l + '</button>').join('');

    const extras = [
      { k: 'photo', l: 'فيه صورة' },
      { k: 'music', l: 'فيه موسيقى' }
    ];
    $('#filter-extra').innerHTML = extras.map(x =>
      '<button type="button" class="chip-opt' + (state[x.k] ? ' is-on' : '') + '" data-f="' + x.k + '" data-v="1">' + x.l + '</button>').join('');
  }

  function renderResults(rows, total) {
    $('#search-count').textContent = num(rows.length) + ' خانة';
    if (!rows.length) {
      $('#results').innerHTML = '<div class="card empty-state">' + icon('spark', 'ic--lg') +
        '<p>مفيش حاجة مطابقة. جرّب كلمة تانية أو شيل الفلاتر.</p></div>';
      return;
    }
    $('#results').innerHTML = rows.slice(0, 60).map((e, i) => {
      const u = TolStore.userById(e.authorId);
      const music = e.music || {};
      return '<button type="button" class="result" data-date="' + e.date + '" style="animation-delay:' + (i * 30) + 'ms">' +
        '<div class="result__head">' +
          avatar(u, 'avatar--sm') +
          '<span class="result__date">' + fmtFull(e.date) + '</span>' +
          '<span class="result__time">' + fmtTime(e.createdAt) + '</span>' +
          '<span class="dot-mood" data-mood="' + e.mood + '"></span>' +
        '</div>' +
        '<p class="result__note">' + (e.note || '—') + '</p>' +
        '<div class="result__meta">' +
          '<span>' + relLabel(e.relation) + '</span>' +
          (music.url ? '<span>' + icon('music', 'ic--sm') + (music.title || 'أغنية') + '</span>' : '') +
          (e.photo ? '<span>' + icon('camera', 'ic--sm') + 'صورة</span>' : '') +
        '</div>' +
      '</button>';
    }).join('');
  }

  /* ---------- مودال اليوم ---------- */
  function openDay(date, entries) {
    const body = $('#modal-body');
    let html = '<p class="eyebrow">' + fmtFull(date) + '</p>';

    if (!entries.length) {
      html += '<h3 class="day-date">اليوم ده مش متسجل</h3>' +
        '<p class="day-note muted" style="margin-top:8px">مفيش خانة اتضافت في اليوم ده.</p>';
    }

    entries.forEach(e => {
      const u = TolStore.userById(e.authorId);
      const music = e.music || {};
      html +=
        '<div class="day-entry">' +
          '<div class="day-head">' + avatar(u, 'avatar--sm') + '<b>' + u.name + '</b>' +
            '<span class="day-head__time">' + fmtStamp(e.createdAt) + '</span></div>' +
          '<div class="day-facts">' +
            '<span class="fact">' + face(e.mood) + ' ' + ((cfg.moods.find(m => m.value === e.mood) || {}).label || '') + '</span>' +
            '<span class="fact">' + icon('chart') + ' إنجاز ' + num(e.achievement || 0) + '/٥</span>' +
            '<span class="fact">' + icon(e.icon || 'heart') + ' ' + relLabel(e.relation) + '</span>' +
          '</div>' +
          (e.photo ? '<div class="day-hero"><img src="' + e.photo + '" alt="" /></div>' : '') +
          '<p class="day-note">' + (e.note || '—') + '</p>' +
          (music.url ? (music.kind === 'file'
              ? '<audio class="audio" controls src="' + music.url + '"></audio>'
              : '<a class="music__link" href="' + music.url + '" target="_blank" rel="noopener">' + icon('music', 'ic--sm') + (music.title || music.url) + '</a>')
            : '') +
        '</div>';
    });

    body.innerHTML = html;
    $('#day-modal').hidden = false;
  }

  function closeModal() { $('#day-modal').hidden = true; }

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  return {
    $, el, num, fmtFull, fmtShort, fmtTime, fmtStamp, MONTHS, DAYS, face, icon, avatar, relLabel,
    renderAllowList, composerEditable, composerReadonly, renderFeed,
    renderStats, renderLine, renderDonut, renderBars, renderCalendar,
    renderFilters, renderResults, openDay, closeModal, toast
  };
})();
