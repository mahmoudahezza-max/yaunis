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
    S.state.view = view;
    $('#view-today').hidden = view !== 'today';
    $('#view-search').hidden = view !== 'search';
    $('#view-year').hidden = view !== 'year';
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('is-active', t.dataset.view === view));
    document.querySelectorAll('.tabbar__btn').forEach(t => t.classList.toggle('is-active', t.dataset.view === view));
    if (view === 'year') renderYear();
    if (view === 'search') renderSearch();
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
        return UI.composerEditable(u, draft, entry);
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
    else if (a === 'music-pick') { card.querySelector('[data-input="musicFile"]').click(); }
    else if (a === 'music-clear') { draft.music = { kind: 'link', url: '', title: '' }; renderToday(); }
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
    } else if (field === 'musicLink') {
      const v = ev.target.value.trim();
      draft.music = v ? { kind: 'link', url: v, title: musicTitle(v) } : { kind: 'link', url: '', title: '' };
    }
  }

  /* اسم بسيط من لينك الأغنية */
  function musicTitle(url) {
    try {
      const u = new URL(url);
      if (u.hostname.indexOf('youtu') >= 0) return 'أغنية يوتيوب';
      if (u.hostname.indexOf('spotify') >= 0) return 'أغنية سبوتيفاي';
      return u.hostname.replace('www.', '');
    } catch (err) { return 'أغنية اليوم'; }
  }

  function onComposerChange(ev) {
    const card = composerOf(ev.target);
    if (!isEditable(card)) return;
    const draft = draftFor(card.dataset.user);
    const input = ev.target.dataset.input;
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;

    if (input === 'photo') {
      if (file.size > cfg.limits.photoMaxBytes) { UI.toast('الصورة أكبر من ٥ ميجا'); return; }
      readFile(file, url => { draft.photo = url; renderToday(); });
    }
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
    UI.renderCalendar(year, s, date => UI.openDay(date, S.byDate(date)));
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

    $('#feed').addEventListener('click', ev => {
      const card = ev.target.closest('[data-date]');
      if (card) UI.openDay(card.dataset.date, S.byDate(card.dataset.date));
    });

    $('#results').addEventListener('click', ev => {
      const card = ev.target.closest('[data-date]');
      if (card) UI.openDay(card.dataset.date, S.byDate(card.dataset.date));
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
    else if (forcedView === 'day') {
      setView('today');
      const date = forcedDate || todayISO();
      UI.openDay(date, S.byDate(date));
    } else if (forcedView === 'login') showLogin();
    else setView('today');
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
