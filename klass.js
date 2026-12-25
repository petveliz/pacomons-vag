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
  /* används vid elevinloggning: elevens egna inställningar följer med kontot */
  PVK.useData = function (k, d) {
    k = norm(k); if (!k) return;
    kod = k; cache = d ? { kod: k, d: d } : null;
    ls.set(K, k); if (d) ls.set(CK, JSON.stringify({ kod: k, d: d, t: Date.now() })); else ls.del(CK);
  };

  /* ---------- elevkonton: smeknamn + lösenord ---------- */
  var EK = 'pv-elev';
  function rpc(fn, args) {
    return fetch(C.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: (function () { var h = { apikey: C.key, 'Content-Type': 'application/json' };
        if (/^eyJ/.test(C.key)) h.Authorization = 'Bearer ' + C.key; return h; })(),
      body: JSON.stringify(args)
    }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.status === 204 ? null : r.json(); });
  }
  function demoElev(anv) {
    var d = demoDb(); anv = String(anv || '').trim().toLowerCase();
    return { db: d, k: d.klasser.filter(function (x) { return x.anvandarnamn === anv; })[0] };
  }
  function sess() { try { return JSON.parse(ls.get(EK)) || null; } catch (e) { return null; } }
  PVK.elev = {
    sess: sess,
    loggaIn: function (anv, losen) {
      var p = LIVE ? rpc('elev_logga_in', { p_anv: anv, p_losen: losen }) : Promise.resolve((function () {
        var r = demoElev(anv); if (!r.k || r.k.losen !== losen) return { fel: 'fel' };
        return { token: 'demo-' + r.k.kod, kod: r.k.kod, namn: r.k.namn, data: r.k.data || null, rev: r.k.rev || 0, klass: demoKlass(r.k.kod) };
      })());
      return p.then(function (r) {
        if (r && r.token) { ls.set(EK, JSON.stringify({ token: r.token, kod: r.kod, namn: r.namn })); PVK.useData(r.kod, r.klass); }
        return r;
      });
    },
    hamta: function () {
      var s = sess(); if (!s) return Promise.resolve({ fel: 'session' });
      var p = LIVE ? rpc('elev_hamta', { p_token: s.token }) : Promise.resolve((function () {
        var d = demoDb(), k = d.klasser.filter(function (x) { return 'demo-' + x.kod === s.token; })[0];
        return k ? { kod: k.kod, namn: k.namn, data: k.data || null, rev: k.rev || 0, klass: demoKlass(k.kod) } : { fel: 'session' };
      })());
      return p.then(function (r) { if (r && r.kod) PVK.useData(r.kod, r.klass); return r; });
    },
    spara: function (data, rev) {
      var s = sess(); if (!s) return Promise.resolve({ fel: 'session' });
      if (LIVE) return rpc('elev_spara', { p_token: s.token, p_data: data, p_rev: rev || 0 });
      var d = demoDb(), k = d.klasser.filter(function (x) { return 'demo-' + x.kod === s.token; })[0];
      if (!k) return Promise.resolve({ fel: 'session' });
      if ((k.rev || 0) !== (rev || 0)) return Promise.resolve({ konflikt: true, data: k.data, rev: k.rev || 0 });
      k.data = data; k.rev = (k.rev || 0) + 1; k.data_uppdaterad = new Date().toISOString(); saveDemo(d);
      return Promise.resolve({ rev: k.rev });
    },
    loggaUt: function () {
      var s = sess(); ls.del(EK); ls.del(K); ls.del(CK); kod = ''; cache = null;
      if (s && LIVE) return rpc('elev_logga_ut', { p_token: s.token }).catch(function () {});
      return Promise.resolve();
    }
  };

  window.PVK = PVK;
  if (LIVE && kod && !exportMode) {
    PVK.refresh().then(function (ch) {
      if (ch) { try { window.dispatchEvent(new Event('pvk-andrad')); } catch (e) {} }
    }).catch(function () {});
  }
})();
