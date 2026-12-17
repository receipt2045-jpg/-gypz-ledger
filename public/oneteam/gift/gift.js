/* 원팀 프로젝트 선물권 — 결제 링크는 여기 한 곳만 고친다 (2026-12-18)
   그로블 결제창을 만들면 주소를 아래에 넣는다. 결제 뒤 이동 페이지는
     강의반  → https://moabuli.com/oneteam/gift/thanks.html?plan=lecture
     피드백반 → https://moabuli.com/oneteam/gift/thanks.html?plan=feedback
   비어 있으면 버튼이 카카오톡 채널 문의로 간다. */
var GIFT_PAY = {
  lecture: '',
  feedback: ''
};
var GIFT_KAKAO = 'https://open.kakao.com/me/weddingreceipt';

(function () {
  var empty = false;
  var links = document.querySelectorAll('a[data-pay]');
  for (var i = 0; i < links.length; i++) {
    var a = links[i];
    var url = GIFT_PAY[a.getAttribute('data-pay')];
    if (url) {
      a.href = url;
    } else {
      empty = true;
      a.href = GIFT_KAKAO;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = '카카오톡으로 선물 문의하기';
    }
  }
  var note = document.querySelector('.pn');
  if (note && empty) note.hidden = false;
})();
