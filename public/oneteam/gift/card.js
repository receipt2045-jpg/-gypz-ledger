/* 원팀 프로젝트 선물 카드 — 적은 이름·편지를 1080×1350 사진으로 그린다 (2026-12-18)
   서버에 아무것도 보내지 않는다. 그림은 이 브라우저 안에서만 만들어진다. */
(function () {
  var NAVY = '#1B2A4E', PINK = '#D6336C', MARK = '#FFD6E2', GRAY = '#6B7280', CREAM = '#F5F6FA';
  var FH = '"SCoreDream","SUIT Variable",sans-serif';
  var FB = '"SUIT Variable",SUIT,sans-serif';
  var PLAN = { lecture: '강의반', feedback: '피드백반' };

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var W = cv.width, H = cv.height;
  var elTo = document.getElementById('to');
  var elMsg = document.getElementById('msg');
  var elFrom = document.getElementById('from');
  var seg = document.getElementById('plan');
  var plan = /plan=feedback/.test(location.search) ? 'feedback' : 'lecture';

  var pig = new Image();
  pig.onload = draw;
  pig.src = 'img/hug.png';

  function until() {
    var d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일까지';
  }

  /* 띄어쓰기에서 먼저 끊고, 한 낱말이 너무 길 때만 글자에서 끊는다 */
  function wrap(text, maxW, maxLines) {
    var words = text.replace(/\s+/g, ' ').trim().split(' ');
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW) { cur = t; continue; }
      if (cur) { lines.push(cur); cur = ''; }
      while (ctx.measureText(w).width > maxW) {
        var n = w.length;
        while (n > 1 && ctx.measureText(w.slice(0, n)).width > maxW) n--;
        lines.push(w.slice(0, n));
        w = w.slice(n);
      }
      cur = w;
    }
    if (cur) lines.push(cur);
    return lines.slice(0, maxLines);
  }

  function center(text, y) { ctx.fillText(text, W / 2, y); }

  function draw() {
    var to = elTo.value.trim() || elTo.placeholder;
    var msg = elMsg.value.trim() || elMsg.placeholder;
    var from = elFrom.value.trim() || elFrom.placeholder;

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 5;
    ctx.strokeRect(44, 44, W - 88, H - 88);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    /* 이름표 */
    ctx.font = '800 30px ' + FB;
    var tag = '원팀 프로젝트 선물권';
    var tw = ctx.measureText(tag).width + 56;
    ctx.strokeStyle = PINK;
    ctx.lineWidth = 3;
    ctx.strokeRect((W - tw) / 2, 112, tw, 62);
    ctx.fillStyle = PINK;
    center(tag, 154);

    /* 받는 부부 */
    ctx.fillStyle = GRAY;
    ctx.font = '500 34px ' + FB;
    center('To.', 262);
    ctx.fillStyle = NAVY;
    ctx.font = '900 66px ' + FH;
    var name = to + ' 부부에게';
    while (ctx.measureText(name).width > W - 200) {
      ctx.font = '900 ' + (parseInt(ctx.font.match(/(\d+)px/)[1], 10) - 4) + 'px ' + FH;
    }
    var nw = ctx.measureText(name).width;
    ctx.fillStyle = MARK;
    ctx.fillRect((W - nw) / 2 - 10, 318, nw + 20, 34);
    ctx.fillStyle = NAVY;
    center(name, 342);

    /* 무엇을 */
    ctx.font = '700 38px ' + FB;
    ctx.fillStyle = NAVY;
    center('부부 돈관리 8주, ' + PLAN[plan] + '을 선물해요', 428);

    /* 그림 */
    if (pig.complete && pig.naturalWidth) {
      var ph = 330, pw = ph * pig.naturalWidth / pig.naturalHeight;
      ctx.drawImage(pig, (W - pw) / 2, 476, pw, ph);
    }

    /* 편지 */
    ctx.font = '500 40px ' + FB;
    ctx.fillStyle = NAVY;
    var lines = wrap(msg, W - 260, 3);
    /* 마지막 줄에 한두 낱말만 남지 않게, 줄 수가 그대로인 동안 폭을 줄여 길이를 맞춘다 */
    for (var mw = W - 300; mw > 360; mw -= 40) {
      var alt = wrap(msg, mw, 4);
      if (alt.length !== lines.length) break;
      lines = alt;
    }
    var y = 884 + (3 - lines.length) * 28;
    for (var i = 0; i < lines.length; i++) center(lines[i], y + i * 58);
    ctx.font = '800 36px ' + FB;
    ctx.fillStyle = PINK;
    center('From. ' + from, 1068);

    /* 쓰는 방법 */
    ctx.fillStyle = CREAM;
    ctx.fillRect(47, 1118, W - 94, H - 47 - 1118);
    ctx.fillStyle = NAVY;
    ctx.font = '800 30px ' + FB;
    center('카카오톡 채널 「결영이네」에 이 카드를 보내주세요', 1178);
    ctx.fillStyle = GRAY;
    ctx.font = '500 27px ' + FB;
    center('듣고 싶은 기수를 골라 ' + until() + ' 쓸 수 있어요', 1226);
    center('moabuli.com/oneteam', 1270);
  }

  function blob(cb) { cv.toBlob(cb, 'image/png'); }

  for (var i = 0; i < seg.children.length; i++) {
    (function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-plan') === plan));
      b.addEventListener('click', function () {
        plan = b.getAttribute('data-plan');
        for (var j = 0; j < seg.children.length; j++) {
          seg.children[j].setAttribute('aria-pressed', String(seg.children[j] === b));
        }
        draw();
      });
    })(seg.children[i]);
  }
  [elTo, elMsg, elFrom].forEach(function (el) { el.addEventListener('input', draw); });

  document.getElementById('save').addEventListener('click', function () {
    blob(function (b) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = '원팀_선물카드.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  });

  /* 폰에서는 공유 창으로 카톡에 바로 */
  var share = document.getElementById('share');
  if (navigator.canShare && window.File) {
    try {
      var probe = new File([''], 'a.png', { type: 'image/png' });
      if (navigator.canShare({ files: [probe] })) share.hidden = false;
    } catch (e) { /* 공유를 못 쓰는 브라우저는 저장 버튼만 */ }
  }
  share.addEventListener('click', function () {
    blob(function (b) {
      var f = new File([b], '원팀_선물카드.png', { type: 'image/png' });
      navigator.share({ files: [f] }).catch(function () {});
    });
  });

  /* 글꼴이 늦게 오면 다시 그린다 */
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('900 66px "SCoreDream"'),
      document.fonts.load('500 40px "SUIT Variable"'),
      document.fonts.load('800 30px "SUIT Variable"')
    ]).then(draw, draw);
  }
  draw();
})();
