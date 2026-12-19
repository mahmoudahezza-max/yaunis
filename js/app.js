/* =========================================================
   app.js — نقطة التشغيل: بيربط الحالة بالشاشات
   ========================================================= */
(function () {
  const cfg = window.TOL_CONFIG;
  const S = window.TolStore;
  const UI = window.TolUI;
  const $ = UI.$;

  /* معاملات في الرابط (للمعاينة والسكرين شوتس)
     ?view=today|search|year|login|day&date=2026-12-18&anim=0  */
  const params = new URLSearchParams(location.search);
  const forcedView = params.get('view');
  const forcedDate = params.get('date');

  const todayISO = () => S.iso(new Date());

  /* بحث وفلاتر */
  const search = { q: '', author: 'all', mood: 0, photo: false, music: false, date: '', year: 0, month: 0 };

  /* مكتبة الصور والموسيقى */
  const library = {
    photos: { q: '', author: 'all', year: 0 },
    music: { q: '', author: 'all', year: 0 }
  };

  /* بحث الأغاني المجاني (iTunes Search API، من غير مفتاح) */
  const songSearch = { q: '', results: [], status: '', playing: -1 };
  let previewAudio = null;
  function stopPreview() {
    if (previewAudio) { previewAudio.pause(); previewAudio = null; }
    songSearch.playing = -1;
  }
  /* تحويل رد البحث لنتايج بسيطة، ونتجاهل أي نتيجة من غير مقطع صوتي */
  function parseSongResults(data) {
    const rows = (data && Array.isArray(data.results)) ? data.results : [];
    return rows.filter(r => r && r.previewUrl && r.trackName).map(r => ({
      title: String(r.trackName),
      artist: String(r.artistName || ''),
      artwork: String(r.artworkUrl100 || ''),
      previewUrl: String(r.previewUrl)
    }));
  }
  async function searchSongs(userId) {
    const q = songSearch.q.trim();
    if (!q) { UI.toast('اكتب اسم الأغنية أو المغني الأول'); return; }
    stopPreview();
    songSearch.status = 'loading'; songSearch.results = [];
    renderToday();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const url = 'https://itunes.apple.com/search?term=' + encodeURIComponent(q) +
        '&media=music&entity=song&limit=50&country=EG';
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('bad_status');
      songSearch.results = S.rankSongResults(q, parseSongResults(await res.json()));
      songSearch.status = songSearch.results.length ? 'done' : 'empty';
    } catch (err) {
      songSearch.results = [];
      songSearch.status = 'error';
    }
    renderToday();
    const input = document.querySelector('.composer[data-user="' + userId + '"] [data-field="songQuery"]');
    if (input) input.focus();
  }

  function emptyDraft() {
    return { mood: 0, achievement: 0, relation: '', note: '', icon: '', photo: null, music: { kind: 'link', url: '', title: '' } };
  }
  function draftFor(userId) {
    if (!S.state.drafts[userId]) S.state.drafts[userId] = emptyDraft();
    return S.state.drafts[userId];
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 5) return 'سهران يا';
    if (h < 12) return 'صباح الخير يا';
    if (h < 17) return 'نهارك سعيد يا';
    return 'مساء الخير يا';
  }

  function dayOfYear(d) {
    const start = new Date(d.getFullYear(), 0, 0);
    return Math.floor((d - start) / 86400000);
  }

  /* ===================== الشاشات ===================== */
  function showLogin() { $('#screen-login').hidden = false; $('#screen-denied').hidden = true; $('#app-shell').hidden = true; }
  function showDenied() { $('#screen-login').hidden = true; $('#screen-denied').hidden = false; $('#app-shell').hidden = true; }
  function showApp() { $('#screen-login').hidden = true; $('#screen-denied').hidden = true; $('#app-shell').hidden = false; }

  function setView(view) {
    stopPreview();
    S.state.view = view;
    $('#view-today').hidden = view !== 'today';
    $('#view-search').hidden = view !== 'search';
    $('#view-photos').hidden = view !== 'photos';
    $('#view-music').hidden = view !== 'music';
    $('#view-year').hidden = view !== 'year';
    $('#view-reports').hidden = view !== 'reports';
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('is-active', t.dataset.view === view));
    document.querySelectorAll('.tabbar__btn').forEach(t => t.classList.toggle('is-active', t.dataset.view === view));
    if (view === 'year') renderYear();
    if (view === 'search') renderSearch();
    if (view === 'photos' || view === 'music') renderLibrary(view);
    if (view === 'reports') window.TolReports.show();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ===================== اليوم ===================== */
  function renderToday() {
    const me = S.state.user;
    const date = todayISO();
    const d = new Date();
    const s = S.stats(cfg.year);

    $('#today-greet').textContent = greeting() + ' ' + me.name;
    $('#today-date').textContent = UI.fmtFull(date);
    $('#today-doy').textContent = 'يوم ' + UI.num(dayOfYear(d)) + ' في السنة';
    $('#today-count').textContent = UI.num(Object.keys(s.dayAvgMood).length) + ' يوم متسجل';

    $('#who-name').textContent = me.name;
    $('#who-sub').textContent = UI.num(cfg.year);
    ['#who-avatar'].forEach(sel => {
      const n = $(sel);
      n.dataset.user = me.id;
      n.title = me.name;
      n.innerHTML = UI.icon(me.icon || 'heart', 'ic--avatar');
    });

    /* خانتين: خانتي (قابلة للكتابة) وخانة الطرف التاني (قراءة) */
    const html = cfg.allowedUsers.map(u => {
      const entry = S.state.entries.find(e => e.date === date && e.authorId === u.id);
      if (u.id === me.id) {
        const draft = draftFor(u.id);
        if (entry) {
          draft.mood = entry.mood;
          draft.achievement = entry.achievement || 0;
          draft.relation = entry.relation || '';
          draft.note = entry.note || '';
          draft.icon = entry.icon || '';
          draft.photo = entry.photo || null;
          draft.music = entry.music || { kind: 'link', url: '', title: '' };
        }
        return UI.composerEditable(u, draft, entry, songSearch);
      }
      return UI.composerReadonly(u, entry);
    }).join('');
    $('#composers').innerHTML = html;

    UI.renderFeed(S.sortedDesc());
  }

  /* أحداث الخانات (delegation) */
  function composerOf(node) { return node.closest('.composer'); }
  function isEditable(card) { return card && card.dataset.editable === '1'; }

  function onComposerClick(ev) {
    const card = composerOf(ev.target);
    if (!isEditable(card)) return;
    const user = card.dataset.user;
    const draft = draftFor(user);
    const act = ev.target.closest('[data-act]');
    if (!act) return;
    const a = act.dataset.act;

    if (a === 'mood') { draft.mood = +act.dataset.v; renderToday(); }
    else if (a === 'ach') { draft.achievement = +act.dataset.v; renderToday(); }
    else if (a === 'rel') { draft.relation = act.dataset.v; renderToday(); }
    else if (a === 'icon') { draft.icon = act.dataset.v; renderToday(); }
    else if (a === 'photo-pick') { card.querySelector('[data-input="photo"]').click(); }
    else if (a === 'photo-clear') { draft.photo = null; renderToday(); }
    else if (a === 'paste-focus') { act.focus(); }
    else if (a === 'paste-clipboard') { pasteFromClipboard(user); }
    else if (a === 'music-pick') { card.querySelector('[data-input="musicFile"]').click(); }
    else if (a === 'music-clear') { stopPreview(); draft.music = { kind: 'link', url: '', title: '' }; renderToday(); }
    else if (a === 'song-search') { searchSongs(user); }
    else if (a === 'song-preview') {
      const i = +act.dataset.i;
      const r = songSearch.results[i];
      if (!r) return;
      if (songSearch.playing === i) { stopPreview(); renderToday(); return; }
      stopPreview();
      previewAudio = new Audio(r.previewUrl);
      songSearch.playing = i;
      previewAudio.addEventListener('ended', () => { stopPreview(); renderToday(); });
      previewAudio.play().catch(() => { stopPreview(); UI.toast('المقطع ما اشتغلش، جرّب تاني'); renderToday(); });
      renderToday();
    }
    else if (a === 'song-pick') {
      const r = songSearch.results[+act.dataset.i];
      if (!r) return;
      stopPreview();
      draft.music = { kind: 'link', url: r.previewUrl, title: (r.title + (r.artist ? ' - ' + r.artist : '')).slice(0, 200) };
      renderToday();
      UI.toast('اخترت «' + r.title + '»، احفظ خانتك لما تخلص');
    }
    else if (a === 'save') { saveEntry(user); }
  }

  function onComposerInput(ev) {
    const card = composerOf(ev.target);
    if (!isEditable(card)) return;
    const draft = draftFor(card.dataset.user);
    const field = ev.target.dataset.field;

    if (field === 'note') {
      draft.note = ev.target.value;
      const c = card.querySelector('[data-field="note-count"]');
      if (c) c.textContent = UI.num(ev.target.value.length);
    } else if (field === 'songQuery') {
      songSearch.q = ev.target.value;
    } else if (field === 'musicLink') {
      const v = ev.target.value.trim();
      draft.music = v ? { kind: 'link', url: v, title: musicTitle(v) } : { kind: 'link', url: '', title: '' };
    }
  }

  /* اسم الأغنية من اللينك بنفس اشتقاق العرض، عشان ما يتحفظش اسم موقع */
  function musicTitle(url) {
    return S.musicDisplayTitle({ kind: 'link', url: url, title: '' });
  }

  /* فتح كارت اليوم بدوسة: نوقف مقطع البحث الأول، والأغنية تشتغل على طول */
  function openDayCard(date) {
    stopPreview();
    UI.openDay(date, S.byDate(date));
  }

  function onComposerChange(ev) {
    const card = composerOf(ev.target);
    if (!isEditable(card)) return;
    const draft = draftFor(card.dataset.user);
    const input = ev.target.dataset.input;
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;

    if (input === 'photo') handlePhotoFile(file, card.dataset.user);
    if (input === 'musicFile') {
      if (file.size > cfg.limits.musicMaxBytes) { UI.toast('الملف الصوتي أكبر من ٨ ميجا — حط لينك بداله'); return; }
      readFile(file, url => {
        draft.music = { kind: 'file', url: url, title: file.name };
        renderToday();
      });
    }
  }

  function readFile(file, cb) {
    const reader = new FileReader();
    reader.onload = () => cb(reader.result);
    reader.readAsDataURL(file);
  }

  /* نفس خط رفع الصورة: فحص الحجم، قراءة، معاينة في الخانة */
  function handlePhotoFile(file, userId) {
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) { UI.toast('اللي اتلصق ده مش صورة'); return; }
    if (file.size > cfg.limits.photoMaxBytes) { UI.toast('الصورة أكبر من ٥ ميجا'); return; }
    const draft = draftFor(userId);
    readFile(file, url => {
      draft.photo = url;
      renderToday();
      UI.toast('الصورة اتحطت في خانتك، احفظ لما تخلص');
    });
  }

  /* لصق صورة في صندوق اللصق (Ctrl+V أو لصق من الموبايل) */
  function onComposerPaste(ev) {
    const box = ev.target.closest && ev.target.closest('.paste-box');
    if (!box) return;
    const card = composerOf(ev.target);
    if (!isEditable(card)) return;
    const items = (ev.clipboardData && ev.clipboardData.items) || [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf('image/') === 0) {
        ev.preventDefault();
        handlePhotoFile(items[i].getAsFile(), card.dataset.user);
        return;
      }
    }
    ev.preventDefault();
    UI.toast('مفيش صورة في اللي نسخته، انسخ صورة والصقها هنا');
  }

  /* زرار اللصق المباشر من الحافظة، لو المتصفح بيسمح */
  async function pasteFromClipboard(userId) {
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('unsupported');
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find(t => t.indexOf('image/') === 0);
        if (type) { handlePhotoFile(await item.getType(type), userId); return; }
      }
      UI.toast('مفيش صورة منسوخة دلوقتي، انسخ صورة الأول');
    } catch (err) {
      UI.toast('المتصفح مش سامح باللصق المباشر، اضغط في الصندوق والصق بـ Ctrl+V أو مطوّلاً');
      const box = document.querySelector('.composer[data-user="' + userId + '"] .paste-box');
      if (box) box.focus();
    }
  }

  async function saveEntry(userId) {
    const draft = draftFor(userId);
    if (!draft.mood) { UI.toast('اختار المزاج الأول'); return; }
    const btn = document.querySelector('.composer[data-user="' + userId + '"] [data-act="save"]');
    if (btn) btn.disabled = true;
    try {
      await S.save({
        date: todayISO(),
        authorId: userId,
        mood: draft.mood,
        achievement: draft.achievement || draft.mood,
        relation: draft.relation || 'tamam',
        note: (draft.note || '').trim(),
        icon: draft.icon || 'heart',
        photo: draft.photo,
        music: draft.music && draft.music.url ? draft.music : null,
        createdAt: new Date().toISOString()
      });
      UI.toast('خانتك اتسجلت — تمام!');
      renderToday();
    } catch (err) {
      UI.toast(err.message === 'not_allowed'
        ? 'الحساب ده مش مسموح'
        : 'حصلت مشكلة في الحفظ، جرّب تاني');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ===================== البحث ===================== */
  function filteredRows() {
    return S.filterEntries(S.sortedDesc(), search);
  }

  function renderSearch() {
    UI.renderFilters(search);
    UI.renderResults(filteredRows(), S.state.entries.length);
  }

  /* ===================== مكتبة الصور والموسيقى ===================== */
  function renderLibrary(kind) {
    const all = S.libraryItems(kind);
    UI.renderLibraryFilters(kind, library[kind]);
    const items = S.filterLibrary(all, library[kind]);
    if (kind === 'photos') UI.renderPhotoLibrary(items, all.length);
    else UI.renderMusicLibrary(items, all.length);
  }

  /* ===================== السنة ===================== */
  function renderYear() {
    const year = S.state.year;
    $('#year-label').textContent = UI.num(year);
    UI.renderArchive(S.archiveYears(), year);
    const s = S.stats(year);
    UI.renderStats(s);
    UI.renderLine(s);
    UI.renderDonut(s);
    UI.renderBars(s);
    UI.renderCalendar(year, s, date => openDayCard(date));
  }

  /* ===================== الدخول ===================== */
  async function signIn(user) {
    await window.TolApi.setSession(user);
    S.state.user = user;
    S.state.entries = await window.TolApi.listEntries();
    showApp();
    renderToday();
    setView('today');
  }

  async function onGoogle() {
    const btn = $('#btn-google');
    btn.disabled = true;
    btn.querySelector('span').textContent = 'بيدخل…';
    try {
      /* دخول جوجل الحقيقي، والسيرفر بيتأكد من الـ whitelist */
      const user = await window.TolApi.signInGoogle();
      await signIn(user);
      UI.toast('أهلًا يا ' + user.name);
    } catch (err) {
      if (err.message === 'not_allowed') showDenied();
      else if (err.message !== 'google_cancelled') UI.toast('الدخول مكملش، جرّب تاني');
    } finally {
      btn.disabled = false;
      btn.querySelector('span').textContent = 'الدخول بحساب جوجل';
    }
  }

  async function onLogout() {
    stopPreview();
    await window.TolApi.clearSession();
    S.state.user = null;
    S.state.drafts = {};
    showLogin();
  }

  /* ===================== الربط ===================== */
  function wire() {
    $('#btn-google').addEventListener('click', onGoogle);
    $('#btn-logout').addEventListener('click', onLogout);
    $('#btn-denied-logout').addEventListener('click', onLogout);

    document.querySelectorAll('[data-view]').forEach(t => {
      t.addEventListener('click', () => setView(t.dataset.view));
    });

    const comp = $('#composers');
    comp.addEventListener('click', onComposerClick);
    comp.addEventListener('input', onComposerInput);
    comp.addEventListener('change', onComposerChange);
    comp.addEventListener('paste', onComposerPaste);
    /* صندوق اللصق للصق بس، مش للكتابة */
    comp.addEventListener('keydown', ev => {
      if (ev.target.dataset && ev.target.dataset.field === 'songQuery' && ev.key === 'Enter') {
        ev.preventDefault();
        const card = composerOf(ev.target);
        if (isEditable(card)) searchSongs(card.dataset.user);
        return;
      }
      if (!(ev.target.closest && ev.target.closest('.paste-box'))) return;
      const pasteKey = (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'v';
      if (!pasteKey && ev.key !== 'Tab') ev.preventDefault();
    });

    $('#feed').addEventListener('click', ev => {
      const card = ev.target.closest('[data-date]');
      if (card) openDayCard(card.dataset.date);
    });

    $('#results').addEventListener('click', ev => {
      const card = ev.target.closest('[data-date]');
      if (card) openDayCard(card.dataset.date);
    });

    /* المكتبة: بحث وفلاتر وفتح كارت اليوم */
    ['photos', 'music'].forEach(kind => {
      $('#' + kind + '-search-input').addEventListener('input', ev => {
        library[kind].q = ev.target.value; renderLibrary(kind);
      });
      $('#' + kind + '-filter-author').addEventListener('click', ev => {
        const b = ev.target.closest('[data-lib-author]');
        if (!b) return;
        library[kind].author = b.dataset.libAuthor; renderLibrary(kind);
      });
      $('#' + kind + '-filter-year').addEventListener('change', ev => {
        library[kind].year = +ev.target.value; renderLibrary(kind);
      });
      $('#' + (kind === 'photos' ? 'photos-grid' : 'music-list')).addEventListener('click', ev => {
        const card = ev.target.closest('[data-date]');
        if (card) openDayCard(card.dataset.date);
      });
    });

    $('#search-input').addEventListener('input', ev => { search.q = ev.target.value; renderSearch(); });
    $('#filter-day').addEventListener('change', ev => { search.date = ev.target.value; renderSearch(); });
    $('#filter-year').addEventListener('change', ev => { search.year = +ev.target.value; renderSearch(); });
    $('#filter-month').addEventListener('change', ev => { search.month = +ev.target.value; renderSearch(); });
    $('#filter-date-clear').addEventListener('click', () => {
      search.date = ''; search.year = 0; search.month = 0;
      renderSearch();
    });
    document.querySelector('.filters').addEventListener('click', ev => {
      const b = ev.target.closest('[data-f]');
      if (!b) return;
      const f = b.dataset.f;
      if (f === 'author') search.author = b.dataset.v;
      if (f === 'mood') search.mood = +b.dataset.v;
      if (f === 'photo') search.photo = !search.photo;
      if (f === 'music') search.music = !search.music;
      renderSearch();
    });

    document.querySelectorAll('[data-close-modal]').forEach(n => n.addEventListener('click', UI.closeModal));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') UI.closeModal(); });

    $('#archive-folders').addEventListener('click', ev => {
      const f = ev.target.closest('[data-year]');
      if (f) { S.state.year = +f.dataset.year; renderYear(); }
    });
    $('#year-prev').addEventListener('click', () => { S.state.year--; renderYear(); });
    $('#year-next').addEventListener('click', () => { S.state.year++; renderYear(); });
  }

  /* ===================== تشغيل ===================== */
  async function boot() {
    /* اسم الأداة من الإعدادات */
    document.title = cfg.appName + ' - يومياتنا';
    document.querySelectorAll('.brand__word').forEach(n => { n.textContent = cfg.appName; });

    UI.renderAllowList();
    wire();
    try {
      await S.init();
    } catch (err) {
      /* أي عطل في أول تحميل يرجع لشاشة الدخول، مش صفحة فاضية */
      S.state.user = null;
    }

    if (params.get('anim') === '0') document.body.classList.add('no-anim');

    if (!S.state.user) {
      if (window.TolApi.lastAuthError === 'not_allowed') showDenied();
      else showLogin();
      return;
    }

    showApp();
    renderToday();

    if (forcedView === 'year') setView('year');
    else if (forcedView === 'search') setView('search');
    else if (forcedView === 'photos' || forcedView === 'music' || forcedView === 'reports') setView(forcedView);
    else if (forcedView === 'day') {
      setView('today');
      const date = forcedDate || todayISO();
      UI.openDay(date, S.byDate(date), { autoplay: false });
    } else if (forcedView === 'login') showLogin();
    else setView('today');
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
