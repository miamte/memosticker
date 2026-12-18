/* 아이폰·아이패드·웹용: 안드로이드 앱의 Native 다리를 브라우저에서 흉내 낸다. 세션과 AI 키는 이 기기 브라우저에만 저장. */
(function () {
  if (window.Native) return;
  document.documentElement.classList.add('webapp');
  var BASE = 'https://cthsoqrgiyejcauducpn.supabase.co', KEY = 'sb_publishable_CsyQG8JJroNsGjTVoXvnpg_dvbzLYGF';
  var HERE = location.origin + location.pathname;
  var LS = window.localStorage;
  function get(k) { try { return JSON.parse(LS.getItem('ms.' + k)); } catch (e) { return null; } }
  function set(k, v) { if (v == null) LS.removeItem('ms.' + k); else LS.setItem('ms.' + k, JSON.stringify(v)); }
  function b64url(bytes) { var s = ''; bytes.forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function enc(t) { return btoa(unescape(encodeURIComponent(t))); }
  function reply(id, code, text, already) {
    var ok = code >= 200 && code < 300;
    if (!ok && code > 0 && !already) text = JSON.stringify({ status: code, message: text });
    setTimeout(function () { window.Native_cb && window.Native_cb(id, ok, enc(text || '')); }, 0);
  }
  function keep(j) {
    var s = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000 };
    var u = j.user || {}, md = u.user_metadata || {};
    s.email = u.email || (get('s') || {}).email || ''; s.name = md.full_name || md.name || (get('s') || {}).name || '';
    set('s', s);
  }
  async function raw(method, url, body, bearer, prefer) {
    var h = { apikey: KEY, 'Content-Type': 'application/json; charset=utf-8' };
    if (bearer) h.Authorization = 'Bearer ' + bearer;
    if (prefer) h.Prefer = prefer;
    try { var r = await fetch(url, { method: method, headers: h, body: body || undefined }); return [r.status, await r.text()]; }
    catch (e) { return [0, JSON.stringify({ status: 0, message: '인터넷 연결을 확인해 주세요' })]; }
  }
  var refreshing = null;
  function refresh() {
    if (refreshing) return refreshing;
    refreshing = (async function () {
      var s = get('s'); if (!s || !s.refresh) return false;
      var r = await raw('POST', BASE + '/auth/v1/token?grant_type=refresh_token', JSON.stringify({ refresh_token: s.refresh }));
      if (r[0] === 200) { keep(JSON.parse(r[1])); return true; }
      if (r[0] === 400 || r[0] === 401) set('s', null);
      return false;
    })().finally(function () { refreshing = null; });
    return refreshing;
  }
  function uid() { try { var p = ((get('s') || {}).access || '').split('.')[1]; return JSON.parse(decodeURIComponent(escape(atob(p.replace(/-/g, '+').replace(/_/g, '/'))))).sub || ''; } catch (e) { return ''; } }

  window.Native = {
    web: true,
    getToken: function () { return ''; },
    setToken: function () { },
    signedIn: function () { return !!(get('s') && get('s').refresh); },
    account: function () { var s = get('s') || {}; return JSON.stringify({ id: uid(), email: s.email || '', name: s.name || '' }); },
    login: async function () {
      var r = new Uint8Array(48); crypto.getRandomValues(r); var v = b64url(r);
      var d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
      set('verifier', v);
      location.href = BASE + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(HERE) + '&code_challenge=' + b64url(d) + '&code_challenge_method=s256';
    },
    logout: function () { set('s', null); },
    cloud: async function (id, method, path, body, prefer) {
      if (!this.signedIn()) return reply(id, 401, '로그인이 필요해요');
      for (var i = 0; i < 2; i++) {
        if (Date.now() > (get('s') || {}).exp) await refresh();
        var r = await raw(method, BASE + path, body, (get('s') || {}).access, prefer);
        if (r[0] === 401 && i === 0 && await refresh()) continue;
        return reply(id, r[0], r[1]);
      }
      reply(id, 401, '다시 로그인해 주세요');
    },
    request: function (id) { reply(id, 0, JSON.stringify({ status: 0, code: 'no_native', message: '노션 연결은 PC·갤럭시 앱에서 해 주세요' }), true); },
    getAI: function () { var a = get('ai') || {}; return JSON.stringify({ provider: a.provider || '', model: a.model || '', hasKey: !!a.key }); },
    setAI: function (json) { var n = {}; try { n = JSON.parse(json); } catch (e) { return; } var a = get('ai') || {}; a.provider = n.provider || ''; a.model = n.model || ''; if (n.key != null) a.key = String(n.key).trim(); set('ai', a); },
    ai: async function (id, url, headers, body) {
      try {
        var u = new URL(url);
        if (u.protocol !== 'https:' || ['generativelanguage.googleapis.com', 'api.anthropic.com', 'api.openai.com', 'api.groq.com'].indexOf(u.hostname) < 0) throw new Error('허용되지 않은 주소');
        var key = (get('ai') || {}).key || '', hs = JSON.parse(headers), h = {};
        Object.keys(hs).forEach(function (k) { h[k] = String(hs[k]).replace('__KEY__', key); });
        if (u.hostname === 'api.anthropic.com') h['anthropic-dangerous-direct-browser-access'] = 'true';
        var r = await fetch(url, { method: 'POST', headers: h, body: body }), t = await r.text();
        if (r.status >= 400) { var rawj = null; try { rawj = JSON.parse(t); } catch (e) { } return reply(id, r.status, JSON.stringify({ status: r.status, message: 'AI 오류', raw: rawj }), true); }
        reply(id, r.status, t);
      } catch (e) { reply(id, 0, JSON.stringify({ status: 0, message: String(e.message || e) }), true); }
    },
    openUrl: function (u) { if (/^https:\/\//.test(u)) window.open(u, '_blank', 'noopener'); },
    refreshWidget: function () { },
    // 웹 푸시 알림 (아이폰은 홈 화면 앱에서만)
    pushState: function () {
      var ios = /iPhone|iPod|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
      var sa = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !sa ? 'need-install' : 'unsupported';
      if (Notification.permission === 'denied') return 'denied';
      return get('push') && Notification.permission === 'granted' ? 'granted' : 'default';
    },
    pushEnable: async function (id) {
      try {
        if (!this.signedIn()) throw new Error('먼저 로그인해 주세요');
        var p = await Notification.requestPermission(); if (p !== 'granted') throw new Error(p === 'denied' ? '알림이 차단돼 있어요. 설정에서 허용해 주세요' : '알림을 허용해 주세요');
        var reg = await navigator.serviceWorker.ready;
        var key = 'BNNYZN4jD2cTHWLjhw57Nmh8iAGHKauAQZ4R50wyXKclWCSHB28H9Oyx2wi3F9Pt4aX9f3I-p7iu2JS69ztMBRk', pad = '='.repeat((4 - key.length % 4) % 4), raw = atob((key + pad).replace(/-/g, '+').replace(/_/g, '/')), arr = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        var sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: arr });
        var j = sub.toJSON();
        if (Date.now() > (get('s') || {}).exp) await refresh();
        var r = await raw('POST', BASE + '/rest/v1/push_subs?on_conflict=endpoint', JSON.stringify({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 160) }), (get('s') || {}).access, 'resolution=merge-duplicates,return=minimal');
        if (r[0] >= 300) throw new Error('알림 등록 실패 (' + r[0] + ')');
        set('push', 1); reply(id, 200, '{"ok":true}');
      } catch (e) { reply(id, 0, JSON.stringify({ status: 0, message: String(e.message || e) }), true); }
    },
    pushTest: async function (id) {
      if (Date.now() > (get('s') || {}).exp) await refresh();
      var r = await raw('POST', BASE + '/functions/v1/push-tick', '{"test":true}', (get('s') || {}).access);
      reply(id, r[0], r[1]);
    },
    exit: function () { }
  };

  // 구글 로그인에서 돌아왔을 때
  var q = new URLSearchParams(location.search), code = q.get('code'), err = q.get('error_description');
  if (code || err) {
    history.replaceState(null, '', HERE);
    window.__loginDone = (async function () {
      if (err) return err;
      var v = get('verifier'); if (!v) return '로그인을 처음부터 다시 해 주세요';
      var r = await raw('POST', BASE + '/auth/v1/token?grant_type=pkce', JSON.stringify({ auth_code: code, code_verifier: v }));
      if (r[0] !== 200) return '로그인 실패 (' + r[0] + ')';
      keep(JSON.parse(r[1])); set('verifier', null); return null;
    })();
    window.addEventListener('load', function () { window.__loginDone.then(function (e) { window.onLogin && window.onLogin(e || null); }); });
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { });
})();

/* 아이폰에서 Safari 탭으로 열려 있으면 "홈 화면에 앱으로 추가" 안내 */
(function () {
  var ua = navigator.userAgent, isIOS = /iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!isIOS || standalone) return;
  try { if (sessionStorage.getItem('ms.a2hs')) return; } catch (e) { }
  var inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua);
  var msg = inApp
    ? '<b>Safari에서 열어 주세요</b><br>지금은 앱 안 브라우저라 홈 화면 앱이 안 만들어져요. 오른쪽 아래 <b>⋯</b> → <b>다른 브라우저로 열기</b>(Safari)를 눌러요.'
    : '<b>앱처럼 쓰려면</b><br>아래 <b>공유</b> ⬆️ → <b>홈 화면에 추가</b> → <b>웹 앱으로 열기</b>가 켜진 채로 <b>추가</b>. 그 뒤엔 홈 화면 아이콘으로 열어요.';
  function show() {
    var d = document.createElement('div');
    d.setAttribute('role', 'note');
    d.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:99999;background:#2a2a2d;color:#f4f1ea;border:1px solid #ffd650;border-radius:14px;padding:12px 40px 12px 14px;font:13.5px/1.5 -apple-system,"Apple SD Gothic Neo",sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)';
    d.innerHTML = msg + '<button aria-label="닫기" style="position:absolute;top:6px;right:6px;width:30px;height:30px;border:0;background:none;color:#a9a59c;font-size:18px">✕</button>';
    d.querySelector('button').onclick = function () { d.remove(); try { sessionStorage.setItem('ms.a2hs', '1'); } catch (e) { } };
    document.body.appendChild(d);
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
