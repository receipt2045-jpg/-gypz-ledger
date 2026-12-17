/* 원팀 프로젝트 선물권 — 결제 링크는 여기 한 곳만 고친다 (2026-12-18)
   그로블 결제창(12-18 판매 시작)
     강의반  v9zYHN 49만 → https://www.groble.im/payment/v9zYHN  (결제 뒤 /oneteam/gift/thanks?plan=lecture)
     피드백반 RtxdzG 99만 → https://www.groble.im/payment/RtxdzG  (결제 뒤 /oneteam/gift/thanks?plan=feedback)
   비어 있으면 버튼이 카카오톡 채널 문의로 간다. */
var GIFT_PAY = {
  lecture: 'https://www.groble.im/payment/v9zYHN',
  feedback: 'https://www.groble.im/payment/RtxdzG'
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
