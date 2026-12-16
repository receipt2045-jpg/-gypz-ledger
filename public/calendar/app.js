// 2027 달력 펀딩: data.json 숫자를 화면에 채운다. 숫자를 바꿀 땐 data.json만 고치면 된다.
// (CSP가 인라인 스크립트를 막아서 파일로 둔다)
// 후원금: 스마트스토어엔 금액 입력이 없어서 추가상품 「자립 응원 1만원」을 N개 담는 방식. 여기선 N만 고르게 돕는다.
(function () {
  var $ = function (s) { return document.querySelectorAll(s) }
  var put = function (f, v) { $('[data-f="' + f + '"]').forEach(function (el) { el.textContent = v }) }
  var won = function (n) { return Number(n).toLocaleString('ko-KR') }
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML }
  // 100만원, 250만원처럼 짧게
  var manwon = function (n) { return n >= 10000 && n % 10000 === 0 ? won(n / 10000) + '만원' : won(n) + '원' }

  var state = { price: 12900, ship: 0, unit: 10000, max: 100, n: 1 }

  function kst(date) {
    var k = new Date(date.getTime() + 9 * 3600e3)
    return { m: k.getUTCMonth() + 1, d: k.getUTCDate(), h: k.getUTCHours(), mi: k.getUTCMinutes() }
  }

  // 후원금 고르기
  function setPick(n) {
    state.n = Math.max(1, Math.min(state.max, n))
    var fundWon = state.n * state.unit
    put('pick-man', won(fundWon / 10000))
    put('pick-won', won(fundWon))
    put('pick-total', won(state.price + state.ship + fundWon))
    $('.chip').forEach(function (c) { c.classList.toggle('on', +c.getAttribute('data-n') === state.n) })
    // 금액 따라 돼지 표정이 바뀐다: 하트 → 반짝 → 만세 → 돈다발
    var pig = document.querySelector('[data-f="pick-pig"]')
    if (pig) {
      var face = state.n >= 10 ? 'rich' : state.n >= 5 ? 'hooray' : state.n >= 3 ? 'book' : 'heart'
      if (pig.getAttribute('data-face') !== face) {
        pig.setAttribute('data-face', face); pig.src = 'img/pig/' + face + '.png'
        pig.classList.remove('pop'); void pig.offsetWidth; pig.classList.add('pop')
      }
    }
  }

  // 칩은 data.json으로 다시 그리니까 부모에 한 번만 건다
  function bindPicker() {
    var chips = document.querySelector('[data-f="chips"]')
    if (chips) chips.addEventListener('click', function (ev) {
      var c = ev.target.closest('.chip'); if (c) setPick(+c.getAttribute('data-n'))
    })
    $('.pm').forEach(function (b) {
      b.addEventListener('click', function () { setPick(state.n + +b.getAttribute('data-d')) })
    })
  }

  function render(data) {
    var cal = +data.count.calendar || 0, sup = +data.count.support || 0, fund = +data.count.fund || 0
    var ltdSold = +data.count.limited || 0
    var total = cal + sup + ltdSold, goal = +data.goal || 1
    var pct = Math.floor((total / goal) * 100)
    put('pct', pct); put('goal', won(goal)); put('total', won(total)); put('gift', won(sup + ltdSold))
    put('support', won(sup)); put('fund', won(fund))
    $('[data-f="bar"]').forEach(function (el) { el.style.width = Math.min(pct, 100) + '%' })

    // 오픈 이벤트(배송비만): 공개 페이지는 12,900원 + 이벤트 안내.
    // 톡방 링크 ?e=<talk.code> 는 선착순 남은 동안 배송비만 화면, 인스타 당첨자 링크 ?e=<insta.code> 는 늘 배송비만 화면.
    // count.talk / count.insta = 이벤트로 나간 부수(calendar/support 숫자에도 같이 들어감)
    var regular = +data.price.calendar || state.price
    var ev = data.event || {}, talk = ev.talk || {}, insta = ev.insta || {}
    var code = new URLSearchParams(location.search).get('e')
    var mode = code && code === talk.code ? 'talk' : code && code === insta.code ? 'win' : ''
    var talkLeft = Math.max((+talk.limit || 0) - (+data.count.talk || 0), 0)
    var evOn = (mode === 'talk' && talkLeft > 0) || mode === 'win'
    put('ev-ship', won(+ev.ship || 0))
    put('talk-limit', won(+talk.limit || 0)); put('insta-limit', won(+insta.limit || 0))
    put('ev-total', won((+talk.limit || 0) + (+insta.limit || 0)))

    var duo = document.querySelector('[data-f="duo-ev"]')
    if (mode === 'talk') {
      put('ev-tag', '톡방 선착순')
      put('ev-msg', talkLeft > 0 ? '배송비만 내고 받기' : '선착순이 다 찼어요')
      put('ev-sub', talkLeft > 0 ? won(talk.limit) + '부 중 ' + won(talkLeft) + '부 남았어요' : won(regular) + '원으로 받을 수 있어요')
      put('ev-go', talkLeft > 0 ? '지금 받기 →' : '달력 받기 →')
    } else if (mode === 'win') {
      put('ev-tag', '인스타 당첨')
      put('ev-msg', '당첨 축하해요!')
      put('ev-sub', '배송비만 내고 받아요. 이 링크는 당첨된 분만 써주세요')
      put('ev-go', '지금 받기 →')
    }
    if (duo && mode) duo.setAttribute('href', '#choose')
    document.body.classList.toggle('ev', evOn)
    document.body.classList.toggle('evmsg', !!mode && !evOn)

    // 공개 페이지 이벤트 칸
    var talkState = document.querySelector('[data-f="talk-state"]')
    if (talkState) talkState.innerHTML = talkLeft > 0 ? '<b>' + won(talkLeft) + '</b>자리 남았어요' : '<b>다 찼어요</b>'
    var instaState = document.querySelector('[data-f="insta-state"]'), instaBtn = document.querySelector('[data-f="insta-btn"]')
    if (insta.applyEnd && instaState) {
      var ae = kst(new Date(insta.applyEnd)), an = (insta.announce || '').split('-')
      var applying = new Date(insta.applyEnd) > new Date()
      instaState.innerHTML = applying
        ? '응모는 <b>' + ae.m + '월 ' + ae.d + '일</b>까지' + (an.length === 3 ? ', 발표는 <b>' + +an[1] + '월 ' + +an[2] + '일</b>' : '')
        : '<b>응모가 끝났어요.</b> 당첨되신 분은 DM을 확인해주세요'
      if (instaBtn) { if (insta.post) instaBtn.href = insta.post; instaBtn.style.display = applying ? '' : 'none' }
    }
    put('price-regular', won(regular))
    state.price = evOn ? (+ev.price || 0) : regular
    state.ship = evOn ? (+ev.ship || 0) : 0
    if (data.fund) {
      state.unit = +data.fund.unit || state.unit
      state.max = +data.fund.max || state.max
      var chips = document.querySelector('[data-f="chips"]')
      if (chips && data.fund.presets) {
        chips.innerHTML = data.fund.presets.map(function (p) {
          return '<button type="button" class="chip" data-n="' + p + '">' + manwon(p * state.unit) + '</button>'
        }).join('')
      }
    }
    put('price-calendar', won(state.price))
    setPick(state.n)

    // 마감
    var end = new Date(data.deadline), now = new Date()
    var ended = end - now <= 0
    var dayNo = function (t) { return Math.floor((t.getTime() + 9 * 3600e3) / 864e5) } // 한국 날짜 번호
    var left = Math.max(dayNo(end) - dayNo(now), 0)
    put('left', ended ? 0 : left)
    put('dday', ended ? '마감' : left === 0 ? 'D-DAY' : 'D-' + left)
    var e = kst(end)
    put('until', e.m + '월 ' + e.d + '일 ' + (e.h === 23 && e.mi === 59 ? '밤 12시' : e.h + '시'))
    if (data.updated) { var u = data.updated.split('-'); put('updated', +u[1] + '월 ' + +u[2] + '일') }

    // 버튼: 상품 하나에 옵션 두 개라 링크는 하나. 이벤트 중엔 이벤트 상품으로.
    var store = data.store || {}
    var url = (evOn ? store.event : store.main) || ''
    // 친필 한정판: 따로 있는 상품, 이벤트와 상관없이 같은 값. ?e=<limited.code> 링크로 온 사람에게만 보임
    var ltdCode = (data.limited || {}).code
    document.body.classList.toggle('ltd', !!ltdCode && new URLSearchParams(location.search).getAll('e').concat(new URLSearchParams(location.search).getAll('l')).indexOf(ltdCode) >= 0)
    var ltdLimit = +(data.limited || {}).limit || 0, ltdLeft = Math.max(ltdLimit - ltdSold, 0)
    put('price-limited', won(+data.price.limited || 0)); put('ltd-limit', won(ltdLimit))
    var ltdEl = document.querySelector('[data-f="ltd-left"]')
    if (ltdEl) ltdEl.innerHTML = ltdLeft > 0 ? '<b>' + won(ltdLeft) + '</b>부 남았어요' : '다 나갔어요'
    $('[data-buy], [data-go]').forEach(function (a) {
      if (ended) { a.classList.add('off'); a.textContent = '펀딩이 끝났어요'; a.removeAttribute('href'); return }
      var kind = a.getAttribute('data-buy')
      if (!kind) return
      if (kind === 'limited') {
        if (!ltdLeft) { a.classList.add('off'); a.textContent = '한정판이 다 나갔어요'; a.removeAttribute('href') }
        else if (store.limited) { a.href = store.limited; a.rel = 'noopener' }
        return
      }
      if (kind === 'calendar') a.textContent = evOn ? (a.classList.contains('wide') ? '배송비만 내고 받기' : '무료로 받기') : '달력 받기'
      if (url) { a.href = url; a.rel = 'noopener' }
    })

    // 단계 목표 (후원금 기준)
    var list = document.querySelector('[data-f="steps"]')
    if (list && data.steps) {
      list.innerHTML = data.steps.map(function (s) {
        var done = fund >= s.at
        return '<li class="step' + (done ? ' done' : '') + '"><span class="at">후원금 ' + manwon(s.at) + '</span>' +
          '<h3>' + esc(s.title) + '</h3><p>' + esc(s.desc) + '</p>' +
          '<span class="left">' + (done ? '달성했어요' : manwon(s.at - fund) + ' 남았어요') + '</span></li>'
      }).join('')
    }

    // 감사 명단
    var names = document.querySelector('[data-f="names"]')
    if (names && data.names && data.names.length) {
      names.innerHTML = data.names.map(function (n) { return '<li>' + esc(n) + '</li>' }).join('')
    }
  }

  function dock() {
    var bar = document.querySelector('.dock'), cta = document.querySelector('.hero .cta')
    if (!bar || !cta) return
    // 첫 화면 버튼이 위로 지나가면 아래 고정 버튼을 띄운다
    var check = function () { bar.classList.toggle('show', cta.getBoundingClientRect().bottom < 0) }
    window.addEventListener('scroll', check, { passive: true })
    check()
  }

  document.addEventListener('DOMContentLoaded', function () {
    dock()
    bindPicker()
    setPick(1)
    fetch('data.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json() })
      .then(render)
      .catch(function () { /* 숫자를 못 불러오면 HTML에 적힌 값 그대로 */ })
  })
})()
