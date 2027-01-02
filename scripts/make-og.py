"""
링크 미리보기 그림 (카톡·문자에 링크를 붙이면 뜨는 카드) — 2026-10-06.

예전 og-image.png는 파란 배경에 옛 돼지 아이콘이었다. 새 아이콘(부부 동전 코)으로 바꾸고,
오늘의 경제 링크(moabuli.com/news)는 전용 카드를 따로 쓴다.

실행:  py scripts/make-og.py
결과:  public/og-image.png  — 앱 첫 화면 링크
       public/og-news.png   — moabuli.com/news 링크
       public/og-gold.png   — moabuli.com/gold 링크 (2026-10-24)
       public/og-recipes.png — moabuli.com/recipes 링크 (2026-11-01)
"""
import importlib.util
import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
W, H = 1200, 630
WHITE = (255, 255, 255)
INK = (25, 31, 40)  # #191F28
BRAND = (49, 130, 246)  # #3182F6
CAP = (139, 149, 161)  # #8B95A1

# 아이콘 모양은 make-icons.py 하나에서만 정한다
_spec = importlib.util.spec_from_file_location("make_icons", ROOT / "scripts" / "make-icons.py")
icons = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(icons)

FONT_DIRS = [
    Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "Windows" / "Fonts",
    Path("C:/Windows/Fonts"),
    Path.home() / "Library" / "Fonts",  # 맥
]


def font(weight: str, size: int) -> ImageFont.FreeTypeFont:
    """Pretendard(앱 글꼴)가 있으면 그걸, 없으면 맑은 고딕"""
    names = [f"Pretendard-{weight}.otf", "malgunbd.ttf" if weight == "Bold" else "malgun.ttf"]
    for d in FONT_DIRS:
        for n in names:
            if (d / n).exists():
                return ImageFont.truetype(str(d / n), size)
    raise SystemExit("글꼴을 못 찾았어요 (Pretendard 또는 맑은 고딕)")


def coins(size: int) -> Image.Image:
    return icons.draw(size).convert("RGB")


def app_card() -> Image.Image:
    img = Image.new("RGB", (W, H), WHITE)
    d = ImageDraw.Draw(img)
    c = coins(300)
    img.paste(c, ((W - 300) // 2, 95))
    f = font("Bold", 64)
    text = "모아불리 가계부"
    tw = d.textlength(text, font=f)
    d.text(((W - tw) / 2, 410), text, font=f, fill=INK)
    return img


def news_card() -> Image.Image:
    return titled_card("오늘의 경제", "매일 아침 · 날짜별로 모아 보기")


def gold_card() -> Image.Image:
    return titled_card("금테크 정리", "수수료 적게 금 사는 법")


def coupang_card() -> Image.Image:
    return titled_card("쿠팡 꿀팁", "쓴 돈 돌려받는 3가지")


def cofix_card() -> Image.Image:
    return titled_card("이자 계산표", "코픽스 오르면 얼마 더?")


def survey_card() -> Image.Image:
    return titled_card("커피값 앱테크", "AI 비서가 설문 대신 응모")


def auto_card() -> Image.Image:
    return titled_card("콘텐츠 자동화 구조", "애 보면서 · 자는 동안 초안")


def values_card() -> Image.Image:
    return titled_card("가치관 체크리스트", "부부가 각자 1~5점, 50가지")


def toothpaste_card() -> Image.Image:
    return titled_card("아기치약 10종 비교", "무불소 · 어린이집 양치 파우치")


def recipes_card() -> Image.Image:
    return titled_card("일주일 10만원 집밥", "3살 아기 집 식단 · 3일 장보기")


def happy_house_card() -> Image.Image:
    return titled_card("행복주택 계산기", "우리 집 소득으로 될까?")


def japan_bag_card() -> Image.Image:
    return titled_card("일본 쇼핑 계산기", "세금 내면 진짜 얼마 쌀까?")


def gift_guide_card() -> Image.Image:
    return titled_card("아이 통장 증여", "신고 기준 · 증여계약서 양식")


def child_benefit_card() -> Image.Image:
    return titled_card("부모급여 계산기", "앞으로 몇 달 더 받을까?")


def leave_card() -> Image.Image:
    return titled_card("육아휴직 계산기", "휴직하면 매달 얼마 남을까?")


def home_loan_card() -> Image.Image:
    return titled_card("내집마련 대출", "우리 조건에 맞는 대출 찾기")


def home_cost_card() -> Image.Image:
    return titled_card("집 살 때 드는 돈", "집값 말고 잔금날 더 드는 돈")


def titled_card(title: str, sub: str) -> Image.Image:
    """동전 아이콘 왼쪽 + 결영이네 / 큰 제목 / 회색 한 줄"""
    img = Image.new("RGB", (W, H), WHITE)
    d = ImageDraw.Draw(img)
    size = 300
    f_small, f_big, f_sub = font("Bold", 44), font("Bold", 104), font("Medium", 40)
    lines = [("모아불리", f_small, BRAND), (title, f_big, INK), (sub, f_sub, CAP)]
    text_w = max(d.textlength(t, font=f) for t, f, _ in lines)
    gap = 40
    x0 = (W - (size + gap + text_w)) / 2
    img.paste(coins(size), (int(x0), (H - size) // 2))
    tx = x0 + size + gap
    y = 168
    for (t, f, col), dy in zip(lines, (66, 140, 0)):
        d.text((tx, y), t, font=f, fill=col)
        y += dy
    return img


def main():
    app_card().save(PUBLIC / "og-image.png", optimize=True)
    news_card().save(PUBLIC / "og-news.png", optimize=True)
    gold_card().save(PUBLIC / "og-gold.png", optimize=True)
    coupang_card().save(PUBLIC / "og-coupang.png", optimize=True)
    cofix_card().save(PUBLIC / "og-cofix.png", optimize=True)
    survey_card().save(PUBLIC / "og-survey.png", optimize=True)
    values_card().save(PUBLIC / "og-values.png", optimize=True)
    auto_card().save(PUBLIC / "og-auto.png", optimize=True)
    toothpaste_card().save(PUBLIC / "og-toothpaste.png", optimize=True)
    recipes_card().save(PUBLIC / "og-recipes.png", optimize=True)
    happy_house_card().save(PUBLIC / "og-happy-house.png", optimize=True)
    japan_bag_card().save(PUBLIC / "og-japan-bag.png", optimize=True)
    gift_guide_card().save(PUBLIC / "og-gift-guide.png", optimize=True)
    child_benefit_card().save(PUBLIC / "og-child-benefit.png", optimize=True)
    leave_card().save(PUBLIC / "og-leave.png", optimize=True)
    home_loan_card().save(PUBLIC / "og-home-loan.png", optimize=True)
    home_cost_card().save(PUBLIC / "og-home-cost.png", optimize=True)
    print("og images written")


if __name__ == "__main__":
    main()
