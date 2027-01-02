/*
 * 앱이 아예 못 뜰 때 흰 화면 대신 안내 (2026-11-19 제보: "카톡으로 받은 링크를 누르면 흰 화면, 바깥 브라우저는 열려요").
 * 카톡 안 브라우저는 폰에 깔린 웹뷰를 쓰는데, 오래된 웹뷰면 앱 파일이 실행되지 못해 화면이 하얗게 남는다.
 * 그럴 땐 React가 뜨기 전이라 앱 안의 오류 안내(ErrorBoundary)도 못 쓴다 — 그래서 옛날 문법(ES5)으로 따로 둔다.
 * 오류 글을 화면에 보여 줘서 캡처로 원인을 알 수 있게 하고, 카톡이면 바깥 브라우저로 여는 버튼을 준다.
 */
(function () {
  // 카톡·인스타·네이버·라인·페북 앱 안 브라우저
  var IN_APP = /kakaotalk|instagram|naver|line\/|fban|fbav/i
  var errors = []
  window.addEventListener(
    'error',
    function (e) {
      var t = e && e.target
      if (t && t !== window && (t.src || t.href)) {
        errors.push('파일을 못 불러옴: ' + (t.src || t.href))
        if (/\/assets\//.test(t.src || t.href)) heal()
      }
      else errors.push((e.message || '오류') + (e.filename ? ' @' + e.filename.split('/').pop() + ':' + e.lineno : ''))
    },
    true
  )
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason
    errors.push('rejection: ' + ((r && r.message) || r))
  })

  // 새로 배포되는 1분 사이에 들어오면 아직 없는 앱 파일 대신 홈페이지 글(HTML)이 오고, 브라우저가 그걸 4시간 저장해
  // '다시 열기'로도 안 풀렸다 (2026-12-30). 저장된 걸 버리고 새로 받아서, 제대로 온 게 확인되면 저절로 다시 연다.
  var HEAL_KEY = 'moabuli.healed'
  var healing = false
  function assetUrls() {
    var out = []
    var els = document.querySelectorAll('script[src*="/assets/"],link[href*="/assets/"]')
    for (var i = 0; i < els.length; i++) {
      var u = els[i].src || els[i].href
      if (out.indexOf(u) < 0) out.push(u)
    }
    return out
  }
  function isPage(r) {
    return !r.ok || /text\/html/i.test(r.headers.get('content-type') || '')
  }
  // 받을 때까지 5초마다, 1분 남짓. 다 받으면 done(고친 게 있었는지)
  function refetch(urls, tries, fixed, done) {
    Promise.all(
      urls.map(function (u) {
        // 처음엔 저장된 것까지 보고 판단하고, 잘못된 것만 새로 받는다
        return fetch(u, { cache: fixed ? 'reload' : 'default' }).then(
          function (r) {
            return isPage(r) ? u : null
          },
          function () {
            return u
          }
        )
      })
    ).then(function (list) {
      var bad = list.filter(Boolean)
      if (!bad.length) return done(fixed)
      if (tries <= 0) return done(false)
      setTimeout(
        function () {
          refetch(bad, tries - 1, true, done)
        },
        fixed ? 5000 : 0
      )
    })
  }
  function heal() {
    if (healing || !window.fetch || !window.Promise) return
    try {
      // 고쳐서 다시 열었는데 1분 안에 또 막히면 멈춘다 — 끝없이 새로고침하지 않게
      if (Date.now() - Number(sessionStorage.getItem(HEAL_KEY) || 0) < 60000) return
    } catch (e) {
      return
    }
    healing = true
    refetch(assetUrls(), 14, false, function (fixed) {
      healing = false
      if (!fixed) return
      try {
        sessionStorage.setItem(HEAL_KEY, String(Date.now()))
      } catch (e) {
        return
      }
      location.reload()
    })
  }

  // 어디까지 왔는지 (2026-11-27 제보 캡처: 최신 폰인데 오류 없이 '시간 초과'만 — 원인을 화면에서 바로 알 수 있게)
  function secs(ms) {
    return (Math.round(ms / 100) / 10).toFixed(1) + '초'
  }
  function diag() {
    var now = window.performance && performance.now ? performance.now() : 0
    var got = {}
    try {
      var list = performance.getEntriesByType('resource')
      for (var i = 0; i < list.length; i++) {
        var n = list[i].name
        var key = /\/assets\/index-[^/]*\.js/.test(n)
          ? 'main'
          : /\/assets\/react-[^/]*\.js/.test(n)
            ? 'react'
            : /\/assets\/index-[^/]*\.css/.test(n)
              ? 'css'
              : /jsdelivr/.test(n)
                ? 'font'
                : /supabase\.co/.test(n)
                  ? 'server'
                  : null
        if (key && !got[key]) got[key] = list[i]
      }
    } catch (e) {
      /* 못 읽어도 나머지는 보여 준다 */
    }
    function line(label, key) {
      var e = got[key]
      return label + ' ' + (e ? '받음 ' + secs(e.responseEnd) : '아직')
    }
    return [
      '지난 시간 ' + secs(now),
      line('앱 파일', 'main') + ' · ' + line('기본', 'react'),
      line('모양', 'css') + ' · ' + line('글꼴', 'font'),
      '앱 시작 ' + (window.__mbStart ? '함' : '안 함') + ' · ' + line('서버', 'server'),
    ].join('<br>')
  }

  function rootEmpty() {
    var root = document.getElementById('root')
    return !root || root.children.length === 0
  }

  function show() {
    if (!rootEmpty() || document.getElementById('boot-fallback')) return
    var ua = navigator.userAgent || ''
    var kakao = /kakaotalk/i.test(ua)
    var inApp = IN_APP.test(ua)
    var ios = /iphone|ipad|ipod/i.test(ua)
    var url = location.href
    function title() {
      if (!errors.length && performance.now && performance.now() < 10000) return '화면을 불러오는 중이에요'
      return inApp ? '외부 브라우저로 열어 주세요' : '화면을 열지 못했어요'
    }
    var box = document.createElement('div')
    box.id = 'boot-fallback'
    box.setAttribute(
      'style',
      'position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999;background:#F2F4F6;display:flex;align-items:center;justify-content:center;padding:24px;font-family:-apple-system,system-ui,sans-serif'
    )
    var btn =
      'display:block;width:100%;height:48px;border:0;border-radius:12px;font-size:15px;font-weight:700;margin-top:8px'
    box.innerHTML =
      '<div style="max-width:340px;width:100%;background:#fff;border-radius:18px;padding:24px;text-align:center">' +
      '<p id="boot-title" style="margin:0;font-size:17px;font-weight:700;color:#191F28">' +
      title() +
      '</p>' +
      '<p style="margin:8px 0 16px;font-size:14px;line-height:1.6;color:#4E5968">' +
      (kakao
        ? '카카오톡 안에서는 화면이 안 열릴 때가 있어요.<br>아래 버튼을 누르면 ' + (ios ? '사파리로' : '크롬으로') + ' 바로 열려요.'
        : inApp
          ? '이 앱 안에서는 화면이 안 열릴 때가 있어요.<br>' + (ios ? '사파리로' : '크롬으로') + ' 열면 바로 보여요.'
          : '다시 열거나 다른 브라우저로 열어 보세요.') +
      '</p>' +
      (kakao
        ? '<button id="boot-ext" style="' + btn + ';background:#3182F6;color:#fff">외부 브라우저로 열기</button>'
        : '') +
      (inApp
        ? '<p style="margin:12px 0 4px;font-size:12.5px;line-height:1.6;color:#4E5968">' +
          (ios
            ? '안 되면 오른쪽 아래 <b>공유 버튼</b> → <b>Safari로 열기</b>'
            : '안 되면 오른쪽 위 <b>⋮</b> → <b>다른 브라우저로 열기</b>') +
          '</p>'
        : '') +
      '<button id="boot-reload" style="' + btn + ';background:#F2F4F6;color:#4E5968">다시 열기</button>' +
      '<p id="boot-diag" style="margin:16px 0 0;font-size:11px;line-height:1.5;color:#8B95A1;word-break:break-all"></p>' +
      '</div>'
    document.body.appendChild(box)
    var ext = document.getElementById('boot-ext')
    if (ext)
      ext.onclick = function () {
        location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url)
      }
    document.getElementById('boot-reload').onclick = function () {
      location.reload()
    }
    var diagEl = document.getElementById('boot-diag')
    var titleEl = document.getElementById('boot-title')
    function paint() {
      diagEl.innerHTML =
        (errors.length
          ? errors.slice(0, 3).join('<br>').replace(/</g, '&lt;').replace(/&lt;br>/g, '<br>')
          : '오류 없음') +
        '<br>' +
        diag() +
        '<br>' +
        ua.replace(/</g, '&lt;')
      titleEl.textContent = title()
    }
    paint()
    // 늦게라도 앱이 뜨면 안내를 걷는다 · 그동안 받은 파일·시간을 1초마다 새로 적는다
    var iv = setInterval(function () {
      if (!rootEmpty()) {
        clearInterval(iv)
        if (box.parentNode) box.parentNode.removeChild(box)
        return
      }
      paint()
    }, 1000)
  }

  // 카톡 같은 앱 안 브라우저는 3초(2026-11-19 요청), 그 밖은 오류가 나면 3초·아니면 12초 지나도 화면이 비어 있을 때만.
  // 느린 인터넷에서 앱이 3초 넘게 걸리면 안내가 잠깐 떴다가 앱이 뜨는 순간 걷힌다.
  setTimeout(function () {
    if (errors.length) show()
    // 안내가 준비되기 전에 난 오류는 위에서 못 듣는다 — 앱이 시작 안 했으면 파일을 한 번 살핀다
    // (본문을 미리 그려 둔 칼럼은 화면이 비어 있지 않아도 앱이 시작 안 했으면 살핀다, 2027-01-02)
    if (!window.__mbStart) heal()
  }, 3000)
  setTimeout(show, IN_APP.test(navigator.userAgent || '') ? 3000 : 12000)
})()
