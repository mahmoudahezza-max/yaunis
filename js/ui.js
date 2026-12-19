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


  /* ---------- مشغّل أغنية اللينك (مضمّن جوا الموقع) ---------- */
  const esc = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /* بيرجع {kind, src} لمشغّل مضمّن من دومينات معروفة بس، أو null */
  function musicEmbed(rawUrl) {
    let u;
    try { u = new URL(String(rawUrl || '').trim()); } catch (e) { return null; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const parts = u.pathname.split('/').filter(Boolean);

    /* يوتيوب */
    if (host === 'youtu.be' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      let id = '';
      if (host === 'youtu.be') id = parts[0] || '';
      else if (parts[0] === 'watch') id = u.searchParams.get('v') || '';
      else if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') id = parts[1] || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
        return { kind: 'youtube', src: 'https://www.youtube-nocookie.com/embed/' + id };
      }
      return null;
    }

    /* سبوتيفاي */
    if (host === 'open.spotify.com') {
      const i = parts.findIndex(x => ['track', 'album', 'playlist', 'episode', 'show'].includes(x));
      if (i >= 0 && /^[A-Za-z0-9]{10,30}$/.test(parts[i + 1] || '')) {
        return { kind: 'spotify', src: 'https://open.spotify.com/embed/' + parts[i] + '/' + parts[i + 1] };
      }
      return null;
    }

    /* ساوندكلاود */
    if (host === 'soundcloud.com' || host === 'm.soundcloud.com') {
      const safe = parts.length >= 2 && parts.every(x => /^[A-Za-z0-9._~-]+$/.test(x));
      if (safe) {
        const canonical = 'https://soundcloud.com/' + parts.join('/');
        return { kind: 'soundcloud', src: 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(canonical) + '&color=%23C4605F&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=false' };
      }
      return null;
    }

    /* لينك صوت مباشر */
    if (/\.(mp3|m4a|ogg|wav)$/i.test(u.pathname)) {
      return { kind: 'audio', src: u.href };
    }
    return null;
  }

  /* عرض الموسيقى في أي مكان: ملف مرفوع، أو مشغّل مضمّن، أو رابط خارجي أخير.
     opts.autoplay: الكارت لسه مفتوح بدوسة، فنشغّل الأغنية على طول. */
  function musicPlayer(music, opts) {
    if (!music || !music.url) return '';
    const autoplay = !!(opts && opts.autoplay);
    const displayTitle = TolStore.musicDisplayTitle(music);
    const title = esc(displayTitle);
    const head = '<p class="music__title">' + icon('music', 'ic--sm') + title + '</p>';
    if (music.kind === 'file') {
      return head + '<audio class="audio" controls preload="' + (autoplay ? 'auto' : 'metadata') + '"' +
        (autoplay ? ' data-autoplay="1"' : '') + ' src="' + esc(music.url) + '"></audio>';
    }
    const emb = musicEmbed(music.url);
    if (!emb) {
      let href = '#';
      try { const u = new URL(String(music.url).trim()); if (u.protocol === 'https:' || u.protocol === 'http:') href = u.href; } catch (e) {}
      return '<a class="music__link" href="' + esc(href) + '" target="_blank" rel="noopener">' +
        icon('music', 'ic--sm') + title + '</a>';
    }
    if (emb.kind === 'audio') {
      return head + '<audio class="audio" controls preload="' + (autoplay ? 'auto' : 'none') + '"' +
        (autoplay ? ' data-autoplay="1"' : '') + ' src="' + esc(emb.src) + '"></audio>';
    }
    let src = emb.src;
    if (autoplay) {
      if (emb.kind === 'youtube') src += (src.indexOf('?') >= 0 ? '&' : '?') + 'autoplay=1&rel=0';
      else if (emb.kind === 'spotify') src += (src.indexOf('?') >= 0 ? '&' : '?') + 'autoplay=1';
      else if (emb.kind === 'soundcloud') src = src.replace('auto_play=false', 'auto_play=true');
    }
    return head +
      '<div class="music__embed music__embed--' + emb.kind + '">' +
        '<iframe src="' + esc(src) + '" title="' + title + '"' + (autoplay ? '' : ' loading="lazy"') + ' ' +
        'allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowfullscreen ' +
        'referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
      '</div>';
  }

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

  /* مقطع أغنية من بحث المكتبة المجانية (لينك صوت مباشر) */
  const isSongPreview = url => /audio-ssl\.itunes\.apple\.com|\.mzstatic\.com/i.test(String(url || ''));

  /* نتايج بحث الأغاني جوا خانة الموسيقى */
  function songSearchBlock(ss) {
    ss = ss || {};
    let body = '';
    if (ss.status === 'loading') body = '<p class="song-search__msg">بيدوّر على الأغنية…</p>';
    else if (ss.status === 'error') body = '<p class="song-search__msg">البحث ما اشتغلش، اتأكد من النت وجرّب تاني.</p>';
    else if (ss.status === 'empty') body = '<p class="song-search__msg">مفيش نتيجة للاسم ده، جرّب اسم الأغنية أو المغني بشكل تاني.</p>';
    else if (ss.results && ss.results.length) {
      body = '<div class="song-results">' + ss.results.map((r, i) =>
        '<div class="song-result">' +
          (r.artwork ? '<img class="song-result__cover" src="' + esc(r.artwork) + '" alt="" loading="lazy" />'
                     : '<span class="song-result__cover song-result__cover--empty">' + icon('music') + '</span>') +
          '<span class="song-result__body"><b>' + esc(r.title) + '</b><small>' + esc(r.artist) + '</small></span>' +
          '<button type="button" class="chip-opt song-result__btn" data-act="song-preview" data-i="' + i + '">' +
            (ss.playing === i ? 'وقّف' : 'اسمع') + '</button>' +
          '<button type="button" class="chip-opt song-result__btn song-result__pick" data-act="song-pick" data-i="' + i + '">اختارها</button>' +
        '</div>').join('') + '</div>' +
        '<p class="song-search__msg">اللي بيتحط في الخانة مقطع حوالي ٣٠ ثانية من الأغنية.</p>';
    }
    return '<div class="song-search">' +
      '<div class="music__row">' +
        '<input class="input" data-field="songQuery" placeholder="دوّر على أغنية أو مغني…" value="' + esc(ss.q || '') + '" />' +
        '<button type="button" class="chip-opt song-search__go" data-act="song-search">دوّر</button>' +
      '</div>' + body +
    '</div>';
  }

  /* ---------- كارت الخانة (قابل للكتابة) ---------- */
  function composerEditable(user, draft, entry, songSearch) {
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
    const musicPreview = musicPlayer(music);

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
        '<div class="paste-box" data-act="paste-focus" contenteditable="true" tabindex="0" role="textbox" ' +
          'aria-label="الصق صورة هنا" spellcheck="false">' +
          icon('camera', 'paste-box__ic') +
          '<span class="paste-box__text"><b>أو الصق صورة هنا</b>' +
          '<small>انسخ صورة من أي شات أو مكان والصقها هنا بـ Ctrl+V، وعلى الموبايل اضغط هنا مطوّلاً واختار «لصق»</small></span>' +
        '</div>' +
        '<button type="button" class="link-btn paste-btn" data-act="paste-clipboard">الصق من الحافظة على طول</button>' +
      '</div>' +

      /* موسيقى اليوم جوا الكارت نفسه، بعد الصورة على طول: بحث الأول، وبعده اللينك والرفع */
      '<div class="field field--music">' +
        '<div class="music-panel">' +
          '<div class="music-panel__head">' +
            '<span class="music-panel__ic">' + icon('music') + '</span>' +
            '<span class="music-panel__titles"><b>موسيقى اليوم</b>' +
            '<small>دوّر على أغنية وحطها في كارتك، هتشتغل أول ما الكارت يتفتح</small></span>' +
          '</div>' +
          '<div class="music">' +
            songSearchBlock(songSearch) +
            '<p class="music-panel__or">أو حط لينك الأغنية، أو ارفع ملف صوتي من عندك</p>' +
            '<div class="music__row">' +
              '<input class="input" data-field="musicLink" placeholder="حط لينك الأغنية (يوتيوب/سبوتيفاي)…" value="' + (music.kind === 'link' && !isSongPreview(music.url) ? (music.url || '') : '') + '" />' +
              '<button type="button" class="icon-btn icon-btn--music" data-act="music-pick" title="ارفع ملف صوتي">' + icon('music') + '</button>' +
            '</div>' +
            '<input type="file" accept="audio/*" data-input="musicFile" hidden />' +
            musicPreview +
            (music.url ? '<button type="button" class="link-btn" data-act="music-clear">شيل الأغنية</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="field"><label class="field__label">أيقونة اليوم</label><div class="icons">' + icons + '</div></div>' +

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
        (entry.photo ? '<div class="day-hero" style="margin:12px 0">' + mediaTag(entry.photo, '', true) + '</div>' : '') +
        '<p class="day-note">' + (entry.note || '—') + '</p>' +
        musicPlayer(music) +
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

  /* ---------- أرشيف السنين ---------- */
  function renderArchive(years, openYear) {
    const box = $('#archive-folders');
    if (!box) return;
    box.innerHTML = years.map(y => {
      const open = y.year === openYear;
      const avg = y.entries ? 'متوسط المزاج ' + num((Math.round(y.avgMood * 10) / 10).toFixed(1)) : 'لسه فاضية';
      return '<button type="button" class="folder' + (open ? ' is-open' : '') + '" data-year="' + y.year + '" aria-pressed="' + open + '">' +
        '<span class="folder__tab"></span>' +
        '<span class="folder__head">' + icon('folder', 'folder__ic') +
          '<span class="folder__year">' + num(y.year) + '</span>' +
          (y.current ? '<span class="folder__chip">السنة دي</span>' : '') +
          (open ? '<span class="folder__chip folder__chip--open">مفتوحة دلوقتي</span>' : '') +
        '</span>' +
        '<span class="folder__meta">' + num(y.days) + ' يوم متسجل · ' + num(y.entries) + ' خانة</span>' +
        '<span class="folder__meta">' + avg + '</span>' +
      '</button>';
    }).join('');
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

    /* فلاتر التاريخ: يوم معين + سنة + شهر */
    const dayInput = $('#filter-day');
    if (dayInput.value !== (state.date || '')) dayInput.value = state.date || '';
    dayInput.classList.toggle('is-on', !!state.date);

    const years = TolStore.archiveYears().map(a => a.year);
    const yearSel = $('#filter-year');
    yearSel.innerHTML = '<option value="0">كل السنين</option>' + years.map(y =>
      '<option value="' + y + '">' + num(y) + '</option>').join('');
    yearSel.value = String(state.year || 0);
    yearSel.classList.toggle('is-on', !!state.year);

    const monthSel = $('#filter-month');
    monthSel.innerHTML = '<option value="0">كل الشهور</option>' + MONTHS.map((m, i) =>
      '<option value="' + (i + 1) + '">' + m + '</option>').join('');
    monthSel.value = String(state.month || 0);
    monthSel.classList.toggle('is-on', !!state.month);

    $('#filter-date-clear').hidden = !(state.date || state.year || state.month);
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
          (music.url ? '<span>' + icon('music', 'ic--sm') + esc(TolStore.musicDisplayTitle(music)) + '</span>' : '') +
          (e.photo ? '<span>' + icon('camera', 'ic--sm') + 'صورة</span>' : '') +
        '</div>' +
      '</button>';
    }).join('');
  }

  /* ---------- مكتبة الصور والموسيقى ---------- */
  const isVideoPhoto = photo => TolStore.isVideoPhoto(photo);

  /* صورة أو فيديو حسب نوع الملف */
  function mediaTag(photo, cls, controls) {
    if (isVideoPhoto(photo)) {
      return '<video class="' + (cls || '') + '" src="' + esc(photo) + '" playsinline preload="metadata"' +
        (controls ? ' controls' : ' muted') + '></video>';
    }
    return '<img class="' + (cls || '') + '" src="' + esc(photo) + '" alt="" loading="lazy" />';
  }

  /* فلاتر المكتبة: شخص + سنة (البحث النصي في الـ HTML) */
  function renderLibraryFilters(kind, state) {
    const authors = [{ id: 'all', name: 'الكل' }].concat(cfg.allowedUsers);
    $('#' + kind + '-filter-author').innerHTML = authors.map(a =>
      '<button type="button" class="chip-opt' + (state.author === a.id ? ' is-on' : '') +
      '" data-lib-author="' + a.id + '">' + a.name + '</button>').join('');

    const years = TolStore.archiveYears().map(a => a.year);
    const yearSel = $('#' + kind + '-filter-year');
    yearSel.innerHTML = '<option value="0">كل السنين</option>' + years.map(y =>
      '<option value="' + y + '">' + num(y) + '</option>').join('');
    yearSel.value = String(state.year || 0);
    yearSel.classList.toggle('is-on', !!state.year);
  }

  function renderPhotoLibrary(items, total) {
    $('#photos-count').textContent = num(items.length) + ' صورة وفيديو';
    if (!items.length) {
      $('#photos-grid').innerHTML = '<div class="card empty-state library-empty">' + icon('camera', 'ic--lg') +
        '<p>' + (total ? 'مفيش صورة مطابقة. جرّب كلمة أو تاريخ تاني.' : 'لسه مفيش صور مرفوعة. أول صورة هتتحط في خانة هتظهر هنا.') + '</p></div>';
      return;
    }
    $('#photos-grid').innerHTML = items.map((it, i) => {
      const u = TolStore.userById(it.authorId);
      return '<button type="button" class="library-item" data-date="' + it.date + '" ' +
        'style="animation-delay:' + (Math.min(i, 20) * 30) + 'ms" ' +
        'title="' + esc(fmtFull(it.date)) + '">' +
        '<span class="library-item__media">' + mediaTag(it.photo, 'library-item__thumb') +
          (it.isVideo ? '<span class="library-item__badge">' + icon('spark', 'ic--sm') + 'فيديو</span>' : '') +
        '</span>' +
        '<span class="library-item__meta">' + avatar(u, 'avatar--sm') +
          '<span class="library-item__text"><b>' + fmtFull(it.date) + '</b>' +
          '<small>' + esc(u.name) + (it.note ? ' · ' + esc(it.note) : '') + '</small></span>' +
        '</span>' +
      '</button>';
    }).join('');
  }

  function renderMusicLibrary(items, total) {
    $('#music-count').textContent = items.length === total
      ? num(items.length) + ' أغنية'
      : num(items.length) + ' من ' + num(total) + ' أغنية';
    if (!items.length) {
      $('#music-list').innerHTML = '<div class="card empty-state library-empty">' + icon('music', 'ic--lg') +
        '<p>' + (total ? 'مفيش أغنية مطابقة. جرّب كلمة أو تاريخ تاني.' : 'لسه مفيش موسيقى مرفوعة. أول أغنية هتتحط في خانة هتظهر هنا.') + '</p></div>';
      return;
    }
    $('#music-list').innerHTML = items.map((it, i) => {
      const u = TolStore.userById(it.authorId);
      return '<button type="button" class="library-song" data-date="' + it.date + '" data-music-url="' + esc(it.url || '') + '" ' +
        'style="animation-delay:' + (Math.min(i, 20) * 30) + 'ms" ' +
        'title="' + esc(it.fullTitle || it.title) + ' · ' + esc(fmtFull(it.date)) + '">' +
        '<span class="library-song__ic">' + icon('music') + '</span>' +
        '<span class="library-song__body">' +
          '<b class="library-song__title">' + esc(it.title) + '</b>' +
          '<span class="library-song__meta">' +
            (it.artist ? '<span class="library-song__artist">' + esc(it.artist) + '</span><span aria-hidden="true">·</span>' : '') +
            '<span>' + esc(u.name) + '</span><span aria-hidden="true">·</span>' +
            '<span>' + fmtFull(it.date) + '</span>' +
            (it.source ? '<span class="library-song__source">' + esc(it.source) + '</span>' : '') +
          '</span>' +
          (it.note ? '<span class="library-song__note">' + esc(it.note) + '</span>' : '') +
        '</span>' +
        '<span class="library-song__open" aria-hidden="true">' + icon('arrow', 'ic--sm') + '</span>' +
      '</button>';
    }).join('');
    /* أغاني يوتيوب/سبوتيفاي القديمة من غير اسم: هات الاسم الحقيقي وبدّله في مكانه */
    items.forEach(it => {
      if (!TolStore.needsRealMusicTitle({ url: it.url })) return;
      TolStore.resolveMusicTitle({ url: it.url }).then(title => {
        if (!title || title === it.title) return;
        document.querySelectorAll('.library-song').forEach(card => {
          if (card.getAttribute('data-music-url') !== it.url) return;
          const el = card.querySelector('.library-song__title');
          if (el) el.textContent = title;
          card.setAttribute('title', title + ' · ' + fmtFull(it.date));
        });
      }).catch(() => {});
    });
  }

  /* ---------- مودال اليوم ---------- */
  /* opts.autoplay افتراضياً شغال لأن الفتح بييجي من دوسة؛
     بنقفله بس لو الكارت اتفتح من تحميل الصفحة على طول */
  function openDay(date, entries, opts) {
    const autoplay = !opts || opts.autoplay !== false;
    let autoplayUsed = false;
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
          (e.photo ? '<div class="day-hero">' + mediaTag(e.photo, '', true) + '</div>' : '') +
          '<p class="day-note">' + (e.note || '—') + '</p>' +
          musicPlayer(music, { autoplay: autoplay && !autoplayUsed && !!(music && music.url) }) +
        '</div>';
      if (music && music.url) autoplayUsed = true;
    });

    body.innerHTML = html;
    $('#day-modal').hidden = false;

    /* أغنية واحدة بس في المرة: أي صوت يشتغل يوقف الباقي */
    const audios = Array.prototype.slice.call(body.querySelectorAll('audio'));
    audios.forEach(a => a.addEventListener('play', () => {
      audios.forEach(other => { if (other !== a && !other.paused) other.pause(); });
    }));

    /* تشغيل تلقائي لأول أغنية في الكارت، ولو المتصفح منعها الكنترولز موجودة */
    if (autoplay) {
      const first = body.querySelector('audio[data-autoplay="1"]');
      if (first) {
        const p = first.play();
        if (p && p.catch) p.catch(() => {});
      }
    }
  }

  function closeModal() {
    const body = $('#modal-body');
    if (body) {
      body.querySelectorAll('audio, video').forEach(m => { try { m.pause(); } catch (e) {} });
      body.innerHTML = '';
    }
    $('#day-modal').hidden = true;
  }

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
    renderArchive, renderStats, renderLine, renderDonut, renderBars, renderCalendar,
    renderFilters, renderResults, openDay, closeModal, toast, musicEmbed, musicPlayer,
    renderLibraryFilters, renderPhotoLibrary, renderMusicLibrary,
    esc, mediaTag
  };
})();
