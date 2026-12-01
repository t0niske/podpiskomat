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
    [$('.hero'), $('.hs'), $('.ftr')].forEach(function (el) { if (el) io.observe(el); });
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
  var phoneMask = function (v) {
    var s = String(v).trim(), d;
    if (s.indexOf('+7') === 0) d = s.slice(2).replace(/\D/g, '');
    else {
      d = s.replace(/\D/g, '');
      if (d.length === 11 && (d[0] === '7' || d[0] === '8')) d = d.slice(1);
    }
    d = d.slice(0, 10);
    if (!d) return s ? '+7 ' : '';
    var out = '+7 ' + d.slice(0, 3);
    if (d.length > 3) out += ' ' + d.slice(3, 6);
    if (d.length > 6) out += ' ' + d.slice(6, 8);
    if (d.length > 8) out += ' ' + d.slice(8, 10);
    return out;
  };
  $$('input[type=tel]').forEach(function (i) { i.addEventListener('input', function () { i.value = phoneMask(i.value); }); });
  var showErr = function (box, text) { box.textContent = text; box.hidden = !text; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-buy]');
    if (!b || !dlg || typeof dlg.showModal !== 'function') return;
    e.preventDefault();
    loadPlans();
    var plan = b.getAttribute('data-plan');
    if (plan) {
      if (!planSel.querySelector('option[value="' + plan + '"]')) { var o = document.createElement('option'); o.value = plan; o.textContent = b.getAttribute('data-buy') + ' — ' + (b.getAttribute('data-price') || ''); planSel.appendChild(o); }
      planSel.value = plan;
    }
    if (/подар/i.test(b.getAttribute('data-buy') || '')) form.gift.checked = true;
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
      var err = $('.dlg__err', form), btn = $('button[type=submit]', form);
      var digits = form.phone.value.replace(/\D/g, '');
      if (digits.length !== 11) return showErr(err, 'Введите номер полностью: +7 и 10 цифр.');
      if (!form.consent.checked) return showErr(err, 'Отметьте согласие с офертой.');
      showErr(err, '');
      btn.disabled = true; btn.textContent = 'Отправляем счёт…';
      fetch('/api/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planSel.value, phone: digits, gift: form.gift.checked, consent: true, src: sourceData() })
      }).then(function (r) { return r.json().catch(function () { return { error: 'Заказы сейчас не принимаются. Напишите нам в поддержку — оформим вручную.' }; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok || !res.j.token) throw new Error(res.j.error || 'Не получилось создать заказ');
          store.set('pm_phone', digits);
          var list = store.get('pm_orders') || []; list.unshift(res.j.token); store.set('pm_orders', list.slice(0, 10));
          location.href = form.getAttribute('data-base') + 'zakaz/#' + res.j.token;
        })
        .catch(function (x) {
          showErr(err, x.message === 'Failed to fetch' ? 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.' : x.message);
          btn.disabled = false; btn.textContent = 'Получить счёт в Kaspi';
        });
    });
  }

  /* Страница заказа */
  var op = $('#order-page');
  if (op) {
    var token = location.hash.slice(1);
    var lead = $('[data-z=lead]', op), body = $('[data-z=body]', op), base = op.getAttribute('data-base');
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var timer = null, lastState = '';
    var api = function (path, opts) {
      return fetch('/api/orders/' + encodeURIComponent(token) + path, opts).then(function (r) { return r.json().catch(function () { return { error: 'Сервер заказов недоступен' }; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Ошибка'); return j; }); });
    };
    var steps = function (o) {
      var paid = ['paid', 'waiting_stock', 'delivered'].indexOf(o.status) >= 0;
      var s = [['Заказ создан', true], ['Счёт в Kaspi', o.status !== 'new' && o.status !== 'manual_payment'], ['Оплата', paid], [o.kind === 'invite' ? 'Ссылка выдана' : 'Код выдан', o.status === 'delivered']];
      return '<ol class="order__steps">' + s.map(function (x) { return '<li class="' + (x[1] ? 'is-done' : '') + '">' + x[0] + '</li>'; }).join('') + '</ol>';
    };
    var tgBlock = function (o) {
      if (!o.bot || o.telegramLinked) return o.telegramLinked ? '<p class="small muted">Telegram подключён — код и напоминания придут туда.</p>' : '';
      return '<div class="card order__tg"><p><strong>Получать код и напоминания в Telegram</strong></p><p class="small">Бот пришлёт код, замену и напомнит, когда подписку пора продлить.</p>' +
        '<a class="btn btn--blue" target="_blank" rel="noopener" href="https://t.me/' + esc(o.bot) + '?start=o_' + esc(token) + '">Открыть бота</a></div>';
    };
    var ticketBlock = function (o) {
      if (o.status !== 'delivered') return '';
      if (o.ticket && (o.ticket.status === 'new' || o.ticket.status === 'in_work')) return '<p class="note">Обращение принято. Проверим и ответим здесь и в Telegram — обычно в течение часа, в рабочее время.</p>';
      var res = o.ticket && o.ticket.resolution ? '<p class="note">' + esc(o.ticket.status === 'approved' ? 'Код заменён — новый код выше.' : o.ticket.resolution) + '</p>' : '';
      return res + '<details class="order__help"><summary>' + (o.kind === 'invite' ? 'Ссылка не работает' : 'Код не сработал') + '</summary>' +
        '<form id="ticket-form" class="stack"><label class="fld"><span>Что произошло</span><textarea name="message" rows="3" required placeholder="Например: «Промокод уже активирован» при вводе на plus.yandex.kz/gift"></textarea></label>' +
        '<label class="fld"><span>Скриншот ошибки (по желанию)</span><input type="file" name="screenshot" accept="image/*"></label>' +
        '<p class="dlg__err" role="alert" hidden></p><button class="btn btn--blue" type="submit">Отправить на проверку</button>' +
        '<p class="small muted">Заменим код после проверки — обычно в течение часа. Скриншот ускорит проверку.</p></form></details>';
    };
    var render = function (o) {
      var h = steps(o);
      lead.textContent = 'Заказ ' + o.code + ' · ' + o.plan + ' · ' + nf(o.amount) + (o.isGift ? ' · в подарок' : '');
      if (o.status === 'awaiting_payment') {
        h += '<div class="card order__main"><p class="h3">Оплатите счёт в Kaspi</p><p>Счёт на <strong>' + nf(o.amount) + '</strong> отправлен на номер <strong>' + esc(o.phone) + '</strong>.</p>' +
          '<ol class="order__how"><li>Откройте приложение Kaspi.kz.</li><li>Нажмите на уведомление о счёте или откройте «Платежи» → «Счета на оплату».</li><li>Оплатите — код появится здесь автоматически.</li></ol>' +
          '<p class="small muted"><span class="spin" aria-hidden="true"></span> Ждём оплату. Счёт действует 30 минут.</p></div>';
      } else if (o.status === 'paid' || (o.status === 'waiting_stock')) {
        h += '<div class="card order__main"><p class="h3">Оплата получена</p><p>' + (o.status === 'waiting_stock' ? 'Готовим ' + (o.kind === 'invite' ? 'ссылку-приглашение' : 'код') + ' — пришлём сюда и в Telegram, как только будет готово. Обычно это занимает до часа в рабочее время.' : 'Выдаём код…') + '</p></div>';
      } else if (o.status === 'delivered' && o.promoCode) {
        h += '<div class="card order__main"><p class="h3">Ваш промокод</p><div class="order__code"><code>' + esc(o.promoCode) + '</code><button type="button" class="btn btn--sun" data-z="copy">Скопировать</button></div>' +
          '<ol class="order__how"><li>Откройте <a href="https://plus.yandex.kz/gift" target="_blank" rel="noopener">plus.yandex.kz/gift</a> и войдите в свой Яндекс ID.</li><li>Вставьте код и нажмите «Активировать».</li></ol>' +
          '<p class="small"><a href="' + base + 'pomoshch/aktivaciya-promokoda/">Подробная инструкция с картинками</a></p></div>';
      } else if (o.status === 'delivered' && o.invite) {
        h += '<div class="card order__main"><p class="h3">Ваша ссылка-приглашение</p><div class="order__code"><code>' + esc(o.invite.link) + '</code><button type="button" class="btn btn--sun" data-z="copy">Скопировать</button></div>' +
          '<p>Откройте ссылку и примите приглашение своим Яндекс ID. Срок — до ' + new Date(o.invite.endsAt).toLocaleDateString('ru-RU') + '.</p>' +
          '<p class="small"><a href="' + base + 'priglashenie-v-yandex-plus/kak-prinyat/">Как принять приглашение</a></p></div>';
      } else if (o.status === 'delivered') {
        h += '<div class="card order__main"><p class="h3">Заказ выполнен</p></div>';
      } else if (o.status === 'manual_payment') {
        h += '<div class="card order__main"><p class="h3">Свяжемся с вами для оплаты</p><p>Номер ' + esc(o.phone) + ' не казахстанский, поэтому счёт в Kaspi отправить нельзя. Напишем вам в рабочее время и предложим способ оплаты.</p></div>';
      } else if (o.status === 'invoice_failed') {
        h += '<div class="card order__main"><p class="h3">Счёт задерживается</p><p>Не получилось отправить счёт в Kaspi. Мы уже разбираемся и отправим его повторно — обновлять страницу не нужно.</p></div>';
      } else if (o.status === 'cancelled' || o.status === 'refunded') {
        h += '<div class="card order__main"><p class="h3">' + esc(o.statusText) + '</p><p>Если это ошибка — напишите в <a href="' + base + 'kontakty/">поддержку</a> и укажите номер заказа ' + esc(o.code) + '.</p></div>';
      }
      if (o.canResend) {
        var nf404 = o.invoice && o.invoice.clientNotFound;
        h += '<div class="card order__main"><p class="h3">' + (nf404 ? 'Номер не найден в Kaspi' : 'Счёт не оплачен вовремя') + '</p>' +
          '<p>' + (nf404 ? 'На номере ' + esc(o.phone) + ' нет Kaspi. Укажите номер, на котором установлено приложение Kaspi.kz.' : 'Счёт истёк. Отправим новый — оплатите его в течение 30 минут.') + '</p>' +
          '<form id="resend-form" class="row">' + (nf404 ? '<input type="tel" name="phone" class="inp" placeholder="+7 7__ ___ __ __" required>' : '') +
          '<button class="btn btn--sun" type="submit">Отправить счёт заново</button></form><p class="dlg__err" role="alert" hidden></p></div>';
      }
      h += tgBlock(o) + ticketBlock(o);
      h += '<p class="small muted">Сохраните эту страницу — по ней всегда видно код и статус. Вопрос по заказу: <a href="' + base + 'kontakty/">поддержка</a>, номер заказа ' + esc(o.code) + '.</p>';
      var state = JSON.stringify(o);
      if (state === lastState) return;
      lastState = state;
      body.innerHTML = h;
      bindOrder(o);
    };
    var bindOrder = function (o) {
      var copy = $('[data-z=copy]', body);
      if (copy) copy.addEventListener('click', function () {
        var t = $('.order__code code', body).textContent;
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { copy.textContent = 'Скопировано'; }, function () { copy.textContent = 'Выделите и скопируйте'; });
      });
      var rf = $('#resend-form', body);
      if (rf) {
        $$('input[type=tel]', rf).forEach(function (i) { i.addEventListener('input', function () { i.value = phoneMask(i.value); }); });
        rf.addEventListener('submit', function (e) {
          e.preventDefault();
          var err = rf.nextElementSibling, btn = $('button', rf);
          btn.disabled = true;
          api('/resend', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rf.phone ? { phone: rf.phone.value.replace(/\D/g, '') } : {}) })
            .then(function (j) { lastState = ''; render(j); poll(); })
            .catch(function (x) { showErr(err, x.message); btn.disabled = false; });
        });
      }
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
    var load = function () {
      return api('').then(function (o) {
        render(o);
        var live = ['awaiting_payment', 'paid', 'waiting_stock', 'invoice_failed'].indexOf(o.status) >= 0 || (o.ticket && (o.ticket.status === 'new' || o.ticket.status === 'in_work'));
        clearTimeout(timer);
        if (live) timer = setTimeout(load, o.status === 'awaiting_payment' || o.status === 'paid' ? 4000 : 20000);
      }).catch(function (x) {
        lead.textContent = x.message === 'Заказ не найден' ? 'Заказ не найден. Проверьте ссылку.' : 'Не получилось загрузить заказ. Обновите страницу.';
      });
    };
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
      { id: 'where', q: 'Где вы сейчас живёте?', a: [['kz', 'В Казахстане'], ['ru', 'В России'], ['by', 'В Беларуси'], ['other', 'В другой стране']] },
      { id: 'had', q: 'Был ли Яндекс Плюс на этом аккаунте?', a: [['never', 'Никогда не было'], ['was', 'Был, сейчас нет'], ['now', 'Активен сейчас']] },
      { id: 'how', q: 'Как оплачен текущий Плюс?', when: function (s) { return s.had === 'now'; }, a: [['card', 'Картой на сайте Яндекса'], ['op', 'Через Kcell, activ, Tele2, Beeline или Altel'], ['store', 'App Store или Google Play'], ['gift', 'Подарочный период к Станции'], ['code', 'Промокодом']] },
      { id: 'for', q: 'Для чего вам Плюс в первую очередь?', a: [['station', 'Станция и Алиса'], ['music', 'Музыка'], ['movies', 'Кино и сериалы'], ['all', 'Всё сразу']] },
      { id: 'who', q: 'Сколько человек будет пользоваться?', a: [['one', 'Только я'], ['family', '2–4 человека']] },
      { id: 'gift', q: 'Это подарок?', a: [['no', 'Нет, для себя'], ['yes', 'Да, в подарок']] }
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
      var abroad = state.where !== 'kz';
      var long = state.who === 'family' || state['for'] === 'all';
      var term = abroad ? (long ? 36 : 12) : (long ? 12 : (state['for'] === 'station' ? 12 : 6));
      var t = abroad ? 'Ссылка-приглашение на ' + term + ' ' + plural(term) : 'Промокод Яндекс Плюс на ' + term + ' ' + plural(term);
      var why = [], warn = [];
      if (abroad) {
        why.push('Промокоды для Казахстана активируются на странице Яндекса для Казахстана, поэтому из другой страны удобнее ссылка-приглашение: она подключает Плюс на один аккаунт без ввода кода.');
        if (state.where === 'by' || state.where === 'ru') warn.push('Алиса Плюс в вашей стране продаётся отдельно и в Яндекс Плюс не входит.');
      } else {
        why.push('Вы в Казахстане — подойдёт промокод: оплата в Kaspi, код на странице заказа, активация на plus.yandex.kz/gift.');
      }
      if (state.how === 'op' || state.how === 'store') warn.push('Ваш Плюс оплачен через оператора или магазин приложений. По правилам промокодов (п. 2.12.3) код будет действовать параллельно — сначала отключите старую подписку, иначе заплатите дважды.');
      if (state.how === 'card') why.push('Плюс оплачен картой на сайте Яндекса — код сдвинет следующее списание на свой срок (правила промокодов, п. 2.12.1).');
      if (state.how === 'gift') warn.push('У подарочного периода к Станции обычно привязана карта. Отключите автопродление до активации кода.');
      if (state['for'] === 'station') warn.push('Активируйте код на тот Яндекс ID, к которому привязана Станция, — иначе Алиса не увидит подписку.');
      if (state.who === 'family') why.push('В подписку можно добавить до трёх близких. Каждому нужен свой Яндекс ID — тогда у всех будут свои рекомендации.');
      if (state.who === 'family' && abroad) warn.push('Одна ссылка-приглашение подключает Плюс на один аккаунт. Для каждого члена семьи нужна своя ссылка.');
      if (state.gift === 'yes') why.push(abroad ? 'Это подарок — ссылку-приглашение можно передать: получатель откроет её своим аккаунтом.' : 'Это подарок — на странице «Подарить» можно сделать открытку и отправить код вместе с ней.');
      $('[data-o=title]', res).textContent = t;
      $('[data-o=why]', res).innerHTML = why.map(function (w) { return '<p>' + w + '</p>'; }).join('');
      $('[data-o=warn]', res).innerHTML = warn.map(function (w) { return '<p class="quiz__warn">' + w + '</p>'; }).join('');
      var go = $('[data-o=go]', res);
      go.setAttribute('data-buy', t);
      go.setAttribute('data-price', '');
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
  $$('[data-gift]').forEach(function (box) {
    /* Открытка 1200×630: градиент в цветах сайта, свечение, искры, 3D-картинка справа, текст слева */
    var c = $('canvas', box), ctx = c.getContext('2d'), W = 1200, H = 630;
    /* фон-градиент (2 цвета), текст, приглушённый текст, акцент, плашка */
    var themes = {
      violet: ['#9B5CFF', '#4B2FD8', '#FFFFFF', 'rgba(255,255,255,.78)', '#FFD23F', 'rgba(255,255,255,.16)'],
      pink: ['#FF6A8E', '#A743F5', '#FFFFFF', 'rgba(255,255,255,.82)', '#FFE27A', 'rgba(255,255,255,.18)'],
      night: ['#3A2378', '#0E0A22', '#FFFFFF', 'rgba(255,255,255,.72)', '#FF6FB5', 'rgba(255,255,255,.1)'],
      sun: ['#FFEBA0', '#FFC94A', '#1B1640', 'rgba(27,22,64,.72)', '#8341EF', 'rgba(27,22,64,.08)']
    };
    var occs = {
      bday: { head: function (n) { return n ? 'С днём рождения, ' + n + '!' : 'С днём рождения!'; }, msg: 'Пусть этот год будет полон любимой музыки, хороших фильмов и книг', theme: 'pink' },
      ny: { head: function (n) { return n ? 'С Новым годом, ' + n + '!' : 'С Новым годом!'; }, msg: 'Пусть новый год звучит любимой музыкой, а вечера будут с хорошим кино', theme: 'night' },
      other: { head: function (n) { return n ? 'Для ' + n : 'Подарок для тебя'; }, msg: 'Музыка, кино и книги — пусть будет больше хороших моментов', theme: 'violet' }
    };
    var theme = 'pink', pic = 'gift', occ = 'bday', imgs = {};
    var logo = new Image(); logo.onload = function () { draw(); }; logo.src = box.getAttribute('data-logo');
    $$('[data-pic]', box).forEach(function (b) {
      var im = new Image(); im.onload = function () { draw(); }; im.src = b.getAttribute('data-src'); imgs[b.getAttribute('data-pic')] = im;
    });
    var lines = function (text, max) {
      var words = text.split(/\s+/), out = [], line = '';
      words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; });
      if (line) out.push(line);
      return out;
    };
    var star = function (x, y, r) {
      ctx.beginPath(); ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
    };
    var glow = function (x, y, r, col) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    var F = "'Inter Tight', Manrope, sans-serif";
    var draw = function () {
      var t = themes[theme], to = $('[name=to]', box).value.trim(), msg = $('[name=msg]', box).value.trim(), term = $('[name=term]', box).value;
      var code = ($('[name=code]', box) || { value: '' }).value.trim().toUpperCase();
      ctx.clearRect(0, 0, W, H);
      var g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, t[0]); g.addColorStop(1, t[1]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      glow(930, 300, 380, theme === 'sun' ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.28)');
      glow(80, 620, 300, theme === 'sun' ? 'rgba(255,140,90,.25)' : 'rgba(255,92,180,.35)');
      /* тонкие кольца за картинкой */
      ctx.strokeStyle = theme === 'sun' ? 'rgba(27,22,64,.12)' : 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
      ctx.setLineDash([4, 10]); ctx.beginPath(); ctx.ellipse(930, 330, 300, 250, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.ellipse(930, 330, 220, 180, 0, 0, Math.PI * 2); ctx.stroke();
      /* украшения повода */
      if (occ === 'bday') {
        var cf = ['#FFD23F', '#FF6FB5', '#7CE0FF', '#FFFFFF', '#9BFFB0'], pts = [[620, 70, .4], [560, 210, 1.1], [1150, 140, .8], [1060, 560, 2.2], [640, 470, .2], [1170, 380, 1.6], [760, 590, 2.6], [600, 330, 1.9], [1110, 40, .9], [700, 40, 2.4]];
        pts.forEach(function (p, i) { ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(p[2]); ctx.fillStyle = cf[i % cf.length]; ctx.globalAlpha = theme === 'sun' && cf[i % cf.length] === '#FFFFFF' ? .0 : .9; ctx.beginPath(); ctx.roundRect(-10, -4, 20, 8, 4); ctx.fill(); ctx.restore(); });
        [[585, 560, 9, '#FFD23F'], [1175, 470, 7, '#FF6FB5'], [660, 160, 6, '#7CE0FF']].forEach(function (d) { ctx.fillStyle = d[3]; ctx.beginPath(); ctx.arc(d[0], d[1], d[2], 0, Math.PI * 2); ctx.fill(); });
      } else if (occ === 'ny') {
        var flake = function (x, y, r, a) {
          ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a; ctx.strokeStyle = theme === 'sun' ? '#8341EF' : '#FFFFFF'; ctx.lineWidth = Math.max(2, r / 7); ctx.lineCap = 'round';
          for (var k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.moveTo(0, -r * .55); ctx.lineTo(r * .25, -r * .8); ctx.moveTo(0, -r * .55); ctx.lineTo(-r * .25, -r * .8); ctx.stroke(); }
          ctx.restore();
        };
        flake(615, 200, 26, .55); flake(1150, 160, 20, .7); flake(1080, 575, 28, .5); flake(650, 520, 16, .6); flake(1175, 400, 12, .6); flake(760, 50, 14, .5); flake(560, 70, 10, .45);
        ctx.globalAlpha = 1;
      }
      /* искры */
      ctx.fillStyle = t[4]; star(650, 110, 22); star(1150, 520, 16); star(1120, 90, 12);
      ctx.fillStyle = theme === 'sun' ? 'rgba(27,22,64,.35)' : 'rgba(255,255,255,.7)'; star(700, 560, 12); star(1160, 260, 9);
      /* картинка */
      var im = imgs[pic];
      if (im && im.complete && im.naturalWidth) {
        ctx.save(); ctx.shadowColor = 'rgba(20,5,60,.35)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24;
        ctx.drawImage(im, 690, 60, 500, 500); ctx.restore();
      }
      /* текст */
      ctx.fillStyle = t[2]; ctx.textBaseline = 'alphabetic';
      if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 72, 62, 44, 44);
      ctx.font = '800 30px ' + F; ctx.fillText('Яндекс Плюс', 128, 96);
      ctx.font = '700 24px ' + F;
      var chip = 'Подписка на ' + term, cw = ctx.measureText(chip).width + 44;
      ctx.fillStyle = t[5]; ctx.beginPath(); ctx.roundRect(72, 136, cw, 48, 24); ctx.fill();
      ctx.fillStyle = t[2]; ctx.fillText(chip, 94, 168);
      ctx.font = '800 66px ' + F;
      if (lines(occs[occ].head(to), 580).length > 2) ctx.font = '800 54px ' + F;
      var head = lines(occs[occ].head(to), 580).slice(0, 2), y = 268;
      head.forEach(function (l) { ctx.fillText(l, 72, y); y += 72; });
      ctx.fillStyle = t[3]; ctx.font = '500 28px ' + F;
      lines(msg || occs[occ].msg, 560).slice(0, code ? 2 : 4 - (head.length - 1)).forEach(function (l) { ctx.fillText(l, 72, y + 14); y += 40; });
      if (code) {
        /* билет с кодом: пунктирная рамка, подпись и сам код */
        ctx.fillStyle = t[5]; ctx.beginPath(); ctx.roundRect(72, 446, 540, 84, 20); ctx.fill();
        ctx.strokeStyle = theme === 'sun' ? 'rgba(27,22,64,.35)' : 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
        ctx.beginPath(); ctx.roundRect(72, 446, 540, 84, 20); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = t[3]; ctx.font = '600 18px ' + F; ctx.fillText('Ваш код', 96, 478);
        ctx.fillStyle = t[2]; ctx.font = '800 30px ui-monospace, Consolas, monospace';
        var cs = code; while (ctx.measureText(cs).width > 490 && cs.length > 4) cs = cs.slice(0, -1);
        ctx.fillText(cs, 96, 514);
      }
      ctx.font = '600 22px ' + F; ctx.fillStyle = t[3];
      ctx.fillText('Активируйте код на plus.yandex.kz/gift', 72, 572);
    };
    $$('[data-theme]', box).forEach(function (b) { b.addEventListener('click', function () { press(b.parentElement, b); theme = b.getAttribute('data-theme'); draw(); }); });
    $$('[data-pic]', box).forEach(function (b) { b.addEventListener('click', function () { press(b.parentElement, b); pic = b.getAttribute('data-pic'); draw(); }); });
    var msgEl = $('[name=msg]', box);
    $$('[data-occ]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        press(b.parentElement, b); occ = b.getAttribute('data-occ');
        msgEl.placeholder = occs[occ].msg; theme = occs[occ].theme;
        var tb = $('[data-theme=' + theme + ']', box); if (tb) press(tb.parentElement, tb);
        draw();
      });
    });
    $$('input, select, textarea', box).forEach(function (el) { el.addEventListener('input', draw); });
    $('[data-o=dl]', box).addEventListener('click', function () {
      var a = document.createElement('a'); a.download = 'otkrytka-yandex-plus.png'; a.href = c.toDataURL('image/png'); a.click();
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    draw();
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
  var pl = $('.pl');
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
