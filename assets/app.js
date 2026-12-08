/* Подпискомат: интерактивные блоки. Без зависимостей; весь смысловой текст лежит в HTML. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var nf = function (n) { return Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ₸'; };
  var plural = function (n) {
    var a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return 'месяц';
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 'месяца';
    return 'месяцев';
  };
  var press = function (group, btn) {
    $$('[aria-pressed]', group).forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
  };

  /* Мобильное меню */
  var menuBtn = $('.menu-btn'), nav = $('.nav');
  if (menuBtn && nav) {
    var setMenu = function (open) {
      nav.classList.toggle('is-open', open);
      document.documentElement.classList.toggle('menu-open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuBtn.setAttribute('aria-label', open ? 'Закрыть меню' : 'Меню');
      var mbt = menuBtn.querySelector('span'); if (mbt) mbt.textContent = open ? 'Закрыть' : 'Меню';
    };
    window.pmSetMenu = setMenu;
    menuBtn.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); } });
    /* ссылка внутри страницы (например, «Купить» → #kupit) закрывает меню */
    nav.addEventListener('click', function (e) { var a = e.target.closest('a'); if (a && a.hash && a.pathname === location.pathname) setMenu(false); });
    window.addEventListener('resize', function () { if (window.innerWidth > 1000 && nav.classList.contains('is-open')) setMenu(false); });
  }

  /* Липкая кнопка: не показываем, пока виден первый экран (там своя кнопка) или подвал */
  var sticky = $('.sticky-buy');
  if (sticky && 'IntersectionObserver' in window) {
    var seen = {};
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { seen[e.target.className] = e.isIntersecting; });
      sticky.classList.toggle('is-off', Object.keys(seen).some(function (k) { return seen[k]; }));
    });
    [$('.hero'), $('.hs'), $('.tph'), $('.ftr'), $('#kupit')].forEach(function (el) { if (el) io.observe(el); });
  }

  /* Откуда пришёл покупатель: первое касание и последний внешний заход (utm, рекламные метки, referrer) */
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* приватный режим */ } }
  };
  (function () {
    var q = new URLSearchParams(location.search), touch = { landing: location.pathname, at: new Date().toISOString() };
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'yclid'].forEach(function (k) { if (q.get(k)) touch[k] = q.get(k).slice(0, 120); });
    var ref = document.referrer && document.referrer.indexOf(location.host) === -1 ? document.referrer.slice(0, 200) : '';
    if (ref) touch.referrer = ref;
    if (!store.get('pm_src_first')) store.set('pm_src_first', touch);
    if (ref || touch.utm_source || touch.gclid || touch.yclid) store.set('pm_src_last', touch);
  })();
  var sourceData = function () {
    var last = store.get('pm_src_last') || store.get('pm_src_first') || {}, first = store.get('pm_src_first') || {};
    var src = {}; Object.keys(last).forEach(function (k) { src[k] = last[k]; });
    src.first_landing = first.landing; src.first_referrer = first.referrer || ''; src.page = location.pathname;
    return src;
  };

  /* Окно заказа → POST /api/orders → страница заказа */
  var dlg = $('#order'), form = $('#order-form');
  var planSel = form && form.plan;
  /* срок в окне заказа — плашками; скрытый select остаётся источником значения */
  var syncTerms = function () {
    $$('.od__term', form || document).forEach(function (b) { b.setAttribute('aria-pressed', planSel && b.getAttribute('data-plan') === planSel.value ? 'true' : 'false'); });
  };
  if (form) $$('.od__term', form).forEach(function (b) { b.addEventListener('click', function () { planSel.value = b.getAttribute('data-plan'); syncTerms(); syncPay(); }); });
  /* тариф выбран заранее (кнопка конкретного срока) — он становится заголовком окна: «12 месяцев за 19 990 ₸»; общие кнопки «Купить» — сетка сроков */
  /* способы оплаты: счёт Kaspi всегда; рассрочка — от INSTALLMENT_MIN; карта — по флагу. ?paypreview=1 включает всё для просмотра */
  if (/[?&]paypreview=1/.test(location.search)) store.set('pm_paypreview', 1);
  var payPrev = !!store.get('pm_paypreview');
  var syncPay = function () {
    if (!form || !$('.od__pays', form)) return;
    var instOn = payPrev || form.getAttribute('data-inst') === '1', cardOn = payPrev || form.getAttribute('data-card') === '1';
    var min = Number(form.getAttribute('data-instmin')) || 25000, cur = $('.od__term[aria-pressed="true"]', form);
    var price = cur ? Number(cur.getAttribute('data-price').replace(/\D/g, '')) : 0, big = price >= min;
    var ib = $('.od__pay--inst', form), no = $('.od__instno', form), cd = $('.od__card', form);
    ib.hidden = !(instOn && big); no.hidden = !(instOn && !big); cd.hidden = !cardOn;
    if (instOn && big) $('[data-od=instpm]', ib).textContent = '12 платежей по ' + nf(Math.ceil(price / 12));
    if (instOn && !big) {
      var up = $$('.od__term', form).filter(function (b) { return Number(b.getAttribute('data-price').replace(/\D/g, '')) >= min; })[0];
      no.hidden = !up;
      if (up) { var go = $('[data-od=instgo]', no); go.setAttribute('data-plan', up.getAttribute('data-plan')); go.textContent = 'выбрать ' + up.getAttribute('data-name') + ' за 12 × ' + nf(Math.ceil(Number(up.getAttribute('data-price').replace(/\D/g, '')) / 12)); }
    }
    var lbl = $('label.od__f .od__l', form), hint = $('[data-d=hint]', form);
    if (cardOn) { if (lbl) lbl.textContent = 'Номер телефона'; if (hint) hint.textContent = 'Для Kaspi — номер, на котором установлено приложение: туда придёт счёт'; }
  };
  if (form && $('[data-od=instgo]', form)) $('[data-od=instgo]', form).addEventListener('click', function () {
    planSel.value = this.getAttribute('data-plan'); syncTerms(); setPicked(true);
  });
  var setPicked = function (on) {
    if (!form) return;
    var b = $('.od__term[data-plan="' + (planSel && planSel.value) + '"]', form), t = $('.od__t', form), sub = $('[data-od=sub]', form);
    on = on && !!b;
    form.classList.toggle('od--picked', on);
    if (sub) sub.hidden = !on;
    if (t) t.textContent = on ? b.getAttribute('data-name') + ' за ' + b.getAttribute('data-price') : 'Оформление заказа';
    if (on && sub) $('[data-od=pm]', sub).textContent = b.getAttribute('data-pm');
    syncPay();
  };
  if (form && $('[data-od=change]', form)) $('[data-od=change]', form).addEventListener('click', function () { setPicked(false); var f = $('.od__term[aria-pressed="true"]', form); if (f) f.focus(); });
  /* Цены из админки: страница собрана с ценами на момент сборки, здесь подтягиваем текущие из /api/plans */
  var applyPrices = function (plans) {
    (plans || []).forEach(function (p) {
      if (p.kind === 'invite' && p.cur) {
        var CUR = { '₽': 'RUB', '$': 'USD', '€': 'EUR' };
        $$('.tbx[data-kind=invite]').forEach(function (box) {
          var v = p.cur[CUR[box.getAttribute('data-cur')] || 'RUB'];
          if (v) $$('[role=tab][data-m="' + p.months + '"]', box).forEach(function (t) { t.setAttribute('data-price', v); });
        });
        window.pmInvitePlans = window.pmInvitePlans || {}; window.pmInvitePlans[p.code] = p;
        return;
      }
      if (p.kind && p.kind !== 'promo') return;
      var c = p.code, price = Number(p.price), pm = Math.round(price / p.months);
      if (!price) return;
      $$('[data-pp="' + c + '"]').forEach(function (e) { e.textContent = nf(price); });
      $$('[data-ppm="' + c + '"]').forEach(function (e) { e.textContent = nf(pm); });
      $$('.od__term[data-plan="' + c + '"]').forEach(function (b) { b.setAttribute('data-price', nf(price)); b.setAttribute('data-pm', nf(pm) + ' в месяц'); });
      $$('[data-buy][data-plan="' + c + '"][data-price]').forEach(function (b) { b.setAttribute('data-price', nf(price)); });
      $$('[data-tbp="' + c + '"]').forEach(function (b) { b.setAttribute('data-price', price); });
    });
    if (window.pmTabsSync) window.pmTabsSync();
    if (form && dlg && dlg.open) { syncTerms(); setPicked(form.classList.contains('od--picked')); }
  };
  /* Подстраховка цен: в HTML — цены на момент сборки; свежие из /api/plans ждём не дольше 2 с и запоминаем с датой;
     если сервер не ответил — последние запомненные (не старше 7 дней), если их нет — остаются цены из HTML.
     Сумму счёта всё равно считает сервер по админке, и страница заказа показывает её (amount). */
  (function () {
    if (/github\.io$/.test(location.hostname) || !window.fetch) return;
    var KEY = 'pm_prices', saved = store.get(KEY), done = false;
    var fallback = function () {
      if (done) return; done = true;
      if (saved && saved.list && Date.now() - (saved.at || 0) < 7 * 864e5) applyPrices(saved.list);
    };
    var t = setTimeout(fallback, 2000);
    fetch('/api/plans').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (list) {
      if (!Array.isArray(list) || !list.length) throw new Error('empty');
      clearTimeout(t); store.set(KEY, { at: Date.now(), list: list });
      done = true; applyPrices(list);
    }).catch(function () { clearTimeout(t); fallback(); });
  })();
  var invitesLoaded = false;
  var loadPlans = function () {
    if (invitesLoaded || !planSel) return;
    invitesLoaded = true;
    fetch('/api/plans').then(function (r) { return r.ok ? r.json() : []; }).then(function (plans) {
      var cur = planSel.value;
      plans.forEach(function (p) {
        var opt = planSel.querySelector('option[value="' + p.code + '"]');
        var label = (p.kind === 'invite' ? 'Приглашение в семью на ' : 'Промокод на ') + p.months + ' ' + plural(p.months) + ' — ' + nf(p.price);
        if (!opt) { opt = document.createElement('option'); opt.value = p.code; planSel.appendChild(opt); }
        opt.textContent = label; opt.setAttribute('data-kind', p.kind);
      });
      planSel.value = cur;
    }).catch(function () { invitesLoaded = false; });
  };
  /* «+7» уже стоит → всё после него — 10 цифр номера; вставили 11 цифр с 7/8 в начале → первая — код страны */
  /* Телефон: «+7» стоит перед полем постоянно, в поле — 10 цифр «7xx xxx xx xx».
     Первая введённая 8 отбрасывается; 11 цифр с 7/8 в начале (вставка, автозаполнение «+77071234567») — первая убирается.
     «+» с другим кодом страны (+998, +375…) — не наш номер: оставляем как есть и подсказываем при отправке. */
  var telParse = function (raw) {
    var s = String(raw || '').trim(), d;
    if (/^\+(?!7)./.test(s)) return { foreign: true, d: '' };
    if (s.indexOf('+7') === 0) d = s.slice(2).replace(/\D/g, '');
    else {
      d = s.replace(/\D/g, '');
      if (d.length >= 11 && (d[0] === '7' || d[0] === '8')) d = d.slice(1);
      else if (d[0] === '8') d = d.slice(1);
    }
    return { foreign: false, d: d.slice(0, 10) };
  };
  var phoneMask = function (v) {
    if (String(v).trim() === '+') return '+'; /* ждём код страны: «+7» сотрётся, «+998» останется и даст подсказку */
    var p = telParse(v);
    if (p.foreign) return String(v);
    var d = p.d;
    return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 8), d.slice(8, 10)].filter(Boolean).join(' ');
  };
  /* проверка перед отправкой: { digits: '77071234567' } или { err: '…' } */
  var telCheck = function (input) {
    var p = telParse(input && input.value);
    if (p.foreign) return { err: 'Нужен казахстанский номер, к которому привязан Kaspi.' };
    if (p.d.length !== 10) return { err: 'Введите номер полностью: 10 цифр после +7.' };
    if (p.d[0] !== '7') return { err: 'Нужен казахстанский мобильный номер, к которому привязан Kaspi: после +7 он начинается с 7.' };
    return { digits: '7' + p.d };
  };
  /* поле в обёртке с постоянным «+7» слева */
  var telWrap = function (i) {
    if (!i || i.getAttribute('data-tel')) return;
    i.setAttribute('data-tel', '1');
    i.placeholder = '7__ ___ __ __';
    var w = document.createElement('span'); w.className = 'tel';
    i.parentNode.insertBefore(w, i); w.appendChild(i);
    var pr = document.createElement('span'); pr.className = 'tel__p'; pr.setAttribute('aria-hidden', 'true'); pr.textContent = '+7';
    w.insertBefore(pr, i);
    if (i.value) i.value = phoneMask(i.value);
    i.addEventListener('input', function () { i.value = phoneMask(i.value); });
  };
  $$('input[type=tel]:not([data-notel])').forEach(telWrap);
  var showErr = function (box, text) { box.textContent = text; box.hidden = !text; };
  /* создать заказ и перейти на его страницу; ошибка — Error с понятным текстом */
  /* Заказ: один ключ на одно нажатие. Повтор с тем же ключом сервер считает тем же заказом — второй счёт не выставится.
     async: сервер отвечает сразу, счёт выставляется в фоне (страница заказа показывает «Выставляем счёт в Kaspi…»). */
  var orderKey = function () {
    var k = window.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : '';
    while (k.length < 32) k += Math.random().toString(36).slice(2);
    return k.slice(0, 32);
  };
  window.pmCreateOrder = function (o, base) {
    var key = orderKey(), FAIL = 'Не получилось оформить заказ. Проверьте приложение Kaspi: счёт мог уже прийти. Если его нет, попробуйте ещё раз.';
    var body = JSON.stringify({ plan: o.plan, phone: o.phone, gift: !!o.gift, pay: o.pay || 'kaspi', consent: o.consent, src: sourceData(), key: key, async: true });
    var attempt = function (n) {
      return fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body })
        .then(function (r) {
          if ((r.status === 502 || r.status === 503 || r.status === 504) && n < 3) return wait(n).then(function () { return attempt(n + 1); });
          return r.json().catch(function () { return { error: FAIL }; }).then(function (j) { return { ok: r.ok, j: j }; });
        }, function () {
          if (n < 3) return wait(n).then(function () { return attempt(n + 1); });
          throw new Error('Нет связи с сервером. Проверьте интернет и приложение Kaspi: счёт мог уже прийти.');
        });
    };
    var wait = function (n) { return new Promise(function (ok) { setTimeout(ok, 1200 * Math.pow(2, n)); }); };
    return attempt(0).then(function (res) {
      if (!res.ok || !res.j.token) throw new Error(res.j.error || FAIL);
      store.set('pm_phone', o.phone);
      if (o.pay && o.pay !== 'kaspi') store.set('pm_pay_' + res.j.token, o.pay);
      var list = store.get('pm_orders') || []; if (list[0] !== res.j.token) list.unshift(res.j.token); store.set('pm_orders', list.slice(0, 10));
      if (o.gift && store.get('pm_gift_sel')) store.set('pm_gift_' + res.j.token, store.get('pm_gift_sel'));
      location.href = base + 'zakaz/#' + res.j.token;
    });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-buy]');
    if (b && /^inv\d/.test(b.getAttribute('data-plan') || '') && window.pmInviteOrder) { e.preventDefault(); window.pmInviteOrder(b); return; }
    if (!b || !dlg || typeof dlg.showModal !== 'function') return;
    e.preventDefault();
    loadPlans();
    var plan = b.getAttribute('data-plan');
    if (plan) {
      if (!planSel.querySelector('option[value="' + plan + '"]')) { var o = document.createElement('option'); o.value = plan; o.textContent = b.getAttribute('data-buy') + ' — ' + (b.getAttribute('data-price') || ''); planSel.appendChild(o); }
      planSel.value = plan;
    }
    if (!plan) { var hitB = $('.od__term.is-hit', form); if (hitB) planSel.value = hitB.getAttribute('data-plan'); }
    syncTerms();
    setPicked(!!plan);
    if (/подар/i.test(b.getAttribute('data-buy') || '')) form.gift.checked = true;
    var gl = $('.dlg__gift', form), gs = store.get('pm_gift_sel'), on = /подар/i.test(b.getAttribute('data-buy') || '');
    if (gl) { gl.hidden = !(on && gs); if (on && gs) gl.textContent = 'Открытка: ' + ({ bday: 'день рождения', ny: 'Новый год', other: 'другой повод' }[gs.occ] || '') + ', дизайн ' + ((gs.design | 0) + 1) + (gs.to ? ', для ' + gs.to : '') + '. Код впишется в неё после оплаты'; }
    var saved = store.get('pm_phone');
    if (saved && !form.phone.value) form.phone.value = phoneMask(saved);
    showErr($('.dlg__err', form), '');
    dlg.showModal();
  });
  if (dlg) {
    $('.dlg__close', dlg).addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('.dlg__err', form), btn = e.submitter || $('button[type=submit]', form), btnHtml = btn.innerHTML;
      var tc = telCheck(form.phone);
      if (tc.err) return showErr(err, tc.err);
      var digits = tc.digits;
      if (form.consent && !form.consent.checked) return showErr(err, 'Отметьте согласие с офертой.');
      showErr(err, '');
      var pay = btn.getAttribute('data-pay') || 'kaspi';
      btn.setAttribute('data-idle', btnHtml); btn.disabled = true; btn.textContent = pay === 'card' ? 'Готовим оплату…' : pay === 'installment' ? 'Оформляем рассрочку…' : 'Отправляем счёт…';
      window.pmCreateOrder({ plan: planSel.value, phone: digits, gift: form.gift.checked, pay: pay, consent: form.consent ? form.consent.checked : undefined }, form.getAttribute('data-base'))
        .catch(function (x) { showErr(err, x.message); btn.disabled = false; btn.innerHTML = btnHtml; });
    });
  }

  /* Окно заказа ссылки-приглашения: перевод по реквизитам. Цены — /api/plans (cur), способы — /api/pay-options */
  (function () {
    var idl = $('#inv-order'), f = $('#inv-form');
    if (!idl || !f || typeof idl.showModal !== 'function') return;
    var CUR = { '₽': 'RUB', '$': 'USD', '€': 'EUR' }, SIGN = { RUB: '₽', USD: '$', EUR: '€', USDT: 'USDT' };
    var st = { plan: 'inv12', cur: 'RUB', method: '', where: '' }, opts = null, plans = {};
    var fmt = function (v, c) {
      var s = c === 'RUB' ? Math.round(v).toLocaleString('ru-RU').replace(/,/g, ' ') : (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
      return s + ' ' + SIGN[c];
    };
    var err = $('.dlg__err', f), tgf = $('[data-iod=tg]', f);
    var pill = function (name, val, label, on) { return '<button type="button" class="iod__pill' + (on ? ' is-on' : '') + '" data-' + name + '="' + val + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span>' + label + '</span></button>'; };
    var draw = function () {
      if (!opts) return;
      if (opts.currencies.indexOf(st.cur) < 0) st.cur = opts.currencies[0] || '';
      var ms = opts.methods.filter(function (m) { return m.currencies.indexOf(st.cur) >= 0; });
      if (!ms.some(function (m) { return m.id === st.method; })) st.method = ms[0] ? ms[0].id : '';
      $('[data-iod=cur]', f).innerHTML = opts.currencies.map(function (c) { return pill('cur', c, c === 'USDT' ? 'USDT' : SIGN[c] + ' ' + c, c === st.cur); }).join('');
      $('[data-iod=methods]', f).innerHTML = ms.map(function (m) { return pill('method', m.id, m.label, m.id === st.method); }).join('') || '<span class="od__hint">Оплата в этой валюте сейчас недоступна</span>';
      $$('.od__term', f).forEach(function (b) {
        var p = plans[b.getAttribute('data-plan')], v = p && p.cur && p.cur[st.cur];
        b.setAttribute('aria-pressed', b.getAttribute('data-plan') === st.plan ? 'true' : 'false');
        $('[data-ip]', b).textContent = v ? fmt(v, st.cur) : '';
      });
      var cp = plans[st.plan], cv = cp && cp.cur && cp.cur[st.cur], sum = $('[data-iod=sum]', f);
      sum.hidden = !cv; if (cv) sum.innerHTML = 'К оплате: <b>' + fmt(cv, st.cur) + '</b>';
      var ch = f.ich.value, lbl = $('[data-iod=tgl]', f);
      if (tgf.getAttribute('data-ch') !== ch) {
        tgf.setAttribute('data-ch', ch);
        lbl.textContent = ch === 'telegram' ? 'Ник в Telegram' : ch === 'whatsapp' ? 'Номер WhatsApp' : 'Номер или ник в MAX';
        f.itg.placeholder = ch === 'telegram' ? '@username' : '+7 916 123 45 67';
        f.itg.inputMode = ch === 'telegram' ? 'text' : ch === 'whatsapp' ? 'tel' : 'text';
        if (ch === 'whatsapp' && !f.itg.value) f.itg.value = f.iphone.value;
        else if (ch === 'telegram' && /^\+?[\d\s()-]+$/.test(f.itg.value)) f.itg.value = '';
      }
    };
    f.addEventListener('click', function (e) {
      var t = e.target.closest('.od__term, [data-cur], [data-method]');
      if (!t || !f.contains(t)) return;
      if (t.classList.contains('od__term')) st.plan = t.getAttribute('data-plan');
      else if (t.hasAttribute('data-cur')) st.cur = t.getAttribute('data-cur');
      else st.method = t.getAttribute('data-method');
      draw();
    });
    f.addEventListener('change', function (e) { if (e.target.name === 'ich') { showErr(err, ''); draw(); } });
    var load = function () {
      return Promise.all([fetch('/api/plans').then(function (r) { return r.json(); }), fetch('/api/pay-options').then(function (r) { return r.json(); })]).then(function (a) {
        (a[0] || []).forEach(function (p) { if (p.kind === 'invite') plans[p.code] = p; });
        opts = a[1] || { currencies: [], methods: [] };
        draw();
      });
    };
    window.pmInviteOrder = function (b) {
      var box = b.closest('.tbx'), w = box && box.getAttribute('data-where');
      st.plan = b.getAttribute('data-plan') || 'inv12';
      if (box && CUR[box.getAttribute('data-cur')]) st.cur = CUR[box.getAttribute('data-cur')];
      var wh = $('[data-iod=where]', f); wh.hidden = !w; if (w) wh.textContent = 'Для аккаунта: ' + w;
      showErr(err, '');
      if (!f.iphone.value && store.get('pm_iphone')) f.iphone.value = store.get('pm_iphone');
      idl.showModal();
      if (!opts) load().catch(function () { showErr(err, 'Не получилось загрузить способы оплаты. Обновите страницу'); }); else draw();
    };
    $('.dlg__close', idl).addEventListener('click', function () { idl.close(); });
    idl.addEventListener('click', function (e) { if (e.target === idl) idl.close(); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('button[type=submit]', f), html = btn.innerHTML, raw = f.iphone.value.trim(), d = raw.replace(/\D/g, '');
      if (d.length < 8 || d.length > 15) return showErr(err, 'Введите номер полностью, с кодом страны: например +7 916 123 45 67');
      if (!st.method) return showErr(err, 'Выберите способ оплаты');
      var ct = f.itg.value.trim(), ch = f.ich.value;
      if (ch === 'telegram' && !/^@?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(ct.replace(/^https?:\/\/t\.me\//i, ''))) return showErr(err, 'Укажите ник в Telegram, например @username: напишем, если со ссылкой что-то пойдёт не так');
      if (ch === 'whatsapp' && (ct.replace(/\D/g, '').length < 8 || ct.replace(/\D/g, '').length > 15)) return showErr(err, 'Укажите номер WhatsApp с кодом страны');
      if (ch === 'max' && ct.length < 3) return showErr(err, 'Укажите номер или ник в MAX');
      if (f.consent && !f.consent.checked) return showErr(err, 'Отметьте согласие с офертой.');
      showErr(err, ''); btn.disabled = true; btn.textContent = 'Оформляем…';
      var phone = /^8\d{10}$/.test(d) ? '7' + d.slice(1) : d;
      var body = { plan: st.plan, phone: phone, pay: 'transfer', method: st.method, currency: st.cur, channel: ch, contact: ct,
        src: sourceData(), key: orderKey() };
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.token) throw new Error(j.error || 'Не получилось оформить заказ. Попробуйте ещё раз'); return j; }); })
        .then(function (j) {
          store.set('pm_iphone', raw);
          var list = store.get('pm_orders') || []; if (list[0] !== j.token) list.unshift(j.token); store.set('pm_orders', list.slice(0, 10));
          location.href = f.getAttribute('data-base') + 'zakaz/#' + j.token;
        }, function (x) { showErr(err, x.message); btn.disabled = false; btn.innerHTML = html; });
    });
  })();

  /* Тарифы на телефоне: табы сроков. Цены берём из data-price табов (их обновляет applyPrices из админки) */
  $$('.tbx').forEach(function (box) {
    var one = +box.getAttribute('data-one'), instMin = +box.getAttribute('data-instmin'), gift = box.getAttribute('data-tbgift') === '1';
    /* Ссылки-приглашения (страницы стран): цены в рублях, без сравнения с Яндексом и рассрочки */
    var inv = box.getAttribute('data-kind') === 'invite', where = box.getAttribute('data-where') || '';
    var sign = box.getAttribute('data-cur') || '₽';
    var nf = !inv ? function (n) { return Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ₸'; }
      : sign === '₽' ? function (n) { return Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ₽'; }
      : function (n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',') + ' ' + sign; };
    var tabs = $$('[role=tab]', box), cur = null;
    var MW = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    var pl = function (m) { var a = m % 10, b = m % 100; return a === 1 && b !== 11 ? 'месяц' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'месяца' : 'месяцев'; };
    var all = function (k) { return $$('[data-k=' + k + ']', box); };
    var txt = function (k, v) { all(k).forEach(function (e) { e.textContent = v; }); };
    var vis = function (k, on) { all(k).forEach(function (e) { e.hidden = !on; }); };
    var pick = function (m, focus) {
      var t = tabs.filter(function (x) { return x.getAttribute('data-m') === String(m); })[0];
      if (!t) return false;
      cur = t;
      tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1; });
      if (focus) t.focus();
      var mm = +m, price = +t.getAttribute('data-price'), old = one * mm, save = old - price, pct = Math.round(save * 100 / old), hit = t.getAttribute('data-hit') === '1';
      var term = mm + ' ' + pl(mm), until = new Date(); until.setMonth(until.getMonth() + mm);
      txt('p', nf(price)); txt('pm', nf(price / mm)); txt('save', nf(save)); txt('ipm', nf(price / 12));
      txt('until', until.getDate() + ' ' + MW[until.getMonth()] + ' ' + until.getFullYear());
      txt('buy', (gift ? 'Подарить ' : 'Купить ') + term + ' за ' + nf(price));
      txt('title', (inv ? 'Ссылка на ' : 'Яндекс Плюс на ') + term);
      if (inv) { txt('tag', hit ? 'Хит' : ''); vis('tag', hit); vis('savebox', false); vis('insbox', false); vis('untilbox', false); }
      else {
      txt('tag', hit ? 'Хит · выгода ' + pct + '%' : pct >= 5 ? 'Выгода ' + pct + '%' : '');
      vis('tag', hit || pct >= 5); vis('savebox', pct >= 5); vis('insbox', price >= instMin); vis('untilbox', true);
      }
      all('more').forEach(function (a) { a.href = t.getAttribute('data-href'); a.textContent = 'Подробнее о сроке ' + term + ' →'; });
      all('img').forEach(function (i) { i.src = i.src.replace(/plan-\d+\.webp/, 'plan-' + mm + '.webp'); });
      var b = $('[data-buy]', box);
      if (b && inv) { b.setAttribute('data-plan', 'inv' + mm); b.setAttribute('data-price', nf(price)); b.setAttribute('data-buy', 'Ссылка-приглашение на ' + term + (where ? ', ' + where : '')); }
      else if (b) { b.setAttribute('data-plan', 'p' + mm); b.setAttribute('data-price', nf(price)); b.setAttribute('data-buy', (gift ? 'Подарок: промокод' : 'Промокод') + ' Яндекс Плюс на ' + term); }
      return true;
    };
    tabs.forEach(function (t) {
      var i = t.querySelector('i'), m = +t.getAttribute('data-m');
      t.addEventListener('click', function () { pick(m); });
      t.addEventListener('keydown', function (e) {
        var k = tabs.indexOf(t), n = e.key === 'ArrowRight' ? k + 1 : e.key === 'ArrowLeft' ? k - 1 : -1;
        if (n >= 0 && n < tabs.length) { e.preventDefault(); pick(tabs[n].getAttribute('data-m'), true); }
      });
    });
    var sync = function () {
      tabs.forEach(function (t) {
        var m = +t.getAttribute('data-m'), pct = Math.round((one * m - +t.getAttribute('data-price')) * 100 / (one * m)), i = t.querySelector('i');
        if (i && !inv) { i.textContent = '−' + pct + '%'; i.hidden = pct < 5; }
      });
      if (cur) pick(cur.getAttribute('data-m'));
    };
    window.pmTabsSync = sync; window.pmTabsPick = function (m) { return pick(m); };
    pick((tabs.filter(function (x) { return x.getAttribute('aria-selected') === 'true'; })[0] || tabs[0]).getAttribute('data-m'));
  });

  /* Назад со страницы заказа: браузер достаёт страницу из кэша вместе с кнопкой «Отправляем счёт…». Возвращаем кнопкам обычный вид */
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    $$('[data-idle]').forEach(function (b) { b.innerHTML = b.getAttribute('data-idle'); b.disabled = false; b.removeAttribute('data-idle'); });
  });
  /* Связь только через чат-помощника: кнопки с data-chat открывают его (chat.js даёт window.pmChatOpen) */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-chat]');
    if (!a || typeof window.pmChatOpen !== 'function') return;
    e.preventDefault(); window.pmChatOpen();
  });

  /* Страница заказа */
  var op = $('#order-page');
  if (op) {
    var token = location.hash.slice(1);
    var lead = $('[data-z=lead]', op), title = $('[data-z=title]', op), chip = $('[data-z=chip]', op);
    var body = $('[data-z=body]', op), side = $('[data-z=side]', op), base = op.getAttribute('data-base');
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var timer = null, lastState = '';
    var api = function (path, opts) {
      return fetch('/api/orders/' + encodeURIComponent(token) + path, opts).then(function (r) { return r.json().catch(function () { return { error: 'Сервер заказов недоступен' }; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Ошибка'); return j; }); });
    };
    /* Рассрочка Kaspi 0-0-12: оплата по QR. Поля payMethod / qr / installmentMin присылает сервер; старый сервер их не шлёт — тогда блоков нет */
    /* bank_qr — тот же QR Kaspi на любую сумму для оплаты из приложения другого банка */
    var pending = function (o) { return o.status === 'new' && !!o.invoicing; };
    var wantPay = function (o) { return pending(o) ? store.get('pm_pay_' + token) : null; };
    var isBank = function (o) { return o.payMethod === 'bank_qr' || wantPay(o) === 'card'; };
    var isQr = function (o) { return o.payMethod === 'kaspi_qr' || isBank(o) || wantPay(o) === 'installment'; };
    var canRe = function (o) { return !!o.canResend && !pending(o); };
    var qrExpired = function (o) { return isQr(o) && o.status === 'awaiting_payment' && !(o.qr && o.qr.live); };
    var canInst = function (o) { return !isQr(o) && !!o.installmentMin && o.amount >= o.installmentMin; };
    var canBank = function (o) { return !isQr(o) && !!o.installmentMin; };  /* installmentMin есть только у нового сервера, умеющего QR */
    var qrUntil = function (o) {
      var d = o.qr && o.qr.expiresAt ? new Date(o.qr.expiresAt) : null;
      if (!d || isNaN(d)) return '';
      var hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      return new Date().toDateString() === d.toDateString() ? 'до ' + hm : 'до ' + d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).replace(' ', ' ') + ', ' + hm;
    };
    var bankBlock = function (o) {
      var v = '?v=' + encodeURIComponent(o.qr.expiresAt || ''), q = '/api/orders/' + encodeURIComponent(token);
      return '<div class="ordr__qr">' +
        '<figure class="ordr__qrimg"><img src="' + q + '/qr.svg' + v + '" width="220" height="220" alt="QR-код для оплаты"></figure>' +
        '<a class="btn ordr__save ordr__m" href="' + q + '/qr.png' + v + '" download="podpiskomat-qr-' + esc(o.code) + '.png">Сохранить QR в галерею</a>' +
        '<p class="ordr__qrh ordr__m">Со своего экрана QR не отсканировать: сохраните его и выберите из галереи в сканере приложения банка или откройте эту страницу на другом устройстве</p>' +
        '<ol class="ordr__how ordr__qrsteps"><li><span>Откройте приложение своего банка: Halyk, Home Credit, Forte, Freedom или другого</span></li>' +
        '<li><span>Найдите в нём оплату по QR или сканер</span></li>' +
        '<li><span>Отсканируйте этот QR из приложения банка. <b>Не сканируйте обычной камерой телефона</b> — она откроет Kaspi, а не ваш банк</span></li>' +
        '<li><span>Подтвердите оплату — код появится на&nbsp;этой странице</span></li></ol></div>';
    };
    var qrBlock = function (o) {
      if (isBank(o)) return bankBlock(o);
      var src = '/api/orders/' + encodeURIComponent(token) + '/qr.svg?v=' + encodeURIComponent(o.qr.expiresAt || '');
      return '<div class="ordr__qr">' +
        '<a class="btn ordr__kaspi ordr__m" href="' + esc(o.qr.payUrl) + '" rel="noopener"><img src="' + esc(base) + 'assets/brand/kaspi.png" width="26" height="26" alt="">Оплатить в Kaspi</a>' +
        '<figure class="ordr__qrimg"><img src="' + src + '" width="220" height="220" alt="QR-код для оплаты в Kaspi"></figure>' +
        '<ol class="ordr__how ordr__qrsteps ordr__m"><li><span>Нажмите «Оплатить в Kaspi» — откроется приложение Kaspi.kz с&nbsp;этой суммой</span></li><li><span>Выберите «Рассрочка 0‑0‑12»</span></li><li><span>Подтвердите оплату — код&nbsp;появится на&nbsp;этой странице</span></li></ol>' +
        '<ol class="ordr__how ordr__qrsteps ordr__d"><li><span>Откройте приложение Kaspi.kz на&nbsp;телефоне и нажмите «Kaspi QR»</span></li><li><span>Наведите камеру на&nbsp;этот код</span></li><li><span>Выберите «Рассрочка 0‑0‑12» и подтвердите оплату</span></li><li><span>Код появится на&nbsp;этой странице, обновлять её не нужно</span></li></ol></div>';
    };
    var bankOffer = function (o) {
      if (!canBank(o) || o.status !== 'awaiting_payment') return '';
      return card('Нет Kaspi?', '<p>Можно оплатить картой другого банка: покажем QR, его нужно отсканировать в приложении вашего банка. Счёт на номер отменим</p>' +
        '<div class="ordr__btns"><button type="button" class="btn gf__ghost" data-z="tobank">Оплатить картой другого банка</button></div><p class="dlg__err" role="alert" hidden></p>');
    };
    var instOffer = function (o) {
      if (!canInst(o) || o.status !== 'awaiting_payment') return '';
      return card('Удобнее в рассрочку?', '<p>Можно оплатить в рассрочку Kaspi 0‑0‑12: <b class="nw">' + nf(o.amount / 12) + ' × 12</b> месяцев, без переплаты. Счёт на номер отменим, вместо него будет QR</p>' +
        '<div class="ordr__btns"><button type="button" class="btn btn--sun" data-z="toqr">Оплатить в рассрочку</button></div><p class="dlg__err" role="alert" hidden></p>');
    };
    /* шаги заказа: [название, подпись, done / now / bad / ''] */
    var stepsOf = function (o) {
      var st = o.status, paid = ['paid', 'waiting_stock', 'delivered'].indexOf(st) >= 0, sent = st !== 'new' && st !== 'manual_payment';
      if (o.transfer) {
        var chk = st === 'checking', s2 = [['Оформление', '', 'done'], ['Перевод', st === 'expired' ? 'время вышло' : '', paid || chk ? 'done' : st === 'expired' ? 'bad' : st === 'awaiting_payment' ? 'now' : ''],
          ['Чек', chk ? 'проверяем' : '', paid ? 'done' : chk ? 'now' : ''], ['Ссылка выдана', '', st === 'delivered' ? 'done' : paid ? 'now' : '']];
        if (st === 'cancelled' || st === 'fraud') s2.forEach(function (x, i) { if (i && x[2] !== 'done') x[2] = ''; });
        return s2;
      }
      var qrp = isQr(o), qrDead = qrExpired(o);
      var nf404 = canRe(o) && o.invoice && o.invoice.clientNotFound, s = [
        ['Оформление', '', 'done'],
        qrp ? [isBank(o) ? 'QR для оплаты' : 'QR для рассрочки', '', sent && st !== 'invoice_failed' ? 'done' : 'now'] :
        ['Счёт в Kaspi', nf404 ? 'номер не найден' : st === 'manual_payment' ? 'нужен другой способ' : '', nf404 || st === 'manual_payment' ? 'bad' : st === 'invoice_failed' ? 'now' : sent ? 'done' : 'now'],
        ['Оплата', qrDead ? 'QR истёк' : canRe(o) && !nf404 ? 'счёт истёк' : '', paid ? 'done' : qrDead || (canRe(o) && !nf404) ? 'bad' : st === 'awaiting_payment' ? 'now' : ''],
        [o.kind === 'invite' ? 'Ссылка выдана' : 'Код выдан', '', st === 'delivered' ? 'done' : paid ? 'now' : '']
      ];
      if (st === 'cancelled' || st === 'refunded') s.forEach(function (x, i) { if (i && x[2] !== 'done') x[2] = ''; });
      return s;
    };
    /* тонкая полоса прогресса над первой карточкой */
    var barHtml = function (o) {
      var s = stepsOf(o), done = s.filter(function (x) { return x[2] === 'done'; }).length, cur = s.filter(function (x) { return x[2] === 'now' || x[2] === 'bad'; })[0];
      var all = done === s.length, bad = cur && cur[2] === 'bad';
      var t = all ? 'Готово' : cur ? 'Шаг ' + (s.indexOf(cur) + 1) + ' из ' + s.length + ' · ' + cur[0] : 'Заказ закрыт';
      var wd = all ? 100 : cur ? done / s.length * 100 + 8 : done / s.length * 100;
      return '<div class="ordr__bar' + (bad ? ' is-bad' : '') + (!all && !cur ? ' is-off' : '') + '"><p>' + t + '</p><span><i style="width:' + Math.round(wd) + '%"></i></span></div>';
    };
    var card = function (t, inner, mod, bar) {
      return '<div class="ordr__card' + (mod ? ' ordr__card--' + mod : '') + '">' + (bar || '') + '<h2 class="ordr__t">' + t + '</h2>' + inner + '</div>';
    };
    var how = function (items) { return '<ol class="ordr__how">' + items.map(function (x) { return '<li><span>' + x + '</span></li>'; }).join('') + '</ol>'; };
    var wait = function (t) { return '<p class="ordr__wait"><span aria-hidden="true"></span>' + t + '</p>'; };
    /* Ссылка-приглашение: открыть одной кнопкой (сразу в Яндексе) или скопировать */
    var invBox = function (inv) {
      var link = /^https:\/\//.test(inv.link || '') ? inv.link : '', d = function (x) { return new Date(x).toLocaleDateString('ru-RU'); };
      var short = link.replace(/^https:\/\//, '').replace(/^(.{34}).+$/, '$1…');
      return '<div class="ordr__inv"><div class="ordr__invh"><img src="' + base + 'assets/brand/yandex-plus.svg" alt="" width="40" height="40">' +
        '<div><b>Приглашение в семью Яндекс Плюс</b><span>Место до ' + d(inv.endsAt) + '</span></div></div>' +
        '<a class="btn btn--sun ordr__invgo" href="' + esc(link) + '" target="_blank" rel="noopener">Принять приглашение</a>' +
        '<button type="button" class="ordr__invcp" data-cp="' + esc(link) + '"><span class="ordr__invl">' + esc(short) + '</span><span class="ordr__invb">Скопировать</span></button>' +
        (inv.linkExpiresAt ? '<p class="ordr__invn">Примите до ' + d(inv.linkExpiresAt) + '. Откройте ссылку в том Яндекс ID, где нужен Плюс</p>' : '<p class="ordr__invn">Откройте ссылку в том Яндекс ID, где нужен Плюс</p>') +
        '</div>';
    };
    var codeBox = function (v) { return '<div class="ordr__code"><code data-z="code">' + esc(v) + '</code><button type="button" class="btn btn--sun" data-z="copy">Скопировать</button></div>'; };
    var ticketBlock = function (o) {
      if (o.status !== 'delivered') return '';
      var what = o.kind === 'invite' ? 'Ссылка не работает?' : 'Код не сработал?';
      if (o.ticket && (o.ticket.status === 'new' || o.ticket.status === 'in_work'))
        return card('Обращение принято', '<p>Проверим и ответим здесь и в Telegram, обычно в течение часа в рабочее время. Страница обновится сама</p>' + wait('Проверяем обращение'));
      var res = o.ticket && o.ticket.resolution ? '<p class="ordr__res">' + esc(o.ticket.status === 'approved' ? 'Код заменён — новый код выше' : o.ticket.resolution) + '</p>' : '';
      return res + '<details class="ordr__help"><summary><span>' + what + ' Заменим <span class="nw">по гарантии</span></span><i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m9 6 6 6-6 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></i></summary>' +
        '<form id="ticket-form" class="ordr__tf"><label class="ordr__f"><span>Что произошло</span><textarea name="message" class="ym-disable-keys ym-hide-content" rows="3" required placeholder="Например: «Промокод уже активирован» при вводе на plus.yandex.kz/gift"></textarea></label>' +
        '<label class="ordr__f"><span>Скриншот ошибки <em>необязательно</em></span><input type="file" name="screenshot" accept="image/*"></label>' +
        '<p class="dlg__err" role="alert" hidden></p><button class="btn btn--sun" type="submit">Отправить на проверку</button>' +
        '<p class="ordr__small">Заменим код после проверки, обычно в течение часа. Скриншот ускорит проверку</p></form></details>';
    };
    var giftBlock = function (o) {
      if (!o.isGift || o.status !== 'delivered' || !o.promoCode) return '';
      var occ = '<button type="button" class="gf__occ" data-occ="bday" aria-pressed="true">День рождения</button><button type="button" class="gf__occ" data-occ="ny" aria-pressed="false">Новый год</button><button type="button" class="gf__occ" data-occ="other" aria-pressed="false">Другой повод</button>';
      var picked = !!store.get('pm_gift_' + token);
      var gform = '<div class="gf__form"><div class="gf__f"><span>Повод</span><div class="gf__occs" role="group" aria-label="Повод">' + occ + '</div></div>' +
        '<div class="gf__f"><span>Дизайн</span><div class="gf__dzs" data-designs role="group" aria-label="Дизайн открытки"></div></div>' +
        '<label class="gf__f"><span>Кому <em>необязательно</em></span><input name="to" maxlength="24" placeholder="Например, Айгерим"></label>' +
        '</div>';
      var btns = '<div class="gf__btns"><button type="button" class="btn btn--sun" data-o="png">Скачать картинку</button><button type="button" class="btn gf__ghost" data-o="pdf">Скачать PDF</button><button type="button" class="btn gf__ghost" data-o="share">Поделиться</button></div>' +
        '<p class="gf__note">Отправьте открытку получателю в WhatsApp или Telegram, или распечатайте. В PDF код можно выделить и скопировать</p>';
      return card(picked ? 'Ваша открытка с кодом' : 'Открытка с кодом', '<p>' + (picked ? 'Открытка, которую вы выбрали, — код уже на ней. Скачайте и отправьте получателю' : 'Код уже на открытке. Выберите повод и дизайн, при желании впишите имя и скачайте') + '</p>' +
        '<div class="gf__maker gf__maker--order" data-gift data-base="' + esc(base) + '" data-code="' + esc(o.promoCode) + '" data-term="' + esc(o.plan) + '">' +
        '<canvas class="giftcard" width="1200" height="630" role="img" aria-label="Открытка с промокодом"></canvas>' +
        (picked ? btns + '<details class="gf__edit"><summary>Изменить повод, дизайн или имя</summary>' + gform + '</details>' : gform + btns) +
        '</div>', 'gift');
    };
    var sideHtml = function (o) {
      var rows = [['Номер заказа', esc(o.code)], ['Подписка', esc(o.plan)], ['Сумма', o.transfer ? esc(o.transfer.amountText) : nf(o.amount)]];
      if (o.transfer && o.transfer.details) rows.push(['Оплата', esc(o.transfer.details.label)]);
      if (o.phone) rows.push(['Телефон', '<span class="nw">' + esc(o.phone) + '</span>']);
      if (o.isGift) rows.push(['Формат', 'В подарок, с открыткой']);
      if (isQr(o)) rows.push(['Оплата', isBank(o) ? 'Картой другого банка по QR' : 'Рассрочка Kaspi 0‑0‑12']);
      var h = '<div class="ordr__box"><h2 class="ordr__bt">Детали заказа</h2><dl class="ordr__dl">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl></div>';
      if (o.bot && !o.telegramLinked) h += '<div class="ordr__box ordr__box--tg"><h2 class="ordr__bt">Код и напоминания в Telegram</h2><p>Бот пришлёт код, замену и напомнит, когда подписку пора продлить</p>' +
        '<a class="btn ordr__tgb" target="_blank" rel="noopener" href="https://t.me/' + esc(o.bot) + '?start=o_' + esc(token) + '">Открыть бота</a></div>';
      else if (o.telegramLinked) h += '<div class="ordr__box ordr__box--tg"><h2 class="ordr__bt">Telegram подключён</h2><p>Код и напоминания придут туда</p></div>';
      h += '<p class="ordr__foot">Сохраните ссылку на эту страницу: по ней всегда видно код и статус. Вопрос по заказу — <a href="' + base + 'kontakty/" data-chat>напишите в поддержку</a> и укажите номер <span class="nw">' + esc(o.code) + '</span></p>';
      return h;
    };
    var render = function (o) {
      var st = o.status, nf404 = canRe(o) && o.invoice && o.invoice.clientNotFound, h = '', t = 'Ваш заказ', l = '', bar = barHtml(o);
      var inst12 = '<span class="nw">' + nf(o.amount / 12) + ' × 12</span> месяцев';
      var bk = isBank(o), tr = o.transfer;
      if (tr && (st === 'awaiting_payment' || st === 'expired') && tr.details) {
        t = 'Переведите ' + tr.amountText;
        l = 'Переведите <b class="nw">' + esc(tr.amountText) + '</b> по реквизитам ниже и загрузите чек. Ссылка-приглашение появится здесь сразу после чека';
        var req = '<dl class="ordr__req">' + [['Сумма', tr.amountText, String(tr.amount)]].concat(tr.details.rows.map(function (r) { return [r.label, r.value]; })).map(function (r) {
          return '<div><dt>' + esc(r[0]) + '</dt><dd><code>' + esc(r[1]) + '</code><button type="button" class="ordr__cp" data-cp="' + esc(r[2] || r[1]) + '">Скопировать</button></dd></div>'; }).join('') + '</dl>';
        var ppBtn = /^https:\/\/paypal\.me\//.test(tr.details.payUrl || '')
          ? '<a class="btn btn--sun ordr__paypal" href="' + esc(tr.details.payUrl) + '" target="_blank" rel="noopener">Оплатить ' + esc(tr.amountText) + ' в PayPal</a><p class="ordr__small">Откроется PayPal с этой суммой. После оплаты загрузите чек ниже</p>' : '';
        h += card(esc(tr.details.label) + ': реквизиты', ppBtn + req +
          (tr.details.note ? '<p class="ordr__warn">' + esc(tr.details.note) + '</p>' : '') +
          '<p class="ordr__small">Переведите ровно эту сумму одним платежом. Комментарий к переводу не нужен</p>', 'req', bar);
        h += card('Перевели? Загрузите чек', '<form id="receipt-form" class="ordr__tf"><label class="ordr__f"><span>Чек или скриншот перевода</span><input type="file" name="receipt" accept="image/*,application/pdf" required></label>' +
          '<p class="dlg__err" role="alert" hidden></p><button class="btn btn--sun" type="submit">Отправить чек</button>' +
          '<p class="ordr__small">На чеке должны быть видны сумма, дата и получатель. Ссылка появится здесь сразу, оплату проверим в течение дня</p></form>');
      } else if (tr && st === 'checking') {
        t = 'Проверяем оплату';
        l = 'Чек получили. Как только проверим перевод, ссылка-приглашение появится здесь и в Telegram';
        h += card('Проверяем перевод', '<p>Обычно до часа в рабочее время. Страницу обновлять не нужно</p>' + wait('Проверяем перевод'), '', bar);
      } else if (st === 'delivered' && o.invite && !o.invite.link) {
        t = 'Готовим новую ссылку';
        l = 'Прежняя ссылка больше не действует. Новая появится здесь и в Telegram, обычно в течение часа в рабочее время';
        h += card('Новая ссылка-приглашение', wait('Готовим новую ссылку'), '', bar);
      } else if (isQr(o) && st === 'new') {
        t = bk ? 'Готовим QR для оплаты' : 'Готовим QR для рассрочки';
        l = 'QR на <b>' + nf(o.amount) + '</b> появится здесь через несколько секунд';
        h += card('Готовим QR…', '<p>Страницу обновлять не нужно: как только QR будет готов, здесь появится кнопка оплаты</p>' + wait('Создаём QR в Kaspi…'), '', bar);
      } else if (isQr(o) && st === 'awaiting_payment' && o.qr && o.qr.live) {
        t = bk ? 'Оплатите в приложении своего банка' : 'Оплатите в рассрочку Kaspi';
        l = bk ? 'Отсканируйте QR на <b>' + nf(o.amount) + '</b> в приложении банка, которым хотите оплатить. Код появится здесь сразу после оплаты'
          : 'Рассрочка 0‑0‑12 на <b>' + nf(o.amount) + '</b>: ' + inst12 + '. Код появится здесь сразу после оплаты';
        var until = qrUntil(o);
        h += card(bk ? 'Оплата картой другого банка' : 'Оплата в рассрочку', qrBlock(o) + wait('Ждём оплату' + (until ? ' · QR действует ' + until : '')), 'qr', bar);
      } else if (isQr(o) && st === 'awaiting_payment') {
        t = 'QR истёк';
        l = 'QR для оплаты' + (bk ? '' : ' в рассрочку') + ' больше не действует. Создадим новый — сумма та же, <b>' + nf(o.amount) + '</b>';
        h += card('Создадим новый QR', '<div class="ordr__btns"><button type="button" class="btn btn--sun" data-z="newqr"' + (bk ? ' data-purpose="bank"' : '') + '>Новый QR</button></div><p class="dlg__err" role="alert" hidden></p>', '', bar);
      } else if (canRe(o)) {
        t = nf404 ? 'Номер не найден в Kaspi' : 'Счёт истёк';
        l = nf404 ? 'На номере <span class="nw">' + esc(o.phone) + '</span> нет Kaspi. Укажите номер, на котором установлено приложение Kaspi.kz' : 'Счёт действовал 30 минут. Отправим новый — оплатите его в приложении Kaspi.kz';
        h += card(nf404 ? 'Укажите другой номер' : 'Отправим новый счёт',
          '<form id="resend-form" class="ordr__rf">' + (nf404 ? '<input type="tel" name="phone" class="inp ym-disable-keys ym-hide-content" inputmode="tel" autocomplete="tel" placeholder="7__ ___ __ __" required aria-label="Номер с Kaspi, после +7">' : '') +
          '<button class="btn btn--sun" type="submit">Отправить счёт заново</button></form><p class="dlg__err" role="alert" hidden></p>', '', bar);
      } else if (st === 'new' && (o.invoicing || !o.canResend)) {
        t = 'Выставляем счёт в Kaspi';
        l = 'Счёт на <b>' + nf(o.amount) + '</b> придёт на номер <span class="nw">' + esc(o.phone) + '</span> через несколько секунд';
        h += card('Выставляем счёт…', '<p>Страницу обновлять не нужно: как только счёт уйдёт, здесь появится инструкция по оплате</p>' + wait('Выставляем счёт в Kaspi…'), '', bar);
      } else if (st === 'awaiting_payment') {
        t = 'Оплатите счёт в Kaspi';
        l = 'Счёт на <b>' + nf(o.amount) + '</b> отправлен на номер <span class="nw">' + esc(o.phone) + '</span>. Код появится здесь сразу после оплаты';
        h += card('Как оплатить', how(['Откройте приложение Kaspi.kz', 'Нажмите на уведомление о счёте или откройте «Платежи» → «Счета на оплату»', 'Оплатите — страница обновится сама']) + wait('Ждём оплату · счёт действует 30 минут'), '', bar);
        h += instOffer(o) + bankOffer(o);
      } else if (st === 'paid' || st === 'waiting_stock') {
        var ws = st === 'waiting_stock', what = o.kind === 'invite' ? 'ссылку-приглашение' : 'код';
        t = 'Оплата получена';
        l = ws ? 'Готовим ' + what + ': обычно это занимает до часа в рабочее время' : 'Выдаём ' + what + ', это займёт несколько секунд';
        h += card(ws ? 'Готовим ваш ' + (o.kind === 'invite' ? 'доступ' : 'код') : 'Выдаём код',
          '<p>' + (ws ? 'Пришлём сюда и в Telegram, как только будет готово. Деньги уже у нас, заказ не потеряется' : 'Страницу обновлять не нужно') + '</p>' + wait(ws ? 'Готовим, до часа в рабочее время' : 'Секунду…'), '', bar);
      } else if (st === 'delivered' && o.promoCode) {
        t = o.isGift ? 'Подарок готов' : 'Ваш промокод готов';
        l = o.isGift ? (store.get('pm_gift_' + token) ? 'Код уже на открытке, которую вы выбрали: скачайте её и отправьте получателю' : 'Код уже на открытке: выберите дизайн, скачайте и отправьте получателю') : 'Скопируйте код и активируйте его на plus.yandex.kz/gift в своём Яндекс ID';
        h += card('Промокод', codeBox(o.promoCode) +
          how(['Откройте <a href="https://plus.yandex.kz/gift" target="_blank" rel="noopener">plus.yandex.kz/gift</a> и войдите в свой Яндекс ID', 'Вставьте код и нажмите «Активировать»']) +
          '<a class="ordr__more" href="' + base + 'pomoshch/aktivaciya-promokoda/">Подробная инструкция с картинками →</a>', 'code', bar);
      } else if (st === 'delivered' && o.invite) {
        t = 'Ссылка-приглашение готова';
        l = 'Откройте ссылку и примите приглашение своим Яндекс ID. Срок — до ' + new Date(o.invite.endsAt).toLocaleDateString('ru-RU');
        h += card('Ссылка-приглашение', invBox(o.invite) + '<a class="ordr__more" href="' + base + 'priglashenie-v-yandex-plus/kak-prinyat/">Как принять приглашение →</a>', 'code', bar);
      } else if (st === 'delivered') {
        t = 'Заказ выполнен';
        h += card('Заказ выполнен', '<p>Если что-то не так — напишите в <a href="' + base + 'kontakty/" data-chat>поддержку</a></p>', '', bar);
      } else if (st === 'manual_payment') {
        t = 'Свяжемся для оплаты';
        l = 'Номер <span class="nw">' + esc(o.phone) + '</span> не казахстанский, поэтому счёт в Kaspi отправить нельзя';
        h += card('Предложим способ оплаты', '<p>Напишем вам в рабочее время. Чтобы ответ пришёл быстрее, подключите Telegram ниже</p>', '', bar);
      } else if (st === 'invoice_failed') {
        if (isQr(o)) {
          t = 'QR задерживается';
          l = 'Не получилось создать QR в Kaspi. Мы уже разбираемся';
          h += card('Создадим QR повторно', '<p>Обновлять страницу не нужно: как только QR будет готов, здесь появится инструкция по оплате</p>' + wait('Создаём QR'), '', bar);
        } else {
        t = 'Счёт задерживается';
        l = 'Не получилось отправить счёт в Kaspi. Мы уже разбираемся';
        h += card('Отправим счёт повторно', '<p>Обновлять страницу не нужно: как только счёт уйдёт, здесь появится инструкция по оплате</p>' + wait('Отправляем счёт'), '', bar);
        }
      } else if (st === 'cancelled' || st === 'refunded' || st === 'fraud') {
        t = o.statusText || 'Заказ отменён';
        l = 'Заказ <span class="nw">' + esc(o.code) + '</span> закрыт';
        h += card('Если это ошибка, напишите нам', '<p>Укажите номер заказа <span class="nw">' + esc(o.code) + '</span> — разберёмся</p><div class="ordr__btns"><a class="btn btn--sun" href="' + base + 'kontakty/" data-chat>Написать в поддержку</a><a class="btn gf__ghost" href="' + base + 'tarify/">Оформить новый заказ</a></div>', '', bar);
      }
      h += giftBlock(o) + ticketBlock(o);
      var state = JSON.stringify(o);
      if (state === lastState) return;
      lastState = state;
      title.textContent = t;
      title.classList.toggle('is-bad', !!(canRe(o) || st === 'manual_payment' || qrExpired(o)));
      lead.innerHTML = l || esc(o.plan) + ' · ' + (o.transfer ? esc(o.transfer.amountText) : nf(o.amount));
      chip.hidden = false; chip.textContent = 'Заказ ' + o.code + (o.isGift ? ' · в подарок' : '');
      body.innerHTML = h;
      side.innerHTML = sideHtml(o);
      bindOrder(o);
    };
    var bindOrder = function (o) {
      $$('[data-gift]', body).forEach(window.pmGiftCard);
      $$('[data-cp]', body).forEach(function (b) {
        b.addEventListener('click', function () {
          var v = b.getAttribute('data-cp');
          var lb = $('.ordr__invb', b) || b;
          /* запасной путь, если браузер не дал доступ к буферу: временное поле и команда «копировать» */
          var legacy = function () {
            var ta = document.createElement('textarea'); ta.value = v; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
            document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (x) {} ta.remove();
            if (!ok) throw new Error('copy');
          };
          (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).catch(legacy)
            .then(function () { lb.textContent = 'Скопировано'; }, function () { lb.textContent = 'Выделите и скопируйте'; });
        });
      });
      var rcf = $('#receipt-form', body);
      if (rcf) rcf.addEventListener('submit', function (e) {
        e.preventDefault();
        var err = $('.dlg__err', rcf), btn = $('button[type=submit]', rcf), f = rcf.receipt.files[0];
        if (!f) return showErr(err, 'Прикрепите чек: скриншот или PDF');
        if (f.size > 8 * 1024 * 1024) return showErr(err, 'Файл больше 8 МБ. Сделайте скриншот чека');
        showErr(err, ''); btn.disabled = true; btn.textContent = 'Отправляем…';
        var fd = new FormData(); fd.append('receipt', f);
        fetch('/api/orders/' + encodeURIComponent(token) + '/receipt', { method: 'POST', body: fd })
          .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Не получилось отправить чек'); return j; }); })
          .then(function (j) { lastState = ''; render(j); }, function (x) { showErr(err, x.message); btn.disabled = false; btn.textContent = 'Отправить чек'; });
      });
      var copy = $('[data-z=copy]', body);
      if (copy) copy.addEventListener('click', function () {
        var t = $('[data-z=code]', body).textContent;
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { copy.textContent = 'Скопировано'; }, function () { copy.textContent = 'Выделите и скопируйте'; });
      });
      var rf = $('#resend-form', body);
      if (rf) {
        $$('input[type=tel]', rf).forEach(telWrap);
        rf.addEventListener('submit', function (e) {
          e.preventDefault();
          var err = rf.nextElementSibling, btn = $('button', rf), tc = rf.phone ? telCheck(rf.phone) : {};
          if (tc.err) return showErr(err, tc.err);
          btn.disabled = true;
          api('/resend', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rf.phone ? { phone: tc.digits } : {}) })
            .then(function (j) { lastState = ''; render(j); poll(); })
            .catch(function (x) { showErr(err, x.message); btn.disabled = false; });
        });
      }
      $$('[data-z=newqr], [data-z=toqr], [data-z=tobank]', body).forEach(function (b) {
        b.addEventListener('click', function () {
          var err = $('.dlg__err', b.closest('.ordr__card')), txt = b.textContent, z = b.getAttribute('data-z');
          var bank = z === 'tobank' || b.getAttribute('data-purpose') === 'bank';
          b.disabled = true; b.textContent = z === 'newqr' ? 'Создаём QR…' : bank ? 'Готовим QR…' : 'Переходим на рассрочку…';
          api('/qr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: bank ? '{"purpose":"bank"}' : '{}' })
            .then(function (j) { lastState = ''; render(j); load(); })
            .catch(function (x) { showErr(err, x.message); b.disabled = false; b.textContent = txt; });
        });
      });
      var tf = $('#ticket-form', body);
      if (tf) tf.addEventListener('submit', function (e) {
        e.preventDefault();
        var err = $('.dlg__err', tf), btn = $('button', tf);
        btn.disabled = true; btn.textContent = 'Отправляем…';
        api('/ticket', { method: 'POST', body: new FormData(tf) })
          .then(function (j) { lastState = ''; render(j); load(); })
          .catch(function (x) { showErr(err, x.message); btn.disabled = false; btn.textContent = 'Отправить на проверку'; });
      });
    };
    /* опрос: живые статусы — часто; при сбое сети — повтор с нарастающей паузой 2→4→8…30 с, ошибку не показываем;
       вернулись на вкладку (из Kaspi), появилась сеть — проверяем сразу */
    /* Google Ads: «Покупка» один раз на заказ, когда он выдан. Номер заказа в transaction_id — защита от двойного счёта у Google,
       отметка в localStorage — чтобы не слать повторно при новом открытии страницы. Тестовые заказы не считаем */
    var purchase = function (o) {
      if (o.status !== 'delivered' || o.kind === 'test' || !window.PM_GADS_PURCHASE || typeof window.gtag !== 'function') return;
      var k = 'pm_conv_' + o.code;
      try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { /* без localStorage дубли отсечёт transaction_id */ }
      window.gtag('event', 'conversion', { send_to: window.PM_GADS_PURCHASE, value: Number(o.amount) || 0, currency: 'KZT', transaction_id: String(o.code) });
    };
    var fails = 0, loaded = false;
    var load = function () {
      clearTimeout(timer);
      return api('').then(function (o) {
        fails = 0; loaded = true;
        render(o);
        purchase(o);
        var fast = o.status === 'new' && (o.invoicing || !o.canResend);
        var live = fast || ['awaiting_payment', 'paid', 'waiting_stock', 'invoice_failed'].indexOf(o.status) >= 0 || (o.ticket && (o.ticket.status === 'new' || o.ticket.status === 'in_work'));
        if (live) timer = setTimeout(load, fast ? 2500 : o.status === 'awaiting_payment' || o.status === 'paid' ? 4000 : 20000);
      }).catch(function (x) {
        if (x.message === 'Заказ не найден') { lead.textContent = 'Заказ не найден. Проверьте ссылку.'; return; }
        fails++;
        timer = setTimeout(load, Math.min(30000, 1000 * Math.pow(2, fails)));
        if (!loaded && fails >= 6) lead.textContent = 'Нет связи с сервером. Страница продолжает пробовать сама';
      });
    };
    var wake = function () { if (document.visibilityState !== 'hidden' && token) { fails = 0; load(); } };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    var poll = load;
    if (!token) {
      var list = store.get('pm_orders') || [];
      if (list[0]) { location.hash = list[0]; token = list[0]; load(); }
      else lead.textContent = 'Ссылка на заказ — в сообщении после оформления. Если потеряли её, напишите в поддержку.';
    } else load();
    window.addEventListener('hashchange', function () { token = location.hash.slice(1); lastState = ''; load(); });
  }

  /* Калькулятор срока: data-calc='{"official":2499,"prices":{"3":7490,...}}' */
  $$('[data-calc]').forEach(function (box) {
    var cfg = JSON.parse(box.getAttribute('data-calc'));
    var buy = $('[data-buy]', box);
    var set = function (m) {
      var price = cfg.prices[m], off = cfg.official * m, save = off - price;
      var until = new Date(); until.setMonth(until.getMonth() + Number(m));
      var o = function (k, v) { var el = $('[data-o=' + k + ']', box); if (el) el.textContent = v; };
      o('price', nf(price));
      o('term', m + ' ' + plural(Number(m)));
      o('pm', nf(price / m));
      o('off', nf(off));
      o('save', save > 50 ? nf(save) + ' (−' + Math.round(save * 100 / off) + '%)' : 'как у Яндекса, но без карты и автопродления');
      o('until', until.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s(?=г\.$)/, ' '));
      if (buy) { buy.setAttribute('data-buy', 'Промокод Яндекс Плюс на ' + m + ' ' + plural(Number(m))); buy.setAttribute('data-price', nf(price)); buy.setAttribute('data-plan', 'p' + m); }
    };
    $$('[data-m]', box).forEach(function (b) {
      b.addEventListener('click', function () { press(box, b); set(b.getAttribute('data-m')); });
    });
    var start = $('[data-m][aria-pressed=true]', box);
    if (start) set(start.getAttribute('data-m'));
  });

  /* Фильтр карточек: кнопки data-show, карточки data-kind */
  $$('[data-filter]').forEach(function (box) {
    $$('[data-show]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        press(box, b);
        var k = b.getAttribute('data-show');
        $$('[data-kind]', box).forEach(function (c) { c.hidden = k !== 'all' && c.getAttribute('data-kind') !== k; });
      });
    });
  });

  /* Вкладки-мастера: role=tab + aria-controls */
  $$('[data-tabs]').forEach(function (box) {
    var tabs = $$('[role=tab]', box);
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        tabs.forEach(function (x) {
          var on = x === t;
          x.setAttribute('aria-selected', on ? 'true' : 'false');
          x.tabIndex = on ? 0 : -1;
          var p = document.getElementById(x.getAttribute('aria-controls'));
          if (p) p.hidden = !on;
        });
      });
      t.addEventListener('keydown', function (e) {
        var i = tabs.indexOf(t), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
        if (n === null) return;
        var next = tabs[(n + tabs.length) % tabs.length]; next.focus(); next.click();
      });
    });
  });

  /* Семья: цена на человека */
  $$('[data-family]').forEach(function (box) {
    var cfg = JSON.parse(box.getAttribute('data-family'));
    var r = $('input[type=range]', box);
    var upd = function () {
      var n = Number(r.value);
      $('[data-o=n]', box).textContent = n === 1 ? 'только вы' : 'вы и ещё ' + (n - 1);
      $('[data-o=off]', box).textContent = nf(cfg.official / n);
      $('[data-o=our]', box).textContent = nf(cfg.our / n);
    };
    r.addEventListener('input', upd); upd();
  });

  /* Страны приглашений */
  $$('[data-countries]').forEach(function (box) {
    var out = $('[data-o=country]', box);
    $$('[data-c]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        press(box, b);
        var d = JSON.parse(b.getAttribute('data-c'));
        $('[data-o=cname]', out).textContent = d.name;
        $('[data-o=cmusic]', out).textContent = d.music;
        $('[data-o=ckp]', out).textContent = d.kp;
        $('[data-o=cnote]', out).textContent = d.note;
        out.hidden = false;
      });
    });
  });

  /* Квиз подбора: правила описаны на странице в разделе «Как мы подбираем» */
  $$('[data-quiz]').forEach(function (box) {
    var Q = [
      { id: 'where', q: 'Какой у вас аккаунт Яндекса?', a: [['kz', 'Казахстанский'], ['other', 'Другой страны']] },
      { id: 'for', q: 'Для чего вам Плюс в первую очередь?', when: function (s) { return s.where === 'kz'; }, a: [['station', 'Станция и Алиса'], ['music', 'Музыка'], ['movies', 'Кино и сериалы'], ['all', 'Всё сразу']] },
      { id: 'who', q: 'Сколько человек будет пользоваться?', when: function (s) { return s.where === 'kz'; }, a: [['one', 'Только я'], ['family', '2–4 человека']] },
      { id: 'gift', q: 'Это подарок?', when: function (s) { return s.where === 'kz'; }, a: [['no', 'Нет, для себя'], ['yes', 'Да, в подарок']] }
    ];
    var state = {}, i = 0;
    var qEl = $('.quiz__q', box), opts = $('.choice', box), bar = $('.quiz__bar i', box), res = $('.quiz__res', box), back = $('[data-q=back]', box);
    var visible = function () { return Q.filter(function (q) { return !q.when || q.when(state); }); };
    var render = function () {
      var list = visible();
      if (i >= list.length) return result();
      var q = list[i];
      res.hidden = true; opts.hidden = false; qEl.hidden = false;
      qEl.textContent = q.q;
      bar.style.transform = 'scaleX(' + (i / list.length).toFixed(3) + ')';
      opts.innerHTML = '';
      q.a.forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'opt'; b.textContent = a[1];
        b.addEventListener('click', function () { state[q.id] = a[0]; i++; render(); });
        opts.appendChild(b);
      });
      back.hidden = i === 0;
    };
    var result = function () {
      bar.style.transform = 'scaleX(1)'; opts.hidden = true; qEl.hidden = true; back.hidden = false; res.hidden = false;
      var abroad = state.where !== 'kz', go0 = $('[data-o=go]', res);
      go0.hidden = abroad;
      if (abroad) {
        $('[data-o=title]', res).textContent = 'Промокод не подойдёт вашему аккаунту';
        $('[data-o=why]', res).innerHTML = '<p>Промокоды для Казахстана работают только на казахстанском аккаунте Яндекса. Где вы при этом находитесь, неважно, но на аккаунт другой страны код не встанет.</p>';
        $('[data-o=warn]', res).innerHTML = '';
        var mb = $('[data-o=more]', res); mb.href = (box.getAttribute('data-base') || '/') + 'pomoshch/aktivaciya-promokoda/'; mb.textContent = 'Как проверить аккаунт';
        return;
      }
      var long = state.who === 'family' || state['for'] === 'all';
      var term = abroad ? (long ? 36 : 12) : (long ? 12 : (state['for'] === 'station' ? 12 : 6));
      var t = abroad ? 'Ссылка-приглашение на ' + term + ' ' + plural(term) : 'Промокод Яндекс Плюс на ' + term + ' ' + plural(term);
      var why = [], warn = [];
      if (abroad) {
        why.push('Промокоды для Казахстана работают только на казахстанском аккаунте Яндекса, поэтому для аккаунта другой страны удобнее ссылка-приглашение: она подключает Плюс на один аккаунт без ввода кода.');
        if (state.where === 'by' || state.where === 'ru') warn.push('Алиса Плюс в вашей стране продаётся отдельно и в Яндекс Плюс не входит.');
      } else {
        why.push('Подойдёт промокод: он работает на любом казахстанском аккаунте — и если Плюса не было, и если подписка уже есть. Оплата в Kaspi, код на странице заказа, активация на plus.yandex.kz/gift.');
      }
      if (state['for'] === 'station') warn.push('Активируйте код на тот Яндекс ID, к которому привязана Станция, — иначе Алиса не увидит подписку.');
      if (state.who === 'family') why.push('В подписку можно добавить до трёх близких. Каждому нужен свой Яндекс ID — тогда у всех будут свои рекомендации.');
      if (state.who === 'family' && abroad) warn.push('Одна ссылка-приглашение подключает Плюс на один аккаунт. Для каждого члена семьи нужна своя ссылка.');
      if (state.gift === 'yes') why.push(abroad ? 'Это подарок — ссылку-приглашение можно передать: получатель откроет её своим аккаунтом.' : 'Это подарок — на странице «Подарить» можно сделать открытку и отправить код вместе с ней.');
      $('[data-o=title]', res).textContent = t;
      $('[data-o=why]', res).innerHTML = why.map(function (w) { return '<p>' + w + '</p>'; }).join('');
      $('[data-o=warn]', res).innerHTML = warn.map(function (w) { return '<p class="quiz__warn">' + w + '</p>'; }).join('');
      var go = $('[data-o=go]', res);
      var tb = $('.od__term[data-plan="p' + term + '"]');
      go.setAttribute('data-buy', (state.gift === 'yes' ? 'Подарок: промокод' : 'Промокод') + ' Яндекс Плюс на ' + term + ' ' + plural(term));
      go.setAttribute('data-plan', 'p' + term);
      go.setAttribute('data-price', tb ? tb.getAttribute('data-price') : '');
      go.textContent = 'Купить ' + term + ' ' + plural(term) + (tb ? ' за ' + tb.getAttribute('data-price') : '');
      var more = $('[data-o=more]', res);
      var base = box.getAttribute('data-base') || '/';
      var link = abroad ? ['priglashenie-v-yandex-plus/', 'Как работает приглашение'] : state.gift === 'yes' ? ['podarit-yandex-plus/', 'Как подарить'] : state['for'] === 'station' ? ['yandex-plus-dlya-alisy/', 'Плюс для Станции'] : state['for'] === 'music' ? ['yandex-muzyka/', 'Яндекс Музыка'] : ['pomoshch/aktivaciya-promokoda/', 'Как активировать код'];
      more.href = base + link[0]; more.textContent = link[1];
    };
    back.addEventListener('click', function () { if (i > 0) { i = Math.min(i, visible().length) - 1; } render(); });
    $('[data-q=restart]', box).addEventListener('click', function () { state = {}; i = 0; render(); });
    render();
  });

  /* Открытка к подарку: рисуем на canvas и даём скачать PNG */
  /* Открытка к подарку: 3 повода × 6 дизайнов. На странице «В подарок» — пример, на странице заказа — с кодом: PNG, PDF, «Поделиться» */
  var GIFT_THEMES = {
    violet: ['#9B5CFF', '#4B2FD8', '#FFFFFF', 'rgba(255,255,255,.78)', '#FFD23F', 'rgba(255,255,255,.16)'],
    pink: ['#FF6A8E', '#A743F5', '#FFFFFF', 'rgba(255,255,255,.82)', '#FFE27A', 'rgba(255,255,255,.18)'],
    night: ['#3A2378', '#0E0A22', '#FFFFFF', 'rgba(255,255,255,.72)', '#FF6FB5', 'rgba(255,255,255,.1)'],
    sun: ['#FFEBA0', '#FFC94A', '#1B1640', 'rgba(27,22,64,.72)', '#8341EF', 'rgba(27,22,64,.08)']
  };
  var GIFT_PICS = { gift: 'gift-hero.webp', robot: 'robot-dark.webp', alice: 'alice-card.webp' };
  var GIFT_OCCS = {
    bday: { head: function (n) { return n ? 'С днём рождения, ' + n + '!' : 'С днём рождения!'; }, msg: 'Пусть этот год будет полон любимой музыки, хороших фильмов и книг',
      designs: [['pink', 'gift'], ['violet', 'gift'], ['sun', 'robot'], ['pink', 'robot'], ['night', 'alice'], ['sun', 'gift']] },
    ny: { head: function (n) { return n ? 'С Новым годом, ' + n + '!' : 'С Новым годом!'; }, msg: 'Пусть новый год звучит любимой музыкой, а вечера будут с хорошим кино',
      designs: [['night', 'gift'], ['night', 'alice'], ['violet', 'robot'], ['violet', 'gift'], ['pink', 'alice'], ['night', 'robot']] },
    other: { head: function (n) { return n ? 'Для ' + n : 'Подарок для тебя'; }, msg: 'Музыка, кино и книги — пусть будет больше хороших моментов',
      designs: [['violet', 'gift'], ['violet', 'alice'], ['pink', 'robot'], ['sun', 'gift'], ['night', 'robot'], ['sun', 'alice']] }
  };
  /* PDF из JPEG без библиотек: одна страница с картинкой */
  var jpegToPdf = function (dataUrl, w, h, txt) {
    var bin = atob(dataUrl.split(',')[1]), pw = 842, ph = Math.round(842 * h / w), parts = [], off = [], len = 0;
    var add = function (s) { parts.push(s); len += s.length; };
    var obj = function (n, body) { off[n] = len; add(n + ' 0 obj\n' + body + '\nendobj\n'); };
    add('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 4 0 R >>' + (txt ? ' /Font << /F1 6 0 R >>' : '') + ' >> /Contents 5 0 R >>');
    obj(4, '<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bin.length + ' >>\nstream\n' + bin + '\nendstream');
    var cs = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q', k = pw / w, last = txt ? 6 : 5;
    /* текст поверх картинки, невидимый (режим 3): виден на открытке как картинка, а выделяется и копируется как текст */
    if (txt) cs += ' BT 3 Tr /F1 ' + (txt.size * k).toFixed(2) + ' Tf ' + (txt.x * k).toFixed(2) + ' ' + (ph - txt.y * k).toFixed(2) + ' Td (' + txt.s.replace(/[()\\]/g, '\\$&') + ') Tj ET';
    obj(5, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
    if (txt) obj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>');
    var xref = len, x = 'xref\n0 ' + (last + 1) + '\n0000000000 65535 f \n';
    for (var n = 1; n <= last; n++) x += ('000000000' + off[n]).slice(-10) + ' 00000 n \n';
    add(x + 'trailer\n<< /Size ' + (last + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    var s = parts.join(''), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
    return new Blob([u], { type: 'application/pdf' });
  };
  window.pmGiftCard = function (box) {
    if (box.__gift) return; box.__gift = true;
    var c = $('canvas', box), ctx = c.getContext('2d'), W = 1200, H = 630, base = box.getAttribute('data-base') || '';
    var code = (box.getAttribute('data-code') || '').toUpperCase(), demo = !code;
    var occ = 'bday', design = 0, imgs = {}, F = "'Inter Tight', Manrope, sans-serif";
    var selKey = demo ? 'pm_gift_sel' : 'pm_gift_' + location.hash.slice(1);
    var sel = store.get(selKey) || (demo ? null : store.get('pm_gift_sel'));
    if (sel && GIFT_OCCS[sel.occ]) { occ = sel.occ; design = Math.min(5, Math.max(0, sel.design | 0)); }
    var remember = function () { store.set(selKey, { occ: occ, design: design, to: (($('[name=to]', box) || {}).value || '').trim() }); };
    var logo = new Image(); logo.onload = function () { redraw(); }; logo.src = base + 'assets/brand/yandex-plus.svg';
    Object.keys(GIFT_PICS).forEach(function (k) { var im = new Image(); im.onload = function () { redraw(); }; im.src = base + 'assets/img/' + GIFT_PICS[k]; imgs[k] = im; });
    var termOf = function () {
      var sel = $('[name=term]', box); if (sel) return sel.value;
      var m = /(\d+)\s*(месяц\S*)/.exec(box.getAttribute('data-term') || ''); return m ? m[1] + ' ' + m[2] : '';
    };
    var lines = function (cx, text, max) {
      var out = [], line = '';
      text.split(/\s+/).forEach(function (w) { var t = line ? line + ' ' + w : w; if (cx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; });
      if (line) out.push(line);
      return out;
    };
    var star = function (cx, x, y, r) { cx.beginPath(); cx.moveTo(x, y - r); cx.quadraticCurveTo(x, y, x + r, y); cx.quadraticCurveTo(x, y, x, y + r); cx.quadraticCurveTo(x, y, x - r, y); cx.quadraticCurveTo(x, y, x, y - r); cx.fill(); };
    var glow = function (cx, x, y, r, col) { var g = cx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = g; cx.fillRect(x - r, y - r, r * 2, r * 2); };
    var paint = function (cx, oc, dz) {
      var d = GIFT_OCCS[oc].designs[dz], themeKey = d[0], t = GIFT_THEMES[themeKey], sun = themeKey === 'sun';
      var to = ($('[name=to]', box) || { value: '' }).value.trim(), msg = ($('[name=msg]', box) || { value: '' }).value.trim(), term = termOf();
      cx.clearRect(0, 0, W, H);
      var g = cx.createLinearGradient(0, 0, W, H); g.addColorStop(0, t[0]); g.addColorStop(1, t[1]); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
      glow(cx, 930, 300, 380, sun ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.28)');
      glow(cx, 80, 620, 300, sun ? 'rgba(255,140,90,.25)' : 'rgba(255,92,180,.35)');
      cx.strokeStyle = sun ? 'rgba(27,22,64,.12)' : 'rgba(255,255,255,.18)'; cx.lineWidth = 2;
      cx.setLineDash([4, 10]); cx.beginPath(); cx.ellipse(930, 330, 300, 250, 0, 0, Math.PI * 2); cx.stroke();
      cx.setLineDash([]); cx.beginPath(); cx.ellipse(930, 330, 220, 180, 0, 0, Math.PI * 2); cx.stroke();
      if (oc === 'bday') {
        var cf = ['#FFD23F', '#FF6FB5', '#7CE0FF', sun ? '#8341EF' : '#FFFFFF', '#9BFFB0'], pts = [[620, 70, .4], [560, 210, 1.1], [1150, 140, .8], [1060, 560, 2.2], [640, 470, .2], [1170, 380, 1.6], [760, 590, 2.6], [600, 330, 1.9], [1110, 40, .9], [700, 40, 2.4]];
        pts.forEach(function (p, i) { cx.save(); cx.translate(p[0], p[1]); cx.rotate(p[2]); cx.fillStyle = cf[i % cf.length]; cx.globalAlpha = .9; cx.beginPath(); cx.roundRect(-10, -4, 20, 8, 4); cx.fill(); cx.restore(); });
      } else if (oc === 'ny') {
        var flake = function (x, y, r, a) {
          cx.save(); cx.translate(x, y); cx.globalAlpha = a; cx.strokeStyle = sun ? '#8341EF' : '#FFFFFF'; cx.lineWidth = Math.max(2, r / 7); cx.lineCap = 'round';
          for (var k = 0; k < 6; k++) { cx.rotate(Math.PI / 3); cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -r); cx.moveTo(0, -r * .55); cx.lineTo(r * .25, -r * .8); cx.moveTo(0, -r * .55); cx.lineTo(-r * .25, -r * .8); cx.stroke(); }
          cx.restore();
        };
        flake(615, 200, 26, .55); flake(1150, 160, 20, .7); flake(1080, 575, 28, .5); flake(650, 520, 16, .6); flake(1175, 400, 12, .6); flake(760, 50, 14, .5); flake(560, 70, 10, .45);
      }
      cx.globalAlpha = 1;
      cx.fillStyle = t[4]; star(cx, 650, 110, 22); star(cx, 1150, 520, 16); star(cx, 1120, 90, 12);
      cx.fillStyle = sun ? 'rgba(27,22,64,.35)' : 'rgba(255,255,255,.7)'; star(cx, 700, 560, 12); star(cx, 1160, 260, 9);
      var im = imgs[d[1]];
      if (im && im.complete && im.naturalWidth) { cx.save(); cx.shadowColor = 'rgba(20,5,60,.35)'; cx.shadowBlur = 50; cx.shadowOffsetY = 24; cx.drawImage(im, 690, 60, 500, 500); cx.restore(); }
      cx.fillStyle = t[2]; cx.textBaseline = 'alphabetic';
      if (logo.complete && logo.naturalWidth) cx.drawImage(logo, 72, 62, 44, 44);
      cx.font = '800 30px ' + F; cx.fillText('Яндекс Плюс', 128, 96);
      cx.font = '700 24px ' + F;
      var chip = term ? 'Подписка на ' + term : 'Подписка в подарок', cw = cx.measureText(chip).width + 44;
      cx.fillStyle = t[5]; cx.beginPath(); cx.roundRect(72, 136, cw, 48, 24); cx.fill();
      cx.fillStyle = t[2]; cx.fillText(chip, 94, 168);
      var headTxt = GIFT_OCCS[oc].head(to);
      /* вертикаль: заголовок до 2 строк, пожелание до 2 строк, билет с кодом и подпись — без наложений */
      cx.font = '800 60px ' + F; if (lines(cx, headTxt, 580).length > 2) cx.font = '800 50px ' + F;
      var head = lines(cx, headTxt, 580).slice(0, 2), y = 252;
      head.forEach(function (l, i) { cx.fillText(l, 72, y + i * 64); });
      y += (head.length - 1) * 64 + 46;
      cx.fillStyle = t[3]; cx.font = '500 25px ' + F;
      lines(cx, msg || GIFT_OCCS[oc].msg, 560).slice(0, 2).forEach(function (l, i) { cx.fillText(l, 72, y + i * 34); });
      /* билет с кодом */
      var ty = 440;
      cx.fillStyle = t[5]; cx.beginPath(); cx.roundRect(72, ty, 540, 78, 20); cx.fill();
      cx.strokeStyle = sun ? 'rgba(27,22,64,.35)' : 'rgba(255,255,255,.55)'; cx.lineWidth = 2; cx.setLineDash([8, 7]);
      cx.beginPath(); cx.roundRect(72, ty, 540, 78, 20); cx.stroke(); cx.setLineDash([]);
      cx.fillStyle = t[3]; cx.font = '600 17px ' + F; cx.fillText(demo ? 'Здесь будет ваш код' : 'Промокод', 96, ty + 29);
      cx.fillStyle = t[2]; cx.font = demo ? '700 25px ' + F : '800 29px ui-monospace, Consolas, monospace';
      var cs = demo ? 'Появится после оплаты' : code; while (cx.measureText(cs).width > 490 && cs.length > 4) cs = cs.slice(0, -1);
      cx.fillText(cs, 96, ty + 62);
      cx.font = '600 22px ' + F; cx.fillStyle = t[3]; cx.fillText('Активируйте код на plus.yandex.kz/gift', 72, 576);
    };
    $$('[data-occ]', box).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-occ') === occ ? 'true' : 'false'); });
    if (sel && sel.to && $('[name=to]', box) && !$('[name=to]', box).value) $('[name=to]', box).value = sel.to;
    var thumbs = $('[data-designs]', box);
    var drawThumbs = function () {
      if (!thumbs) return;
      if (!thumbs.children.length) {
        for (var i = 0; i < 6; i++) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'gf__dz'; b.setAttribute('aria-pressed', i === design ? 'true' : 'false'); b.setAttribute('aria-label', 'Дизайн ' + (i + 1));
          var tc = document.createElement('canvas'); tc.width = 240; tc.height = 126; b.appendChild(tc); thumbs.appendChild(b);
          (function (n, btn) { btn.addEventListener('click', function () { press(thumbs, btn); design = n; paint(ctx, occ, design); remember(); }); })(i, b);
        }
      }
      var off = document.createElement('canvas'); off.width = W; off.height = H; var oc = off.getContext('2d');
      $$('canvas', thumbs).forEach(function (tc, n) { paint(oc, occ, n); tc.getContext('2d').drawImage(off, 0, 0, 240, 126); });
    };
    var redraw = function () { paint(ctx, occ, design); drawThumbs(); };
    $$('[data-occ]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        press(b.parentElement, b); occ = b.getAttribute('data-occ'); design = 0;
        var m = $('[name=msg]', box); if (m) m.placeholder = GIFT_OCCS[occ].msg;
        if (thumbs) $$('.gf__dz', thumbs).forEach(function (t, i) { t.setAttribute('aria-pressed', i === 0 ? 'true' : 'false'); });
        redraw(); remember();
      });
    });
    var tt = null;
    $$('input, select, textarea', box).forEach(function (el) { el.addEventListener('input', function () { paint(ctx, occ, design); clearTimeout(tt); tt = setTimeout(function () { drawThumbs(); remember(); }, 400); }); });
    var file = function (ext) { return 'otkrytka-yandex-plus.' + ext; };
    var save = function (href, name) { var a = document.createElement('a'); a.download = name; a.href = href; document.body.appendChild(a); a.click(); a.remove(); };
    var png = $('[data-o=png]', box), pdf = $('[data-o=pdf]', box), share = $('[data-o=share]', box);
    if (png) png.addEventListener('click', function () { save(c.toDataURL('image/png'), file('png')); });
    if (pdf) pdf.addEventListener('click', function () { var u = URL.createObjectURL(jpegToPdf(c.toDataURL('image/jpeg', .92), W, H, demo ? null : { s: code, x: 96, y: 502, size: 29 })); save(u, file('pdf')); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); });
    if (share) {
      if (!navigator.canShare) share.hidden = true;
      share.addEventListener('click', function () {
        c.toBlob(function (bl) {
          var f = new File([bl], file('png'), { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'Яндекс Плюс в подарок' }).catch(function () {});
          else save(c.toDataURL('image/png'), file('png'));
        }, 'image/png');
      });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
    redraw();
  };
  $$('[data-gift]').forEach(window.pmGiftCard);
  /* Квиз подарка в одном блоке: повод → дизайн и имя → срок → телефон и счёт в Kaspi. Открытка справа обновляется на каждом шаге */
  $$('[data-gquiz]').forEach(function (qz) {
    var steps = $$('.gq__step', qz), bar = $$('.gq__dot', qz), cur = 0, n = steps.length;
    var termIn = $('[name=term]', qz), planIn = $('[name=plan]', qz), sumEl = $('[data-gq=sum]', qz);
    var go = function (k) {
      cur = Math.max(0, Math.min(n - 1, k));
      steps.forEach(function (s, i) { s.hidden = i !== cur; });
      bar.forEach(function (d, i) { d.classList.toggle('is-on', i <= cur); d.classList.toggle('is-done', i < cur); d.classList.toggle('is-cur', i === cur); d.setAttribute('aria-current', i === cur ? 'step' : 'false'); });
      var nm = $('.gq__now', qz); if (nm && bar[cur]) nm.innerHTML = 'Шаг ' + (cur + 1) + ' из ' + n + ' · <b>' + bar[cur].textContent.replace(/^\d+/, '') + '</b>';
      if (sumEl) {
        var t = $('.gq__term[aria-pressed="true"]', qz), o = $('[data-occ][aria-pressed="true"]', qz), to = ($('[name=to]', qz) || {}).value || '';
        sumEl.textContent = (o ? o.textContent : '') + (to.trim() ? ', для ' + to.trim() : '') + (t ? ' · ' + t.getAttribute('data-title') + ' · ' + t.getAttribute('data-price') : '');
      }
      var f = steps[cur].querySelector('input:not([type=hidden]), button');
      if (f && qz.getAttribute('data-started')) f.focus({ preventScroll: true });
      qz.setAttribute('data-started', '1');
    };
    $$('[data-gq=next]', qz).forEach(function (b) { b.addEventListener('click', function () { go(cur + 1); }); });
    $$('[data-gq=prev]', qz).forEach(function (b) { b.addEventListener('click', function () { go(cur - 1); }); });
    $$('.gq__term', qz).forEach(function (b) {
      b.addEventListener('click', function () {
        press(b.parentElement, b);
        planIn.value = b.getAttribute('data-plan'); termIn.value = b.getAttribute('data-term');
        termIn.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
    var phone = $('[name=qphone]', qz), err = $('.gq__err', qz), sub = $('[data-gq=pay]', qz);
    var saved = store.get('pm_phone'); if (saved && phone && !phone.value) phone.value = phoneMask(saved);
    if (sub) sub.addEventListener('click', function () {
      var tc = telCheck(phone), cons = $('[name=qconsent]', qz);
      if (tc.err) return showErr(err, tc.err);
      var digits = tc.digits;
      if (cons && !cons.checked) return showErr(err, 'Отметьте согласие с офертой.');
      showErr(err, ''); sub.setAttribute('data-idle', sub.innerHTML); sub.disabled = true; sub.textContent = 'Отправляем счёт…';
      window.pmCreateOrder({ plan: planIn.value, phone: digits, gift: true, consent: cons ? cons.checked : undefined }, qz.getAttribute('data-base'))
        .catch(function (x) { showErr(err, x.message); sub.disabled = false; sub.textContent = 'Получить счёт в Kaspi'; });
    });
    go(0);
  });

  /* Слайдер первого экрана: подпись, экран телефона и фон меняются вместе; автопрокрутка 5 с */
  var hs = $('.hs');
  if (hs) {
    var keys = $$('.hs__caps li', hs).map(function (li) { return li.getAttribute('data-k'); });
    var cur = 0, timer = null, DUR = 5000;
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var load = function (n) {
      var ph = $$('.hs__phone', hs)[(n + keys.length) % keys.length], img = ph && $('img[data-src]', ph);
      if (img) { img.src = img.getAttribute('data-src'); img.removeAttribute('data-src'); }
    };
    /* после загрузки страницы подтягиваем все экраны заранее (на десктопе видно сразу три телефона) */
    window.addEventListener('load', function () {
      setTimeout(function () { for (var i = 0; i < keys.length; i++) load(i); }, 800);
    });
    var left = DUR, startedAt = 0;
    var arm = function (ms) {
      clearTimeout(timer);
      startedAt = Date.now(); left = ms;
      timer = setTimeout(function () { show(cur + 1); }, ms);
    };
    var restart = function () {
      clearTimeout(timer);
      hs.classList.remove('is-playing');
      left = DUR;
      if (still) return;
      void hs.offsetWidth; /* перезапуск анимации кольца */
      hs.classList.add('is-playing');
      if (!hs.classList.contains('is-paused')) arm(DUR);
    };
    var show = function (n) {
      cur = (n + keys.length) % keys.length;
      var k = keys[cur];
      hs.setAttribute('data-k', k);
      document.body.setAttribute('data-hs', k); /* шапка перекрашивается под слайд */
      load(cur); load(cur + 1); load(cur - 1); load(cur + 2); /* экраны текущего, соседних и следующего за соседним */
      var ph = $$('.hs__phone', hs), n = ph.length;
      ph.forEach(function (el, i) {
        el.classList.toggle('is-prev', i === (cur - 1 + n) % n);
        el.classList.toggle('is-next', i === (cur + 1) % n);
      });
      ['.hs__bg i', '.hs__caps li', '.hs__phone', '.hs__tile'].forEach(function (sel) {
        $$(sel, hs).forEach(function (el, i) {
          var on = el.getAttribute('data-k') ? el.getAttribute('data-k') === k : i === cur;
          el.classList.toggle('is-on', on);
        });
      });
      restart();
    };
    hs.style.setProperty('--hs-dur', DUR / 1000 + 's');
    $('[data-hs=prev]', hs).addEventListener('click', function () { show(cur - 1); });
    $('[data-hs=next]', hs).addEventListener('click', function () { show(cur + 1); });
    /* Пауза сохраняет прогресс: кольцо замирает и продолжает с того же места, таймер — на оставшееся время */
    var pause = function (on) {
      if (still || on === hs.classList.contains('is-paused')) return;
      hs.classList.toggle('is-paused', on);
      if (on) { clearTimeout(timer); left = Math.max(300, left - (Date.now() - startedAt)); }
      else if (hs.classList.contains('is-playing')) arm(left);
      else restart();
    };
    /* пауза только при наведении на телефоны и стрелки, а не на весь первый экран */
    $$('.hs__stage, .hs__nav', hs).forEach(function (el) {
      el.addEventListener('mouseenter', function () { pause(true); });
      el.addEventListener('mouseleave', function () { pause(false); });
    });
    /* фокус с клавиатуры ставит паузу; клик мышью по стрелке — нет */
    hs.addEventListener('focusin', function (e) { if (e.target.matches(':focus-visible')) pause(true); });
    hs.addEventListener('focusout', function () { pause(false); });
    document.addEventListener('visibilitychange', function () { pause(document.hidden); });
    /* свайп */
    var x0 = null;
    hs.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    hs.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
    });
    /* ?slide=kino — открыть слайд под рекламную кампанию (music, kino, alice) */
    var start = keys.indexOf(new URLSearchParams(location.search).get('slide'));
    show(start > 0 ? start : 0);
  }

  /* Тарифы: стрелки листают слайдер на две карточки */
  var pl = $$('.pl').filter(function (x) { return $('.pl__track', x); })[0];
  if (pl) {
    var plTrack = $('.pl__track', pl), plArrows = $$('.pl__arr', pl);
    var plStep = function () { var c = $('.pl__card', plTrack); return c ? c.getBoundingClientRect().width + 20 : 300; };
    plArrows.forEach(function (b) { b.addEventListener('click', function () { plTrack.scrollBy({ left: plStep() * 2 * Number(b.getAttribute('data-pl')) }); }); });
    var plUpd = function () { var max = plTrack.scrollWidth - plTrack.clientWidth; plArrows[0].disabled = plTrack.scrollLeft < 4; plArrows[1].disabled = plTrack.scrollLeft > max - 4; var rail = plTrack.parentElement; if (rail) rail.classList.toggle('is-end', plTrack.scrollLeft > max - 4); };
    plTrack.addEventListener('scroll', plUpd, { passive: true }); window.addEventListener('resize', plUpd); plUpd();
  }
  /* «Для чего вам Плюс»: подсветка идёт за курсором */
  $$('.wn__card').forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
  /* «Промокод или ссылка»: переключатель по стране */
  var cvTabs = $$('.cv__tab');
  cvTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      cvTabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        var p = document.getElementById(t.getAttribute('aria-controls'));
        if (p) p.hidden = !on;
      });
    });
  });
  /* «Полезное»: стрелки ленты */
  var gdGrid = $('.gd__grid'), gdBtns = $$('[data-gd]');
  if (gdGrid && gdBtns.length) {
    var gdStep = function () { var c = $('.gd__card', gdGrid); return c ? c.getBoundingClientRect().width + 20 : 320; };
    gdBtns.forEach(function (bt) { bt.addEventListener('click', function () { gdGrid.scrollBy({ left: gdStep() * Number(bt.getAttribute('data-gd')) }); }); });
    var gdUpd = function () { var max = gdGrid.scrollWidth - gdGrid.clientWidth; gdBtns[0].disabled = gdGrid.scrollLeft < 4; gdBtns[1].disabled = gdGrid.scrollLeft > max - 4; };
    gdGrid.addEventListener('scroll', gdUpd, { passive: true }); window.addEventListener('resize', gdUpd); gdUpd();
  }
  /* шапка: выпадающие списки «Тарифы» и «Полезное» */
  var ddBtn = $('.nav__ddb'), dd = ddBtn && ddBtn.parentElement;
  var ddAll = Array.prototype.slice.call(document.querySelectorAll('.nav__dd'));
  ddAll.forEach(function (box) {
    var b = box.querySelector('.nav__ddb');
    var set = function (on) { box.classList.toggle('is-open', on); b.setAttribute('aria-expanded', on ? 'true' : 'false'); };
    b.addEventListener('click', function (e) {
      e.stopPropagation(); var on = !box.classList.contains('is-open');
      ddAll.forEach(function (o) { if (o !== box) { o.classList.toggle('is-open', false); o.querySelector('.nav__ddb').setAttribute('aria-expanded', 'false'); } });
      set(on);
    });
    document.addEventListener('click', function (e) { if (!box.contains(e.target)) set(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  });
  /* меню «Тарифы»: прокрутить к блоку тарифов и показать карточку выбранного срока */
  var goTarif = function (id, instant) {
    var tbx = $('#kupit .tbx');
    if (tbx && tbx.offsetParent && id && id.indexOf('tarif-') === 0 && window.pmTabsPick && window.pmTabsPick(id.slice(6))) {
      var sec0 = $('#kupit'); window.scrollTo({ top: sec0.getBoundingClientRect().top + window.pageYOffset - 76, behavior: instant ? 'auto' : 'smooth' }); return true;
    }
    var card = id && document.getElementById(id), track = card && card.parentElement, sec = $('#kupit');
    if (!card || !sec || id.indexOf('tarif-') !== 0) return false;
    track.scrollLeft = Math.max(0, card.offsetLeft - track.offsetLeft - (track.clientWidth - card.offsetWidth) / 2);
    var aim = track.scrollWidth > track.clientWidth + 4 ? sec : card; /* на телефоне карточки столбиком — к самой карточке */
    window.scrollTo({ top: aim.getBoundingClientRect().top + window.pageYOffset - (aim === card ? 76 : 88), behavior: instant ? 'auto' : 'smooth' });
    card.classList.remove('is-flash'); void card.offsetWidth; card.classList.add('is-flash');
    return true;
  };
  $$('.nav__ti').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.hash.slice(1);
      if (document.getElementById(id) && goTarif(id)) {
        e.preventDefault(); history.replaceState(null, '', '#' + id);
        if (window.pmSetMenu) window.pmSetMenu(false);
        if (dd) { dd.classList.remove('is-open'); ddBtn.setAttribute('aria-expanded', 'false'); }
        if (document.activeElement) document.activeElement.blur();
      }
    });
  });
  if (location.hash.indexOf('#tarif-') === 0) setTimeout(function () { goTarif(location.hash.slice(1), true); }, 150);
  /* шапка: белая при прокрутке на страницах с градиентным первым экраном; кнопка «Наверх» */
  var hdr = $('.hdr'), totop = $('.totop');
  var onScroll = function () {
    var y = window.pageYOffset || document.documentElement.scrollTop;
    if (hdr) hdr.classList.toggle('is-scrolled', y > 40);
    if (totop) totop.classList.toggle('is-on', y > 600);
  };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  if (totop) totop.addEventListener('click', function (e) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
})();
