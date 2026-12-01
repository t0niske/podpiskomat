/* Подпискомат: собственный счётчик посещений → POST /api/t, отчёт в админке «Посещения».
   Собирает страницы, клики по ссылкам и кнопкам, шаги заказа, глубину прокрутки и время на странице.
   Что люди вводят в поля (телефон и т. п.), не собирается. Цели дублируются в Яндекс Метрику, если она подключена. */
(function () {
  'use strict';
  if (/github\.io$/.test(location.hostname) || !window.JSON) return;

  var API = '/api/t';
  var me = document.currentScript;
  var YM = me && me.getAttribute('data-ym');
  var q = [], startedAt = Date.now(), visibleMs = 0, visibleFrom = document.hidden ? 0 : Date.now(), maxScroll = 0, left = false;

  function rid() {
    var a = new Uint8Array(12), s = '', abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += abc[a[i] & 63];
    return s;
  }
  function cookie(k) { var m = document.cookie.match('(?:^|; )' + k + '=([^;]*)'); return m ? m[1] : null; }
  function setCookie(k, v, sec) { document.cookie = k + '=' + v + '; Max-Age=' + sec + '; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  var vid = cookie('pm_vid') || ls('pm_vid') || rid();
  setCookie('pm_vid', vid, 365 * 86400); ls('pm_vid', vid);
  var sid = cookie('pm_sid') || rid();
  function touch() { setCookie('pm_sid', sid, 1800); }
  touch();

  var meta = (function () {
    var m = { landing: location.pathname, sw: screen.width, sh: screen.height, lang: navigator.language || '' };
    try { m.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* старый браузер */ }
    var ref = document.referrer;
    if (ref && ref.indexOf(location.host) === -1) m.ref = ref.slice(0, 300);
    var p = new URLSearchParams(location.search);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'yclid'].forEach(function (k) { if (p.get(k)) m[k] = p.get(k).slice(0, 120); });
    return m;
  })();

  function goal(name) { if (YM && window.ym) { try { window.ym(+YM, 'reachGoal', name); } catch (e) { /* нет Метрики */ } } }
  function push(t, l, v) {
    q.push({ t: t, p: location.pathname, l: l == null ? null : String(l).replace(/\s+/g, ' ').trim().slice(0, 150), v: v == null ? null : v });
    touch();
    if (q.length >= 20) flush();
  }
  function flush(beacon) {
    if (!q.length) return;
    var body = JSON.stringify({ vid: vid, sid: sid, meta: meta, ev: q.splice(0, 60) });
    if (beacon && navigator.sendBeacon) { navigator.sendBeacon(API, new Blob([body], { type: 'text/plain' })); return; }
    try { fetch(API, { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'same-origin' }); } catch (e) { /* офлайн */ }
  }
  setInterval(flush, 5000);

  push('page', document.title);
  setTimeout(flush, 800);

  // Клики: ссылки, кнопки, вопросы FAQ. Подпись — видимый текст или aria-label.
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('a, button, summary, [role=button], [data-track]');
    if (!el) return;
    var label = el.getAttribute('data-track') || el.getAttribute('aria-label') || el.textContent || el.title || '';
    label = label.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (el.tagName === 'SUMMARY') { push('faq', label); return; }
    var href = el.getAttribute('href');
    if (href && href.charAt(0) !== '#') {
      var a = document.createElement('a'); a.href = href;
      label += a.host === location.host ? ' → ' + a.pathname : ' → ' + a.host;
    }
    push('click', label || el.tagName.toLowerCase());
  }, true);

  // Окно заказа: открытие, выбор тарифа, отправка (сам телефон не берём).
  var dlg = document.getElementById('order');
  if (dlg && window.MutationObserver) {
    var sel = dlg.querySelector('select');
    var planText = function () { return sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : ''; };
    new MutationObserver(function () { if (dlg.hasAttribute('open')) { push('order_open', planText()); goal('order_open'); flush(); } })
      .observe(dlg, { attributes: true, attributeFilter: ['open'] });
    if (sel) sel.addEventListener('change', function () { push('order_plan', planText()); });
    var form = dlg.querySelector('form');
    if (form) form.addEventListener('submit', function () { push('order_submit', planText()); goal('order_submit'); flush(); }, true);
  }

  // Глубина прокрутки и время на странице — отправляются при уходе.
  window.addEventListener('scroll', function () {
    var d = document.documentElement, h = d.scrollHeight - window.innerHeight;
    var pct = h > 0 ? Math.round((window.scrollY / h) * 100) : 100;
    if (pct > maxScroll) maxScroll = Math.min(100, pct);
  }, { passive: true });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (visibleFrom) visibleMs += Date.now() - visibleFrom; visibleFrom = 0; leave(); }
    else { visibleFrom = Date.now(); left = false; }
  });
  window.addEventListener('pagehide', function () { if (visibleFrom) { visibleMs += Date.now() - visibleFrom; visibleFrom = 0; } leave(); });
  function leave() {
    if (left) { flush(true); return; }
    left = true;
    push('scroll', null, maxScroll);
    push('leave', null, Math.round((visibleMs || Date.now() - startedAt) / 1000));
    flush(true);
  }
})();
