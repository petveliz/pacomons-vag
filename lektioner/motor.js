/* Skolleden: gemensam motor för ämnesövningarna.
   Varje övningssida sätter window.LEKTION = {key, titel, amne, ikon, figurer, hej, uppdrag} och laddar den här filen.
   Läraren kan byta ut uppdragen i lärarpanelen (PVK.ovr). Framstegen sparas i '<key>.prog' och följer elevens konto. */
(function () {
  'use strict';
  var L = window.LEKTION, KEY = L.key, SALT = 'skolleden-26';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var h3 = function (s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0; return ('000' + h.toString(36)).slice(-3); };
  var shuf = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  var pick1 = function (a) { return a[Math.random() * a.length | 0]; };
  var split = function (s) { var i = String(s).indexOf('|'); return i < 0 ? [String(s).trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]; };
  var same = function (a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); };
  var idag = function () { return new Date().toISOString().slice(0, 10); };

  var UPP = (window.PVK ? PVK.ovr(KEY, L.uppdrag) : L.uppdrag).filter(function (u) { return u && Array.isArray(u.questions) && u.questions.length; });
  UPP.forEach(function (u, i) { if (!u.id) u.id = 'u' + i; });
  addEventListener('pvk-andrad', function () { try { if (!sessionStorage.getItem('pvk-rl')) { sessionStorage.setItem('pvk-rl', '1'); location.reload(); } } catch (e) {} });

  /* framsteg */
  var PK = KEY + '.prog';
  function lasP() { try { var p = JSON.parse(localStorage.getItem(PK) || '{}'); p.s = p.s || {}; p.d = p.d || {}; p.t = p.t || {}; return p; } catch (e) { return { s: {}, d: {}, t: {} }; } }
  function sparaP(p) { try { localStorage.setItem(PK, JSON.stringify(p)); } catch (e) {} }
  var P = lasP();
  function xpTot() { var x = 0; UPP.forEach(function (u) { x += (P.s[u.id] | 0) * 10; }); return x; }

  /* mynt: Skolleden skickar elevens saldo i #pv-N-kod, övningen skickar tillbaka #mynt-N-...-dia-... */
  var bas = 0, m = location.hash.match(/^#pv-(\d{1,5})-([a-z0-9]{3})$/);
  if (m && h3('pv-' + m[1] + SALT) === m[2]) { bas = +m[1]; try { sessionStorage.setItem(KEY + '.bas', bas); } catch (e) {} }
  else { try { bas = +sessionStorage.getItem(KEY + '.bas') || 0; } catch (e) {} }
  function pend(n) { try { if (n != null) sessionStorage.setItem(KEY + '.pend', n); return +sessionStorage.getItem(KEY + '.pend') || 0; } catch (e) { return 0; } }
  function hemUrl() {
    var n = Math.min(999, pend()), h = '#', xp = xpTot();
    if (n) { var r = Math.random().toString(36).slice(2, 7); while (r.length < 5) r += 'x'; h += 'mynt-' + n + '-' + r + h3(n + '-' + r + SALT) + '-'; }
    h += 'dia-' + KEY + '-' + xp + '-' + h3(KEY + '-' + xp + SALT);
    return '../../' + h;
  }
  function hud() {
    var n = pend(), a = $('hem');
    a.className = 'chip' + (n ? ' has' : '');
    a.innerHTML = '🏠 Skolleden' + (n ? ' <span>+' + n + ' 🪙</span>' : '');
    a.href = hemUrl();
    $('saldo').textContent = '🪙 ' + (bas + n);
  }

  /* figurer */
  var FIG = L.figurer || {}, FK = Object.keys(FIG);
  function fig(k) { return FIG[k] || FIG[FK[0]] || { namn: '', emoji: '⭐' }; }
  function av(k, sz) {
    var f = fig(k);
    return '<span class="av' + (sz ? ' ' + sz : '') + '" style="--c:' + esc(f.farg || '#7B5CD6') + '" aria-hidden="true"><span>' + esc(f.emoji || '⭐') + '</span>' +
      (f.bild ? '<img src="' + esc(f.bild) + '" alt="" onerror="this.remove()">' : '') + '</span>';
  }
  function bub(k, txt, cls) {
    var f = fig(k);
    return '<div class="bub' + (cls ? ' ' + cls : '') + '" style="--c:' + esc(f.farg || '#7B5CD6') + '">' + av(k, 'sm') + '<div class="say"><b>' + esc(f.namn) + '</b>' + txt + '</div></div>';
  }
  var RATT = ['Rätt!', 'Snyggt!', 'Precis så!', 'Bra jobbat!', 'Helt rätt!', 'Toppen!'];

  /* startvyn */
  function hub() {
    var duo = FK.slice(0, 3).map(function (k) { return av(k, 'lg'); }).join('');
    var h = '<div class="panel"><div class="hero"><div class="duo">' + duo + '</div><div><h2>' + esc(L.titel) + '</h2><p class="muted">' + esc(L.hej || '') + '</p></div></div>';
    h += '<div class="grid">' + UPP.map(function (u, i) {
      var s = P.s[u.id] | 0;
      return '<button class="card' + (s ? ' klar' : '') + '" data-i="' + i + '"><span class="e" aria-hidden="true">' + esc(u.emoji || '⭐') + '</span><h3>' + esc(u.title) + '</h3>' +
        '<small>' + u.questions.length + ' uppgifter</small><span class="stars" aria-label="' + s + ' av 3 stjärnor">' + [0, 1, 2].map(function (j) { return j < s ? '<i>★</i>' : '★'; }).join('') + '</span></button>';
    }).join('') + '</div>';
    if (!UPP.length) h += '<p>Det finns inga uppdrag här än.</p>';
    h += '<p class="hint">☁️ ' + (window.PVK && PVK.elev && PVK.elev.sess && PVK.elev.sess() ? 'Framstegen sparas på ditt konto.' : 'Framstegen sparas i den här webbläsaren.') + '</p></div>';
    $('app').innerHTML = h;
    document.querySelectorAll('.card').forEach(function (b) { b.onclick = function () { starta(+b.dataset.i); }; });
    hud(); window.scrollTo(0, 0);
  }

  /* ett uppdrag */
  var U, qi, poang, svarat;
  function starta(i) {
    U = UPP[i]; qi = -1; poang = 0;
    $('app').innerHTML = '<div class="panel"><div class="qh"><span class="e" aria-hidden="true">' + esc(U.emoji || '⭐') + '</span><div><div class="typ">Uppdrag</div><h2>' + esc(U.title) + '</h2></div></div>' +
      bub(U.who, esc(U.intro || 'Nu kör vi!')) + '<div class="btns"><button class="btn" id="go">Starta</button><button class="btn ghost" id="bk">← Alla uppdrag</button></div></div>';
    $('go').onclick = nasta; $('bk').onclick = hub; $('go').focus(); window.scrollTo(0, 0);
  }
  var TYPN = { mc: 'Välj rätt svar', tf: 'Sant eller falskt?', multi: 'Välj alla som stämmer', order: 'Lägg i rätt ordning', match: 'Para ihop', sort: 'Sortera', write: 'Skriv själv' };
  function nasta() {
    qi++; svarat = false;
    if (qi >= U.questions.length) return klar();
    var q = U.questions[qi], k = q.k || 'mc';
    var h = '<div class="panel"><div class="top"><div class="bar"><i style="width:' + (qi / U.questions.length * 100) + '%"></i></div><span>' + (qi + 1) + ' / ' + U.questions.length + '</span></div>' +
      '<div class="qh">' + (q.emoji ? '<span class="e" aria-hidden="true">' + esc(q.emoji) + '</span>' : '') + '<div><div class="typ">' + esc(TYPN[k] || '') + '</div><h2>' + esc(q.q) + '</h2></div></div><div id="qa"></div><div id="fb" aria-live="polite"></div></div>';
    $('app').innerHTML = h;
    (VY[k] || VY.mc)(q, $('qa'));
    window.scrollTo(0, 0);
  }
  function svar(ok, txt) {
    if (svarat) return; svarat = true; if (ok) poang++;
    var q = U.questions[qi];
    var t = ok ? pick1((fig(U.who).ratt && fig(U.who).ratt.length) ? fig(U.who).ratt : RATT) + (q.tip && q.k !== 'write' ? ' ' + esc(q.tip) : '') :
      (txt ? txt + ' ' : '') + (q.tip ? esc(q.tip) : '');
    $('fb').innerHTML = bub(U.who, t || 'Inte riktigt.', ok ? 'ok' : 'bad') +
      '<button class="btn" id="nx">' + (qi + 1 < U.questions.length ? 'Nästa' : 'Se resultatet') + ' →</button>';
    $('nx').onclick = nasta; $('nx').focus();
  }
  function knapp(txt, extra) { return '<button class="opt"' + (extra || '') + '>' + esc(txt) + '</button>'; }
  function kollaKnapp(box, fn, redo) {
    var b = document.createElement('button'); b.className = 'btn sec'; b.textContent = 'Kolla svaret';
    var m = document.createElement('div'); m.className = 'hint'; m.setAttribute('aria-live', 'polite');
    b.onclick = function () { if (svarat) return; if (redo && !redo()) { m.textContent = 'Välj ett svar på varje rad först.'; return; } m.textContent = ''; b.disabled = true; fn(); };
    box.appendChild(b); box.appendChild(m); return b;
  }

  var VY = {
    mc: function (q, box) {
      var opts = shuf([q.a].concat((q.w || []).filter(Boolean)));
      box.innerHTML = '<div class="opts' + (opts.every(function (o) { return String(o).length < 28; }) && opts.length === 4 ? ' two' : '') + '">' + opts.map(function (o) { return knapp(o, ' data-o="' + esc(o) + '"'); }).join('') + '</div>';
      box.querySelectorAll('.opt').forEach(function (b) {
        b.onclick = function () {
          if (svarat) return; var ok = b.dataset.o === String(q.a);
          box.querySelectorAll('.opt').forEach(function (x) { x.disabled = true; if (x.dataset.o === String(q.a)) x.classList.add('ok'); });
          if (!ok) b.classList.add('bad');
          svar(ok, ok ? '' : 'Rätt svar är: <b>' + esc(q.a) + '</b>.');
        };
      });
    },
    tf: function (q, box) {
      var facit = q.a === true || q.a === 'true' || q.a === 'Sant';
      box.innerHTML = '<div class="opts two">' + knapp('👍 Sant', ' data-v="1"') + knapp('👎 Falskt', ' data-v="0"') + '</div>';
      box.querySelectorAll('.opt').forEach(function (b) {
        b.onclick = function () {
          if (svarat) return; var ok = (b.dataset.v === '1') === facit;
          box.querySelectorAll('.opt').forEach(function (x) { x.disabled = true; if ((x.dataset.v === '1') === facit) x.classList.add('ok'); });
          if (!ok) b.classList.add('bad');
          svar(ok, ok ? '' : 'Det är faktiskt <b>' + (facit ? 'sant' : 'falskt') + '</b>.');
        };
      });
    },
    multi: function (q, box) {
      var ratt = (q.a || []).map(String), opts = shuf((q.options || []).map(String));
      box.innerHTML = '<div class="opts">' + opts.map(function (o) { return knapp(o, ' aria-pressed="false" data-o="' + esc(o) + '"'); }).join('') + '</div>';
      box.querySelectorAll('.opt').forEach(function (b) { b.onclick = function () { if (!svarat) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); }; });
      kollaKnapp(box, function () {
        var ok = true;
        box.querySelectorAll('.opt').forEach(function (b) {
          var val = b.getAttribute('aria-pressed') === 'true', ska = ratt.indexOf(b.dataset.o) >= 0; b.disabled = true;
          if (val && ska) b.classList.add('ok'); else if (val && !ska) { b.classList.add('bad'); ok = false; } else if (!val && ska) { b.classList.add('miss'); ok = false; }
        });
        svar(ok, ok ? '' : 'De gröna är rätt.');
      });
    },
    order: function (q, box) {
      var facit = (q.items || []).map(String), cur = shuf(facit);
      var g = 0; while (facit.length > 1 && cur.join('\n') === facit.join('\n') && g++ < 10) cur = shuf(facit);
      var lista = document.createElement('div'); box.appendChild(lista);
      function rita(visa) {
        lista.innerHTML = cur.map(function (t, i) {
          var c = visa ? (t === facit[i] ? ' ok' : ' bad') : '';
          return '<div class="row' + c + '"><span class="t">' + (i + 1) + '. ' + esc(t) + '</span>' + (visa ? '' :
            '<button class="mv" data-u="' + i + '" aria-label="Flytta upp ' + esc(t) + '"' + (i ? '' : ' disabled') + '>↑</button><button class="mv" data-n="' + i + '" aria-label="Flytta ner ' + esc(t) + '"' + (i < cur.length - 1 ? '' : ' disabled') + '>↓</button>') + '</div>';
        }).join('');
        lista.querySelectorAll('[data-u]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.u, t = cur[i - 1]; cur[i - 1] = cur[i]; cur[i] = t; rita(); var f = lista.querySelector('[data-u="' + (i - 1) + '"]') || lista.querySelector('[data-n="' + (i - 1) + '"]'); if (f) f.focus(); }; });
        lista.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.n, t = cur[i + 1]; cur[i + 1] = cur[i]; cur[i] = t; rita(); var f = lista.querySelector('[data-n="' + (i + 1) + '"]') || lista.querySelector('[data-u="' + (i + 1) + '"]'); if (f) f.focus(); }; });
      }
      rita();
      kollaKnapp(box, function () {
        var ok = cur.join('\n') === facit.join('\n'); rita(true);
        svar(ok, ok ? '' : 'Rätt ordning: ' + facit.map(function (t, i) { return (i + 1) + '. ' + esc(t); }).join(', ') + '.');
      });
    },
    match: function (q, box) {
      var par = (q.pairs || []).map(split).filter(function (p) { return p[0] && p[1]; }), hoger = shuf(par.map(function (p) { return p[1]; }));
      box.innerHTML = par.map(function (p, i) {
        return '<div class="row"><span class="t">' + esc(p[0]) + '</span><select data-i="' + i + '" aria-label="Para ihop med ' + esc(p[0]) + '"><option value="">Välj…</option>' +
          hoger.map(function (r) { return '<option>' + esc(r) + '</option>'; }).join('') + '</select></div>';
      }).join('');
      kollaKnapp(box, function () {
        var ok = true;
        box.querySelectorAll('select').forEach(function (s) {
          var p = par[+s.dataset.i], r = same(s.value, p[1]); s.disabled = true; if (!r) ok = false;
          s.parentNode.classList.add(r ? 'ok' : 'bad');
          if (!r) s.insertAdjacentHTML('afterend', '<span class="hint">→ ' + esc(p[1]) + '</span>');
        });
        svar(ok, ok ? '' : 'Titta på de röda raderna.');
      }, function () { return Array.prototype.every.call(box.querySelectorAll('select'), function (s) { return s.value; }); });
    },
    sort: function (q, box) {
      var grupper = (q.groups || []).map(String), saker = shuf((q.items || []).map(split).filter(function (p) { return p[0]; }));
      box.innerHTML = saker.map(function (p, i) {
        return '<div class="row sortrow" data-i="' + i + '"><span class="t">' + esc(p[0]) + '</span><span class="seg" role="group" aria-label="' + esc(p[0]) + '">' +
          grupper.map(function (g) { return '<button type="button" aria-pressed="false">' + esc(g) + '</button>'; }).join('') + '</span></div>';
      }).join('');
      box.querySelectorAll('.seg').forEach(function (s) { s.querySelectorAll('button').forEach(function (b) { b.onclick = function () { if (svarat) return; s.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); }; }); });
      kollaKnapp(box, function () {
        var ok = true;
        box.querySelectorAll('.sortrow').forEach(function (r) {
          var p = saker[+r.dataset.i], v = r.querySelector('[aria-pressed="true"]'), rr = v && same(v.textContent, p[1]);
          r.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
          r.classList.add(rr ? 'ok' : 'bad'); if (!rr) { ok = false; r.insertAdjacentHTML('beforeend', '<span class="hint">→ ' + esc(p[1]) + '</span>'); }
        });
        svar(ok, ok ? '' : 'Titta på de röda raderna.');
      }, function () { return Array.prototype.every.call(box.querySelectorAll('.seg'), function (s) { return s.querySelector('[aria-pressed="true"]'); }); });
    },
    write: function (q, box) {
      var tid = U.id + '-' + qi, min = +q.min || 0, lista = (q.checklist || []).filter(Boolean);
      box.innerHTML = (q.hint ? '<p class="muted">' + esc(q.hint) + '</p>' : '') + '<textarea id="txt" aria-label="' + esc(q.q) + '"></textarea><div class="hint" id="wc"></div>' +
        (lista.length ? '<p><b>Kolla att du har med:</b></p>' + lista.map(function (c, i) { return '<label class="check"><input type="checkbox" data-c="' + i + '"><span>' + esc(c) + '</span></label>'; }).join('') : '');
      var ta = $('txt'); ta.value = P.t[tid] || '';
      var b = kollaKnapp(box, function () { P.t[tid] = ta.value.slice(0, 4000); sparaP(P); svar(true); });
      b.textContent = 'Jag är klar';
      function upd() {
        var n = (ta.value.match(/[\wåäöéüß]+/gi) || []).length, alla = Array.prototype.every.call(box.querySelectorAll('[data-c]'), function (c) { return c.checked; });
        $('wc').textContent = n + ' ord' + (min ? ' (minst ' + min + ')' : '');
        b.disabled = svarat || n < min || !alla;
      }
      ta.oninput = function () { P.t[tid] = ta.value.slice(0, 4000); clearTimeout(ta._t); ta._t = setTimeout(function () { sparaP(P); }, 800); upd(); };
      box.querySelectorAll('[data-c]').forEach(function (c) { c.onchange = upd; });
      upd(); ta.focus();
    }
  };

  function klar() {
    var n = U.questions.length, andel = n ? poang / n : 0, s = andel >= 0.9 ? 3 : andel >= 0.6 ? 2 : 1;
    var forsta = !P.s[U.id], nyMynt = P.d[U.id] !== idag();
    if (s > (P.s[U.id] | 0)) P.s[U.id] = s;
    var mynt = 0;
    if (nyMynt) { mynt = s * 2 + (forsta ? 2 : 0); P.d[U.id] = idag(); pend(pend() + mynt); }
    sparaP(P); hud();
    var big = s === 3 ? '🏆' : s === 2 ? '⭐' : '💪';
    var nasta = UPP.indexOf(U) + 1 < UPP.length ? UPP.indexOf(U) + 1 : -1;
    $('app').innerHTML = '<div class="panel"><div class="mid"><div class="big" aria-hidden="true">' + big + '</div><h2>' + poang + ' av ' + n + ' rätt!</h2>' +
      '<div class="stars" style="font-size:2rem" aria-label="' + s + ' av 3 stjärnor">' + [0, 1, 2].map(function (j) { return j < s ? '<i>★</i>' : '★'; }).join('') + '</div>' +
      '<p>' + (mynt ? 'Du har tjänat <b>' + mynt + ' 🪙</b>. De följer med när du går tillbaka till Skolleden.' : 'Du har redan fått mynt för det här uppdraget i dag. Stjärnorna räknas ändå!') + '</p></div>' +
      bub(U.who, s === 3 ? 'Wow, vilket jobb!' : s === 2 ? 'Bra kämpat! Kör igen om du vill ha tre stjärnor.' : 'Bra att du kämpade! Testa igen, det blir lättare varje gång.') +
      '<div class="btns" style="justify-content:center">' + (nasta >= 0 ? '<button class="btn" id="nu">Nästa uppdrag →</button>' : '') +
      '<button class="btn sec" id="ig">Kör igen</button><button class="btn ghost" id="bk">Alla uppdrag</button><a class="btn ghost" href="' + esc(hemUrl()) + '" id="hm">🏠 Till Skolleden</a></div></div>';
    if (nasta >= 0) $('nu').onclick = function () { starta(nasta); };
    $('ig').onclick = function () { starta(UPP.indexOf(U)); };
    $('bk').onclick = hub;
    $('hm').onclick = function () { pend(0); };
    (nasta >= 0 ? $('nu') : $('ig')).focus();
  }

  /* sidhuvudet */
  document.title = L.titel + ' – Skolleden';
  $('rub').textContent = L.titel;
  if (L.ikon) $('lg').innerHTML = '<img src="' + esc(L.ikon) + '" alt="">';
  $('hem').addEventListener('click', function () { this.href = hemUrl(); pend(0); });
  hub();
})();
