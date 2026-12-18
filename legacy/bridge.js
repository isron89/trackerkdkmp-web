/*
 * Jembatan UI lama → tracker-kdkmp-api.
 *
 * UI lama (legacy/src/*.html, salinan apa adanya dari tracker-kdkmp-gcp) memanggil server lewat
 * google.script.run.<fn>(...). Berkas ini menyediakan objek itu dan meneruskan setiap panggilan ke API baru:
 *
 *   api(token, method, args)         -> POST /api/v1/rpc/:method   { args }   (sesi dari cookie HttpOnly)
 *   api(.., 'setPin', [pin, lama])   -> PUT  /api/v1/me/pin
 *   api(.., 'getModule', [nama])     -> GET  <base>lama/mod/<nama>.js (berkas statis web ini)
 *   loginStart / verifyPin / requestOtp / verifyOtp / logout -> /api/v1/auth/*
 *
 * Token di localStorage tidak lagi berisi token sesi: isinya penanda "cookie". Browser yang masih
 * menyimpan token lama menukarnya sekali ke cookie lewat /auth/session/adopt (masa cutover).
 * Tidak ada OTP, PIN, atau token yang ditulis ke console.
 */
(function () {
  'use strict';
  var API = '/api/v1';
  var MOD_BASE = window.__KDKMP_MOD_BASE__ || '/lama/mod/';
  var MODULES = { xlsx: 1, docs: 1, panduan: 1, snap: 1 };
  var CSRF_NAMES = ['__Host-kdkmp_csrf', 'kdkmp_csrf'];
  var TOKEN_KEY = 'kdkmp_token';
  var MARK = 'cookie';

  function readCookie(name) {
    var parts = document.cookie ? document.cookie.split(/;\s*/) : [];
    for (var i = 0; i < parts.length; i++) {
      var j = parts[i].indexOf('=');
      if (j > 0 && parts[i].slice(0, j) === name) return decodeURIComponent(parts[i].slice(j + 1));
    }
    return '';
  }
  function csrf() {
    for (var i = 0; i < CSRF_NAMES.length; i++) {
      var v = readCookie(CSRF_NAMES[i]);
      if (v) return v;
    }
    return '';
  }
  function ensureCsrf() {
    if (csrf()) return Promise.resolve();
    return fetch(API + '/auth/csrf', { credentials: 'same-origin' }).then(function () {});
  }
  function netErr(e) {
    return new Error(
      e && /fetch|network/i.test(String(e.message || e))
        ? 'Koneksi ke server terputus. Periksa internet lalu coba lagi.'
        : (e && e.message) || String(e),
    );
  }
  function http(method, path, body) {
    var unsafe = method !== 'GET';
    return (unsafe ? ensureCsrf() : Promise.resolve())
      .then(function () {
        var h = { Accept: 'application/json' };
        if (body !== undefined) h['Content-Type'] = 'application/json';
        if (unsafe) h['X-CSRF-Token'] = csrf();
        return fetch(API + path, {
          method: method,
          headers: h,
          credentials: 'same-origin',
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      }, netErr)
      .then(
        function (r) {
          return r
            .json()
            .catch(function () {
              throw new Error('Server tidak merespons (' + r.status + ')');
            })
            .then(function (j) {
              if (r.ok) return j;
              var er = (j && j.error) || {};
              var msg = er.message || 'Kesalahan server';
              // UI lama mengenali sesi habis dari awalan "AUTH" (sessionExpired App.html)
              if ((r.status === 401 || er.code === 'AUTH') && !/AUTH/.test(msg)) msg = 'AUTH: ' + msg;
              throw new Error(msg);
            });
        },
        function (e) {
          throw netErr(e);
        },
      );
  }

  // token lama di localStorage -> cookie (sekali), panggilan lain menunggu
  var gate = (function () {
    var t = '';
    try {
      t = localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      /* mode privat */
    }
    if (!/^[0-9a-f]{64}$/i.test(t)) return Promise.resolve();
    return http('POST', '/auth/session/adopt', { token: t }).then(
      function () {
        try {
          localStorage.setItem(TOKEN_KEY, MARK);
        } catch {}
      },
      function () {
        /* sesi lama tidak berlaku: biarkan, UI lama akan menampilkan login */
      },
    );
  })();

  function loggedIn(r) {
    return { token: MARK, user: r.user, needPin: r.needPin, canResetPin: r.canResetPin };
  }

  function apiCall(method, args) {
    args = Array.isArray(args) ? args : [];
    if (method === 'getModule') {
      var n = String(args[0]);
      if (!MODULES[n]) return Promise.reject(new Error('Modul tidak dikenal: ' + n));
      return fetch(MOD_BASE + n + '.js', { credentials: 'same-origin' }).then(
        function (r) {
          if (!r.ok) throw new Error('Modul gagal dimuat (' + r.status + ')');
          return r.text();
        },
        function (e) {
          throw netErr(e);
        },
      );
    }
    if (method === 'setPin') {
      var b = { pin: String(args[0] == null ? '' : args[0]) };
      if (args[1] != null && args[1] !== '') b.oldPin = String(args[1]);
      return http('PUT', '/me/pin', b);
    }
    return http('POST', '/rpc/' + encodeURIComponent(method), { args: args }).then(function (j) {
      var r = j.result;
      // getIndex lama mengembalikan teks JSON (IDXC.full memakai JSON.parse)
      if (method === 'getIndex' && r !== null && typeof r !== 'string') r = JSON.stringify(r);
      return r;
    });
  }

  var FN = {
    api: function (_token, method, args) {
      return apiCall(String(method), args);
    },
    loginStart: function (email) {
      return http('POST', '/auth/start', { email: String(email) });
    },
    verifyPin: function (email, pin) {
      return http('POST', '/auth/pin', { email: String(email), pin: String(pin) }).then(loggedIn);
    },
    requestOtp: function (email) {
      return http('POST', '/auth/otp', { email: String(email) });
    },
    verifyOtp: function (email, code) {
      return http('POST', '/auth/otp/verify', { email: String(email), code: String(code) }).then(loggedIn);
    },
    logout: function () {
      return http('POST', '/auth/logout', {}).then(function () {
        return true;
      });
    },
  };

  function runner(ok, fail) {
    return new Proxy(
      {},
      {
        get: function (_t, k) {
          if (k === 'withSuccessHandler')
            return function (f) {
              return runner(f, fail);
            };
          if (k === 'withFailureHandler')
            return function (f) {
              return runner(ok, f);
            };
          if (k === 'withUserObject')
            return function () {
              return runner(ok, fail);
            };
          return function () {
            var args = Array.prototype.slice.call(arguments);
            var f = FN[k];
            gate
              .then(function () {
                if (!f) throw new Error('Fungsi tidak tersedia');
                return f.apply(null, args);
              })
              .then(
                function (r) {
                  if (ok) ok(r === undefined ? null : r);
                },
                function (e) {
                  var x = e instanceof Error ? e : new Error(String(e));
                  if (fail) fail(x);
                  else console.error(x.message);
                },
              );
          };
        },
      },
    );
  }

  window.google = window.google || {};
  window.google.script = {
    run: runner(null, null),
    host: { close: function () {}, setHeight: function () {}, editor: {} },
    url: {
      getLocation: function (cb) {
        cb({ hash: location.hash.slice(1), parameter: {}, parameters: {} });
      },
    },
  };
})();
