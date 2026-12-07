/* Подпискомат: чат поддержки на сайте → /api/chat. Отвечает ИИ, при необходимости — оператор (из Telegram или админки).
   Стили внутри файла, чтобы не трогать site.css. Кнопка — слева внизу (справа «Наверх» и липкая «Купить»). */
(function () {
  'use strict';
  if (/github\.io$/.test(location.hostname) || !window.fetch) return;

  var API = '/api/chat', KEY = 'pm_chat', SEEN = 'pm_chat_seen';
  var ls = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
  var chatId = ls(KEY), msgs = [], mode = 'ai', busy = false, sending = false, open = false, timer = null, lastId = 0, lastHtml = '';

  var css = [
    '.pmc-btn{position:fixed;left:20px;bottom:20px;z-index:25;display:flex;align-items:center;gap:10px;padding:12px 18px 12px 14px;border:0;border-radius:999px;background:#1844D8;color:#fff;font:700 15px/1 Manrope,system-ui,sans-serif;box-shadow:0 10px 28px rgba(11,27,63,.28);cursor:pointer;transition:opacity .25s,transform .25s}',
    '.pmc-btn:hover{background:#1D3BBF}',
    '.pmc-btn.is-hid{opacity:0;transform:translateY(16px);pointer-events:none}',
    '.pmc-dot{position:relative;width:10px;height:10px;border-radius:50%;background:#3DDC97}',
    '.pmc-dot::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:2px solid #3DDC97;animation:pmcPing 1.8s ease-out infinite}',
    '@keyframes pmcPing{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.6);opacity:0}}',
    '.pmc-badge{min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#FF5C4D;color:#fff;font-size:12px;line-height:20px;text-align:center}',
    '.pmc-panel{position:fixed;left:20px;bottom:20px;z-index:40;display:flex;flex-direction:column;width:min(380px,calc(100vw - 40px));height:min(70vh,540px);background:#fff;border-radius:24px;box-shadow:0 24px 64px rgba(11,27,63,.28);overflow:hidden;font:15px/1.45 Manrope,system-ui,sans-serif;color:#0B1B3F}',
    '.pmc-panel[hidden]{display:none}',
    '.pmc-head{display:flex;align-items:center;gap:10px;padding:14px 14px 14px 18px;background:linear-gradient(100deg,#FF5C4D 0%,#EB469F 38%,#8341EF 72%,#3F68F9 100%);color:#fff}',
    '.pmc-head b{display:block;font-size:16px}.pmc-head small{display:flex;align-items:center;gap:6px;opacity:.92;font-size:12px}',
    '.pmc-head small i{width:8px;height:8px;border-radius:50%;background:#3DDC97;display:inline-block}',
    '.pmc-x{margin-left:auto;width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.2);color:#fff;font-size:20px;cursor:pointer}',
    '.pmc-list{flex:1;overflow-y:auto;padding:16px 14px;display:flex;flex-direction:column;gap:10px;background:#F5F7FB}',
    '.pmc-m{max-width:86%;padding:10px 13px;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere}',
    '.pmc-m a{color:inherit;text-decoration:underline}',
    '.pmc-m.v{align-self:flex-end;background:#1844D8;color:#fff;border-bottom-right-radius:6px}',
    '.pmc-m.o{align-self:flex-start;background:#fff;border:1px solid #DDE3EF;border-bottom-left-radius:6px}',
    '.pmc-m.o em{display:block;font-style:normal;font-size:11px;font-weight:700;color:#4A5578;margin-bottom:3px}',
    '.pmc-st{align-self:flex-start;font-size:13px;color:#4A5578;display:flex;gap:6px;align-items:center}',
    '.pmc-st i{width:14px;height:14px;border:2px solid #C9D2E8;border-top-color:#1844D8;border-radius:50%;animation:pmcSpin .8s linear infinite}',
    '@keyframes pmcSpin{to{transform:rotate(360deg)}}',
    '.pmc-buys{display:flex;flex-wrap:wrap;gap:6px;align-self:flex-start;max-width:86%;margin-top:-4px}',
    '.pmc-buy{padding:9px 14px;border:0;border-radius:999px;background:#FFD23F;color:#0B1B3F;font:700 14px Manrope,system-ui,sans-serif;cursor:pointer}',
    '.pmc-buy:hover{background:#FFC800}',
    '.pmc-op{align-self:center;margin-top:4px;padding:8px 14px;border:1px solid #DDE3EF;border-radius:999px;background:#fff;color:#1844D8;font:700 13px Manrope,system-ui,sans-serif;cursor:pointer}',
    '.pmc-form{display:flex;gap:8px;padding:10px;border-top:1px solid #DDE3EF;background:#fff}',
    '.pmc-form textarea{flex:1;resize:none;height:44px;max-height:120px;padding:11px 12px;border:1px solid #DDE3EF;border-radius:14px;font:15px/1.35 Manrope,system-ui,sans-serif;color:#0B1B3F;outline:none}',
    '.pmc-form textarea:focus{border-color:#1844D8}',
    '.pmc-send{width:44px;height:44px;border:0;border-radius:14px;background:#FFD23F;color:#0B1B3F;cursor:pointer;display:grid;place-items:center}',
    '.pmc-send:disabled{opacity:.5;cursor:default}',
    '.pmc-note{padding:0 12px 8px;background:#fff;font-size:11px;color:#4A5578;text-align:center}',
    'html.menu-open .pmc-btn{display:none}',
    '@media (max-width:760px){.pmc-btn{left:14px;bottom:14px;padding:11px 16px 11px 13px;font-size:14px}.pmc-panel{left:10px;right:10px;bottom:10px;width:auto;height:min(78vh,600px)}}'
  ].join('\n');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'pmc-btn'; btn.setAttribute('aria-label', 'Открыть чат поддержки');
  btn.innerHTML = '<span class="pmc-dot"></span><span>Нужна помощь?</span><span class="pmc-badge" hidden></span>';
  var panel = document.createElement('section');
  panel.className = 'pmc-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Чат поддержки');
  panel.innerHTML = '<div class="pmc-head"><div><b>Поддержка Подпискомата</b><small><i></i>на связи</small></div><button type="button" class="pmc-x" aria-label="Закрыть чат">×</button></div>' +
    // ym-*: переписка и ввод не попадают в запись вебвизора Яндекс Метрики (так обещает политика конфиденциальности)
    '<div class="pmc-list ym-hide-content" aria-live="polite"></div>' +
    '<form class="pmc-form"><textarea class="ym-disable-keys ym-hide-content" rows="1" maxlength="2000" placeholder="Напишите вопрос…" aria-label="Сообщение"></textarea>' +
    '<button class="pmc-send" type="submit" aria-label="Отправить"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5L4 12z" fill="currentColor"/></svg></button></form>' +
    '<div class="pmc-note">Не пишите в чат пароли и коды из SMS</div>';
  document.body.appendChild(btn); document.body.appendChild(panel);
  var list = panel.querySelector('.pmc-list'), form = panel.querySelector('form'), ta = form.querySelector('textarea'), send = form.querySelector('.pmc-send');
  var badge = btn.querySelector('.pmc-badge');

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function linkify(s) {
    return esc(s).replace(/(https?:\/\/[^\s<]+|(?:plus\.yandex\.kz|podpiskomat\.com)[^\s<]*)/g, function (u) {
      var href = /^https?:/.test(u) ? u : 'https://' + u;
      return '<a href="' + href + '" target="_blank" rel="noopener">' + u + '</a>';
    });
  }
  var nf = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₸'; };
  var mword = function (m) { return m % 10 === 1 && m % 100 !== 11 ? 'месяц' : m % 10 >= 2 && m % 10 <= 4 && (m % 100 < 10 || m % 100 >= 20) ? 'месяца' : 'месяцев'; };
  /* кнопки «Купить» под ответом ИИ: [data-buy] открывает окно заказа (обработчик в app.js) */
  function buys(list) {
    return '<div class="pmc-buys">' + list.map(function (b) {
      return '<button type="button" class="pmc-buy" data-buy="Промокод Яндекс Плюс на ' + b.months + ' ' + mword(b.months) + '" data-plan="' + esc(b.plan) + '" data-price="' + nf(b.price) +
        '" data-track="Чат: купить ' + b.months + ' мес.">Купить ' + b.months + ' мес. · ' + nf(b.price) + '</button>';
    }).join('') + '</div>';
  }
  function render() {
    var h = '';
    if (!msgs.length) h += '<div class="pmc-m o"><em>🤖 Ассистент</em>Здравствуйте! 👋 Помогу выбрать срок подписки, оплатить в Kaspi, активировать промокод или разобраться с заказом. Напишите, что вас интересует</div>';
    msgs.forEach(function (m) {
      if (m.sender === 'visitor') h += '<div class="pmc-m v">' + linkify(m.text) + '</div>';
      else h += '<div class="pmc-m o"><em>' + (m.sender === 'admin' ? '👤 Оператор' : '🤖 Ассистент') + '</em>' + linkify(m.text) + '</div>' + (m.buy && m.buy.length ? buys(m.buy) : '');
    });
    // «Позвать оператора» — со второго сообщения клиента: после первого случайного сообщения кнопку нажимали по ошибке
    var hasAi = msgs.some(function (m) { return m.sender === 'ai'; }) && msgs.filter(function (m) { return m.sender === 'visitor' && !m.tmp; }).length >= 2;
    var lastVisitor = msgs.length && msgs[msgs.length - 1].sender === 'visitor';
    if (mode === 'ai' && (busy || (sending && lastVisitor))) h += '<div class="pmc-st"><i></i>Ассистент печатает…</div>';
    else if (mode === 'human' && lastVisitor) h += '<div class="pmc-st">Ждём ответ оператора…</div>';
    if (mode === 'ai' && hasAi && !busy && !sending) h += '<button type="button" class="pmc-op" data-track="Чат: позвать оператора">👤 Позвать оператора</button>';
    // без изменений не перерисовываем: иначе опрос раз в 2,5 с подменяет кнопки под пальцем и нажатие теряется
    if (h !== lastHtml) { lastHtml = h; list.innerHTML = h; list.scrollTop = list.scrollHeight; }
    updateBadge();
  }
  function updateBadge() {
    var others = msgs.filter(function (m) { return m.sender !== 'visitor'; }).length;
    if (open) ls(SEEN, String(others));
    var unread = Math.max(0, others - (Number(ls(SEEN)) || 0));
    badge.hidden = !unread; badge.textContent = unread;
  }
  function merge(r) {
    if (!r) return;
    if (r.mode) mode = r.mode;
    busy = !!r.busy;
    (r.messages || []).forEach(function (m) {
      if (m.id > lastId) {
        // убираем оптимистичную копию своего сообщения
        if (m.sender === 'visitor') msgs = msgs.filter(function (x) { return !(x.tmp && x.text === m.text); });
        msgs.push(m); lastId = m.id;
      }
    });
  }
  function poll() {
    clearTimeout(timer);
    if (!chatId) return;
    fetch(API + '/' + encodeURIComponent(chatId) + '?after=' + lastId, { credentials: 'same-origin' })
      .then(function (r) { if (r.status === 404) { chatId = null; ls(KEY, null); msgs = []; lastId = 0; mode = 'ai'; return null; } return r.ok ? r.json() : null; })
      .then(function (r) { merge(r); render(); })
      .catch(function () { /* офлайн — попробуем позже */ })
      .then(function () { if (chatId) timer = setTimeout(poll, open || busy ? 2500 : 8000); });
  }
  /* на странице заказа (/zakaz/#токен) отдаём токен, чтобы чат знал заказ и не спрашивал номер */
  function orderToken() { return /\/zakaz\/?$/.test(location.pathname) && /^[A-Za-z0-9_-]{8,64}$/.test(location.hash.slice(1)) ? location.hash.slice(1) : undefined; }
  function post(text) {
    sending = true; send.disabled = true;
    msgs.push({ id: 0, tmp: true, sender: 'visitor', text: text }); render();
    fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat: chatId, text: text, page: location.pathname, order: orderToken(), after: lastId }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Не отправилось'); return j; }); })
      .then(function (j) { chatId = j.chat; ls(KEY, chatId); merge(j); })
      .catch(function (e) {
        msgs = msgs.filter(function (x) { return !x.tmp; });
        if (!ta.value) ta.value = text;
        msgs.push({ id: -1, sender: 'ai', text: e.message || 'Не получилось отправить. Проверьте интернет и попробуйте ещё раз.' });
      })
      .then(function () { sending = false; send.disabled = false; render(); poll(); });
  }
  function setOpen(v) {
    open = v; panel.hidden = !v; btn.classList.toggle('is-hid', v);
    if (v) { render(); setTimeout(function () { ta.focus(); }, 50); }
    poll();
  }

  btn.addEventListener('click', function () { setOpen(true); });
  window.pmChatOpen = function () { setOpen(true); }; /* кнопки «Написать в поддержку» на сайте (data-chat) */
  panel.querySelector('.pmc-x').addEventListener('click', function () { setOpen(false); });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = ta.value.trim();
    if (!t || sending) return;
    ta.value = ''; ta.style.height = '';
    post(t);
  });
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit')); } });
  ta.addEventListener('input', function () { ta.style.height = ''; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
  list.addEventListener('click', function (e) {
    if (!e.target.closest('.pmc-op') || !chatId) return;
    sending = true; render();
    fetch(API + '/' + encodeURIComponent(chatId) + '/operator?after=' + lastId, { method: 'POST', credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (r) { merge(r); }).catch(function () {})
      .then(function () { sending = false; render(); poll(); });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) setOpen(false); });

  // Прячем кнопку во время прокрутки, показываем через 0,8 с после остановки
  var scrollT = null;
  window.addEventListener('scroll', function () {
    if (open) return;
    btn.classList.add('is-hid');
    clearTimeout(scrollT);
    scrollT = setTimeout(function () { if (!open) btn.classList.remove('is-hid'); }, 800);
  }, { passive: true });

  if (chatId) poll();
})();
