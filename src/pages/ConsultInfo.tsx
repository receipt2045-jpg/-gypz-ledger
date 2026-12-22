import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SiteFooter from "../components/SiteFooter";
import { GROBLE_PAY, payHidden } from "../lib/groble";

/**
 * 1:1 상담 상세페이지 (2026-12-15).
 * 결영: "상세페이지는 모아불리에, 결제만 그로블에서 링크 받아와".
 * 원고는 볼트 07_수익화/그로블_상세페이지/1대1상담/index.html (상담_진행.md·원팀 후기에서 옮긴 실제 말).
 * 결제 버튼 → 그로블 결제창 → 결제 끝나면 그로블이 /consult/apply?plan=… 신청서로 보낸다.
 * 색은 신청서와 같은 남색·아이보리 + 핑크 포인트, 남색 바탕 상자는 쓰지 않는다.
 */
const CSS = `
.ci { --navy:#1C2A47; --ivory:#F3EEE6; --gold:#8A6A3D; --pink:#F26B8A; --pinkbg:#FDE8EE; --line:#E4DED3; --sub:#5B6478;
  max-width:460px; margin:0 auto; background:#fff; color:var(--navy); word-break:keep-all; line-height:1.6; }
.ci * { box-sizing:border-box; }
.ci section { padding:52px 28px; }
.ci .ivory { background:var(--ivory); }
.ci .label { display:inline-block; font-size:13px; font-weight:800; color:var(--gold); letter-spacing:.02em; }
.ci h1 { font-size:32px; line-height:1.32; font-weight:900; margin-top:14px; letter-spacing:-.02em; }
.ci h2 { font-size:25px; line-height:1.38; font-weight:900; letter-spacing:-.02em; }
.ci .pk { color:var(--pink); }
.ci .hl { background:linear-gradient(transparent 58%, var(--pinkbg) 58%); }
.ci p.lead { font-size:16px; color:var(--sub); margin-top:16px; }
.ci .hero { padding-top:28px; padding-bottom:44px; }
.ci .route { margin-top:28px; border-top:2px solid var(--navy); border-bottom:2px solid var(--navy); }
.ci .route div { display:flex; justify-content:space-between; align-items:baseline; gap:12px; padding:14px 2px; border-bottom:1px solid var(--line); }
.ci .route div:last-child { border-bottom:0; }
.ci .route span { font-size:14px; color:var(--sub); }
.ci .route b { font-size:18px; font-weight:800; text-align:right; }
.ci .worry { margin-top:24px; }
.ci .worry div { background:#fff; border-left:4px solid var(--pink); padding:15px 18px; margin-bottom:10px; font-size:16.5px; font-weight:700; }
.ci .after { margin-top:22px; font-size:16px; }
.ci .step { display:flex; gap:16px; padding:18px 0; border-bottom:1px solid var(--line); }
.ci .step:last-child { border-bottom:0; }
.ci .num { flex:0 0 34px; height:34px; border:2px solid var(--navy); font-weight:900; font-size:15px; display:flex; align-items:center; justify-content:center; }
.ci .step b { font-size:16.5px; display:block; }
.ci .step span { font-size:14.5px; color:var(--sub); display:block; margin-top:3px; }
.ci .quote { margin-top:28px; padding:22px; background:var(--ivory); font-size:16px; font-weight:700; line-height:1.7; }
.ci .quote small { display:block; margin-top:10px; font-size:13px; color:var(--gold); font-weight:700; }
.ci .plan { background:#fff; border:2px solid var(--navy); padding:24px 22px; margin-top:20px; }
.ci .plan .tag { font-size:13px; font-weight:800; color:var(--gold); }
.ci .plan h3 { font-size:22px; font-weight:900; margin-top:4px; }
.ci .plan .price { font-size:29px; font-weight:900; margin-top:8px; }
.ci .plan .price small { font-size:15px; font-weight:700; color:var(--sub); margin-left:6px; }
.ci .plan ul { list-style:none; margin:14px 0 0; border-top:1px solid var(--line); padding:12px 0 0; }
.ci .plan li { font-size:15px; padding:5px 0 5px 18px; position:relative; }
.ci .plan li::before { content:''; position:absolute; left:2px; top:14px; width:7px; height:7px; background:var(--pink); }
.ci .plan .fit { margin-top:14px; font-size:14.5px; color:var(--sub); background:var(--ivory); padding:12px 14px; }
.ci .plan.best { border-color:var(--pink); }
.ci .pay { display:block; margin-top:16px; text-align:center; font-weight:900; font-size:17px; padding:15px 0; border:2px solid var(--navy); color:var(--navy); background:#fff; }
.ci .plan.best .pay, .ci .pay.main { background:var(--pink); border-color:var(--pink); color:#fff; }
.ci .review { margin-top:24px; border-top:2px solid var(--navy); padding-top:22px; font-size:16.5px; line-height:1.75; }
.ci .review small { display:block; margin-top:12px; font-size:13px; color:var(--sub); }
.ci .flow { margin-top:24px; }
.ci .flow div { position:relative; padding:0 0 22px 46px; font-size:16px; }
.ci .flow div i { position:absolute; left:0; top:0; width:30px; height:30px; border-radius:50%; background:var(--pink); color:#fff; font-style:normal; font-weight:900; font-size:14px; display:flex; align-items:center; justify-content:center; }
.ci .flow div::after { content:''; position:absolute; left:14px; top:32px; bottom:4px; width:2px; background:var(--line); }
.ci .flow div:last-child::after { display:none; }
.ci .flow b { display:block; font-size:16.5px; }
.ci .flow span { font-size:14.5px; color:var(--sub); }
.ci .note { margin-top:26px; font-size:14px; color:var(--sub); }
.ci .note p { padding:7px 0; border-bottom:1px solid var(--line); }
.ci .people { display:flex; gap:12px; margin-top:24px; }
.ci .people div { flex:1; border:2px solid var(--navy); padding:18px 14px; }
.ci .people .who { font-size:13px; color:var(--gold); font-weight:800; }
.ci .people b { font-size:18px; display:block; margin-top:2px; }
.ci .people span { font-size:14px; color:var(--sub); display:block; margin-top:6px; line-height:1.55; }
.ci .story { margin-top:22px; font-size:16px; }
.ci .cta { text-align:center; padding:52px 28px 40px; }
.ci .top { display:flex; justify-content:space-between; align-items:center; padding:16px 28px 0; font-size:14px; font-weight:700; color:var(--sub); }
/* PC(900px 이상)는 따로 배치 — 결영: "모든 화면 PC랑 모바일 버전 따로" (12-15). 폰 화면은 위 그대로 */
@media (min-width:900px) {
  .ci { max-width:none; }
  .ci section, .ci .top { padding-left:max(56px, calc((100% - 1080px) / 2)); padding-right:max(56px, calc((100% - 1080px) / 2)); }
  .ci section { padding-top:96px; padding-bottom:96px; }
  .ci .top { padding-top:24px; font-size:15px; }
  .ci .label { font-size:14.5px; }
  .ci h1 { font-size:54px; line-height:1.25; }
  .ci h2 { font-size:38px; line-height:1.3; }
  .ci p.lead { font-size:18.5px; }
  .ci .hero { display:grid; grid-template-columns:1.1fr 1fr; column-gap:72px; align-items:end; padding-top:72px; padding-bottom:104px; }
  .ci .hero .label, .ci .hero h1, .ci .hero .l1 { grid-column:1; }
  .ci .hero .route { grid-column:2; grid-row:1 / span 3; align-self:end; margin-top:0; }
  .ci .hero .l2 { grid-column:2; margin-top:14px; }
  .ci .route div { padding:22px 4px; }
  .ci .route span { font-size:16px; }
  .ci .route b { font-size:24px; }
  .ci .worry { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-top:36px; }
  .ci .worry div { margin:0; padding:26px 28px; font-size:20px; }
  .ci .after { font-size:19px; margin-top:32px; }
  .ci section:has(.steps) { display:grid; grid-template-columns:380px 1fr; column-gap:80px; grid-template-rows:auto auto 1fr; }
  .ci section:has(.steps) > .label, .ci .h2s, .ci section:has(.steps) > .quote { grid-column:1; }
  .ci .steps { grid-column:2; grid-row:1 / span 3; margin-top:0 !important; }
  .ci section:has(.steps) > .quote { align-self:start; margin-top:32px; font-size:17px; }
  .ci .step { padding:24px 0; gap:22px; }
  .ci .num { flex-basis:42px; height:42px; font-size:17px; }
  .ci .step b { font-size:19.5px; }
  .ci .step span { font-size:16px; }
  .ci .plans { display:grid; grid-template-columns:1fr 1fr; gap:24px; margin-top:12px; }
  .ci .plan { display:flex; flex-direction:column; padding:34px 32px; }
  .ci .plan .pay { margin-top:auto; }
  .ci .plan .fit { margin-bottom:22px; font-size:15.5px; }
  .ci .plan h3 { font-size:26px; }
  .ci .plan .price { font-size:36px; }
  .ci .plan li { font-size:16.5px; }
  .ci .note { font-size:15px; }
  .ci section:has(.people) { display:grid; grid-template-columns:1fr 1fr; column-gap:64px; }
  .ci section:has(.people) > .label, .ci .review { grid-column:1 / span 2; }
  .ci .review { font-size:21px; line-height:1.7; padding-top:30px; }
  .ci .h2p { grid-column:1; margin-top:72px !important; }
  .ci .people { grid-column:1; }
  .ci .people b { font-size:21px; }
  .ci .people span { font-size:15.5px; }
  .ci .story { grid-column:2; grid-row:3 / span 2; align-self:end; font-size:18px; margin:0; }
  .ci .flow { display:grid; grid-template-columns:repeat(4, 1fr); gap:28px; margin-top:40px; }
  .ci .flow div { padding:52px 0 0; font-size:16px; }
  .ci .flow div i { width:38px; height:38px; font-size:16px; }
  .ci .flow div::after { left:48px; right:-20px; top:18px; bottom:auto; width:auto; height:2px; }
  .ci .flow b { font-size:19px; margin-bottom:6px; }
  .ci .flow span { font-size:15.5px; }
  .ci section:has(.flow) .note { display:grid; grid-template-columns:1fr 1fr; column-gap:40px; margin-top:44px; }
  .ci .cta { padding-top:110px; padding-bottom:80px; }
  .ci .cta h2 { font-size:42px; }
  .ci .btns { display:flex; gap:16px; justify-content:center; margin-top:30px; }
  .ci .btns .pay { flex:0 0 300px; margin-top:0 !important; }
  .ci .applied { margin-top:22px; font-size:15px; }
  .ci > div:last-child { max-width:1080px; margin:0 auto; }
}
.ci .applied { display:block; margin-top:12px; font-size:13.5px; color:var(--sub); text-decoration:underline; text-underline-offset:3px; }
`;

export default function ConsultInfo() {
  // 신청서의 "상담 안내"에서 오면(?to=plans) 상담 고르는 곳으로 내려 준다
  const [params] = useSearchParams();
  // 아이폰 앱에선 결제 버튼을 빼고 안내만 보여 준다 (심사 3.1)
  const noPay = payHidden();
  const toPlans = params.get("to") === "plans";
  useEffect(() => {
    if (toPlans) document.getElementById("plans")?.scrollIntoView();
  }, [toPlans]);

  useEffect(() => {
    const prev = document.title;
    document.title = "결영이네 내집마련 1:1 상담 | 모아불리";
    return () => {
      document.title = prev;
    };
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <style>{CSS}</style>
      <div className="ci">
        <div className="top">
          <Link to="/">모아불리</Link>
          {/* href="#plans"는 화면 주소(#/…)를 바꿔 홈으로 튕겼다 — 눌러서 아래로 내려가게만 한다 (2026-12-18) */}
          <a
            href="#/consult"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            상담 고르기
          </a>
        </div>

        <section className="hero">
          <span className="label">결영이네 내집마련 1:1 상담</span>
          <h1>
            우리 예산으로
            <br />
            어디를 사야 할지
            <br />
            <span className="pk">숫자로</span> 같이 봐요
          </h1>
          <p className="lead l1">
            대출은 얼마까지, 지금 살지 더 모을지,
            <br />
            봐둔 단지가 괜찮은지.
            <br />두 분 숫자를 놓고 한 시간 동안 같이 정해요.
          </p>
          <div className="route">
            <div>
              <span>5년 전</span>
              <b>빚 3천만 원, 천안 구축</b>
            </div>
            <div>
              <span>지금</span>
              <b>서울 신축</b>
            </div>
            <div>
              <span>그사이</span>
              <b>부동산 사고팔기 10번</b>
            </div>
          </div>
          <p className="lead l2" style={{ fontSize: 14.5 }}>
            부모님 도움 없이, 청약 당첨 없이 저희 부부가 지나온 길이에요.
          </p>
        </section>

        <section className="ivory">
          <h2>
            이런 고민이면
            <br />
            상담이 맞아요
          </h2>
          <div className="worry">
            <div>
              은행이 해준다는 한도를
              <br />다 받아도 되는 건지
            </div>
            <div>
              재계약하고 2년 더 모을지
              <br />
              지금 사는 게 맞는지
            </div>
            <div>
              찍어둔 단지가 있는데
              <br />이 가격이 맞는 건지
            </div>
            <div>
              첫 집은 어디서 시작해서
              <br />
              나중에 어디로 갈아탈지
            </div>
          </div>
          <p className="after">
            유튜브로 공부할수록 더 헷갈리는 이유가 있어요.
            <br />다 맞는 말인데 <b className="hl">우리집 숫자</b>가 빠져
            있거든요.
          </p>
        </section>

        <section>
          <span className="label">상담 60분</span>
          <h2 className="h2s" style={{ marginTop: 8 }}>
            한 시간은
            <br />
            이렇게 흘러가요
          </h2>
          <div className="steps" style={{ marginTop: 20 }}>
            {STEPS.map(([t, d], i) => (
              <div className="step" key={t}>
                <div className="num">{i + 1}</div>
                <div>
                  <b>{t}</b>
                  <span>{d}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="quote">
            "1년에 7, 8천을 모을 수 있으면
            <br />
            집 사는 거 보류하라고 말할 수도 있어요.
            <br />
            근데 5, 6천이면 그 돈이 지금 굉장히 애매해요."
            <small>실제 상담에서 한 말이에요</small>
          </div>
        </section>

        <section className="ivory" id="plans">
          <h2>
            상담은
            <br />두 가지예요
          </h2>
          <div className="plans">
            <div className="plan">
              <span className="tag">한 번에 방향 잡기</span>
              <h3>기본 상담</h3>
              <div className="price">
                30만 원<small>1시간 온라인</small>
              </div>
              <ul>
                <li>상담 전 신청서로 우리집 숫자 받기</li>
                <li>화면 공유로 60분 같이 보기</li>
                <li>대안 단지 1, 2, 3순위</li>
                <li>다음 할 일 순서 정리</li>
              </ul>
              <div className="fit">
                이런 집에 맞아요
                <br />
                <b style={{ color: "var(--navy)" }}>
                  대출, 청약, 매매 중 뭘 먼저 할지 순서부터 잡고 싶은 집
                </b>
              </div>
              {!noPay && (
                <a className="pay" href={GROBLE_PAY.consultBasic}>
                  기본 상담 결제하기
                </a>
              )}
            </div>
            <div className="plan best">
              <span className="tag" style={{ color: "var(--pink)" }}>
                계약까지 같이 준비
              </span>
              <h3>프리미엄 상담</h3>
              <div className="price">
                100만 원<small>최대 3개월</small>
              </div>
              <ul>
                <li>기본 상담 60분 전부</li>
                <li>최대 3개월, 그 전에 계약하면 계약한 날까지</li>
                <li>자금 계획부터 같이</li>
                <li>임장 다녀온 단지 같이 보기</li>
                <li>계약 전 마지막 점검</li>
              </ul>
              <div className="fit">
                이런 집에 맞아요
                <br />
                <b style={{ color: "var(--navy)" }}>
                  몇 달 안에 집을 사려고, 자금 계획부터 계약 전 점검까지 같이
                  보고 싶은 집
                </b>
              </div>
              {!noPay && (
                <a className="pay" href={GROBLE_PAY.consultPremium}>
                  프리미엄 상담 결제하기
                </a>
              )}
            </div>
          </div>
          <p className="note">부부 두 분이 같이 들어오셔도 금액은 같아요.</p>
        </section>

        <section>
          <span className="label">원팀 프로젝트에서 상담 받은 부부</span>
          <div className="review">
            "강의들도 좋았지만 내집마련 1대1 상담이 크게 도움이 된 것 같아요!!
            사실 좀 많이 꼬여있어서 막막했는데 여러 조언을 해주시면서{" "}
            <b className="hl">풀 수 있는 방법이 있다는게</b> 막힌 곳을 뻥
            뚫어주는 상담이였어요"
            <small>원팀 프로젝트 수강 후기 그대로 옮겼어요</small>
          </div>
          <h2 className="h2p" style={{ marginTop: 52 }}>
            상담하는
            <br />
            저희 부부
          </h2>
          <div className="people">
            <div>
              <span className="who">남편</span>
              <b>머니그랩</b>
              <span>
                부동산 8년 차
                <br />
                주식 15년 차
                <br />
                원팀 내집마련 강의
              </span>
            </div>
            <div>
              <span className="who">아내</span>
              <b>결영쓰</b>
              <span>
                모아불리 가계부 만든 사람
                <br />
                인스타 9.7만
                <br />
                원팀 프로젝트 운영
              </span>
            </div>
          </div>
          <p className="story">
            저희도 처음엔 순서를 몰랐어요.
            <br />
            통장부터 합쳤다가 집 살 때 자금 소명 안내문을 받았는데요. 서류만
            100장, 세무 상담비로 70만 원을 쓰고 나서야 겨우 끝났어요.
            <br />
            <br />
            그때 배운 순서를 두 분 숫자에 맞춰 같이 짚어드릴게요.
          </p>
        </section>

        <section className="ivory">
          <h2>
            신청은
            <br />
            이렇게 해요
          </h2>
          <div className="flow">
            {(noPay ? FLOW_APP : FLOW).map(([t, d], i) => (
              <div key={t}>
                <i>{i + 1}</i>
                <b>{t}</b>
                <span>{d}</span>
              </div>
            ))}
          </div>
          <div className="note">
            <p>
              주로 보는 지역은 서울, 경기, 인천, 천안, 청주, 대전, 세종이에요.
              그 밖의 지역은 신청서에 적어주시면 먼저 말씀드릴게요.
            </p>
            <p>
              상담 내용은 판단을 돕는 참고 자료예요. 사고파는 결정과 결과의
              책임은 두 분께 있어요.
            </p>
            <p>주식이나 종목 상담은 하지 않아요.</p>
            <p>
              상담 날짜 전에 취소하시면 전액 돌려드려요. 상담을 시작한 뒤에는
              환불이 어려워요.
            </p>
          </div>
        </section>

        <section className="cta">
          <h2>
            공부는 할 만큼 하셨으면
            <br />
            이제 <span className="pk">우리집 숫자</span>로
            <br />
            정할 차례예요
          </h2>
          {!noPay && (
            <div className="btns">
              <a
                className="pay main"
                href={GROBLE_PAY.consultBasic}
                style={{ marginTop: 22 }}
              >
                기본 상담 결제하기
              </a>
              <a className="pay" href={GROBLE_PAY.consultPremium}>
                프리미엄 상담 결제하기
              </a>
            </div>
          )}
          {!noPay && (
            <Link className="applied" to="/consult/apply">
              이미 결제하셨으면 신청서 쓰러 가기
            </Link>
          )}
          <p style={{ marginTop: 14, fontSize: 13.5, color: "var(--sub)" }}>
            결영이네, 문의는 카카오톡 채널로 주세요
          </p>
        </section>
        <div style={{ padding: "0 20px" }}>
          <SiteFooter />
        </div>
      </div>
    </div>
  );
}

const STEPS: [string, string][] = [
  [
    "신청서 숫자부터 되짚어요",
    "현금, 월 실수령액, 한 달에 낼 수 있는 이자. 이 숫자를 왜 이렇게 적으셨는지부터 여쭤봐요.",
  ],
  [
    "빠진 네 가지를 채워요",
    "청약 현황, 지금 집 만기, 혼인신고 시점, 집 가져본 적 있는지. 이걸 모르면 예산 계산이 통째로 틀어져요.",
  ],
  [
    "1년에 얼마 모을 수 있는지 물어요",
    "이 답이 마지막에 '지금 살까, 모을까'를 가르는 기준이 돼요.",
  ],
  [
    "봐두신 단지부터 지도로 열어요",
    "찍어두신 곳부터 같이 봐요. 그다음 예산 안에서 대안 단지를 1, 2, 3순위로 보여드려요.",
  ],
  ["지금 살지, 모을지 정해요", "단지를 눈으로 본 다음에 판단해야 와닿거든요."],
  [
    "다음에 할 일을 적고 끝내요",
    "대출 한도 조회, 임장 갈 곳, 잔금 시기까지 순서대로요.",
  ],
];

const FLOW: [string, string][] = [
  ["여기서 결제", "기본 상담, 프리미엄 상담 중 골라서 결제해 주세요"],
  [
    "상담 신청서 작성",
    "결제가 끝나면 바로 신청서 화면으로 넘어가요. 현금, 월급, 관심 지역, 봐둔 단지를 적어주세요",
  ],
  ["일정 연락", "신청서를 보고 적어주신 연락처로 날짜를 맞춰요"],
  ["온라인 상담", "화면 공유로 지도를 같이 보면서 진행해요"],
];

/** 아이폰 앱에선 결제 단계와 결제 이야기를 뺀 순서 (2026-12-21 결영 "상담 결제 안내 글 아이폰에서 숨겨줘", 심사 3.1) */
const FLOW_APP: [string, string][] = [
  ["상담 신청서 작성", "현금, 월급, 관심 지역, 봐둔 단지를 적어주세요"],
  ...FLOW.slice(2),
];
