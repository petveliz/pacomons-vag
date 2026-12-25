/* Skolleden: klasskod och lärarnas inställningar.
   Används av startsidan, övningarna och lärarpanelen.
   Eleverna har inga konton: bara klasskoden sparas, i elevens webbläsare. */
(function () {
  var C = window.PV_SB || {}, LIVE = !!(C.url && C.key);
  var K = 'pv-klass', CK = 'pv-klassdata', DB = 'pv-demo-db';
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); }
  function demoDb() {
    var d = null; try { d = JSON.parse(ls.get(DB)); } catch (e) {}
    d = d || {}; d.larare = d.larare || []; d.klasser = d.klasser || []; d.inst = d.inst || [];
    return d;
  }
  function saveDemo(d) { ls.set(DB, JSON.stringify(d)); }
  function demoKlass(kod) {
    var d = demoDb(), k = d.klasser.filter(function (x) { return x.kod === kod; })[0];
    if (!k) return null;
    return { namn: k.namn, lektioner: d.inst.filter(function (i) { return i.klass_kod === kod; }) };
  }
  function fetchKlass(kod) {
    if (!LIVE) return Promise.resolve(demoKlass(kod));
    return fetch(C.url.replace(/\/$/, '') + '/rest/v1/rpc/klass_data', {
      method: 'POST',
      headers: (function () { var h = { apikey: C.key, 'Content-Type': 'application/json' };
        /* gamla anon-nycklar är JWT och skickas även som Bearer; nya sb_publishable_ bara som apikey */
        if (/^eyJ/.test(C.key)) h.Authorization = 'Bearer ' + C.key; return h; })(),
      body: JSON.stringify({ p_kod: kod })
    }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  var exportMode = /pvexport/.test(location.hash);
  var kod = norm(ls.get(K)), cache = null;
  try { cache = JSON.parse(ls.get(CK)); } catch (e) {}
  if (!kod || (cache && cache.kod !== kod)) cache = null;
  if (!LIVE && kod) { var dk = demoKlass(kod); cache = dk ? { kod: kod, d: dk } : null; }

  var PVK = {
    live: LIVE, norm: norm, demoDb: demoDb, saveDemo: saveDemo, fetchKlass: fetchKlass,
    kod: function () { return kod; },
    data: function () { return cache && cache.d; },
    inst: function (k) {
      var d = PVK.data(); if (!d || !d.lektioner) return null;
      return d.lektioner.filter(function (x) { return x.lektion === k; })[0] || null;
    },
    /* övningarna lämnar sitt standardinnehåll här; läraren kan ha bytt ut det */
    ovr: function (k, def) {
      (window.PV_DEF = window.PV_DEF || {})[k] = JSON.parse(JSON.stringify(def));
      if (exportMode) return def;
      var i = PVK.inst(k);
      return i && Array.isArray(i.innehall) && i.innehall.length ? i.innehall : def;
    },
    setKod: function (v) {
      v = norm(v);
      if (!v) { ls.del(K); ls.del(CK); kod = ''; cache = null; return Promise.resolve({ ok: true, d: null }); }
      return fetchKlass(v).then(function (d) {
        if (!d) return { ok: false };
        kod = v; cache = { kod: v, d: d };
        ls.set(K, v); ls.set(CK, JSON.stringify({ kod: v, d: d, t: Date.now() }));
        return { ok: true, d: d };
      });
    },
    /* hämtar lärarens senaste ändringar; true om något ändrats */
    refresh: function () {
      if (!LIVE || !kod) return Promise.resolve(false);
      return fetchKlass(kod).then(function (d) {
        var old = JSON.stringify(cache ? cache.d : null), nu = JSON.stringify(d);
        if (old === nu) return false;
        cache = d ? { kod: kod, d: d } : null;
        if (d) ls.set(CK, JSON.stringify({ kod: kod, d: d, t: Date.now() })); else ls.del(CK);
        return true;
      });
    }
  };
  window.PVK = PVK;
  if (LIVE && kod && !exportMode) {
    PVK.refresh().then(function (ch) {
      if (ch) { try { window.dispatchEvent(new Event('pvk-andrad')); } catch (e) {} }
    }).catch(function () {});
  }
})();
