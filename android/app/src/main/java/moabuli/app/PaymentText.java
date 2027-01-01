package moabuli.app;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 어떤 알림을 읽을지 정하는 규칙 (2026-12-23, 안드로이드 결제 알림 직접 읽기).
 * 안드로이드 기능을 쓰지 않는다 — 폰 없이 JUnit으로 검사한다(PaymentTextTest).
 * 금액·가게를 뽑는 건 서버(supabase/functions/_shared/autoLogParse.ts)가 한다.
 * 여기서는 결제로 보이지 않는 알림이 폰 밖으로 나가지 않게만 거른다.
 */
final class PaymentText {
    private PaymentText() {}

    /**
     * 읽는 앱. 이 목록에 없는 앱의 알림은 내용을 보지 않는다. AndroidManifest의 queries와 같아야 한다.
     * 문자 앱은 넣지 않는다 — 구글 플레이가 문자 내용을 다른 방법으로 얻는 것을 막는다.
     */
    static final Map<String, String> APPS;

    static {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("com.shcard.smartpay", "신한 SOL페이");
        m.put("com.kbcard.cxh.appcard", "KB Pay");
        m.put("com.hyundaicard.appcard", "현대카드");
        m.put("net.ib.android.smcard", "모니모(삼성카드)");
        m.put("com.lcacApp", "디지로카(롯데카드)");
        m.put("com.wooricard.smartapp", "우리WON카드");
        m.put("com.hanaskcard.paycla", "하나Pay");
        m.put("nh.smart.nhallonepay", "NH pay");
        m.put("kvp.jjy.MispAndroid320", "페이북(BC카드)");
        m.put("viva.republica.toss", "토스");
        m.put("com.kakaopay.app", "카카오페이");
        m.put("com.naverfin.payapp", "네이버페이");
        m.put("com.nhnent.payapp", "페이코");
        m.put("com.samsung.android.spay", "삼성 월렛");
        m.put("com.kakaobank.channel", "카카오뱅크");
        m.put("com.kbankwith.smartbank", "케이뱅크");
        APPS = Collections.unmodifiableMap(m);
    }

    private static final Pattern AMOUNT = Pattern.compile("\\d[\\d,]*\\s*원");
    private static final Pattern PAID = Pattern.compile("승인|결제|취소|출금|사용");
    private static final Pattern NEVER =
        Pattern.compile("\\(광고\\)|인증\\s*번호|인증\\s*코드|OTP|비밀번호|환불");
    /** 카드값 청구·출금 — 서버의 BILL과 같게. '승인'이 있으면 결제 알림이다 (2027-01-02) */
    private static final Pattern BILL =
        Pattern.compile("(결제|카드|이용)\\s*대금|(결제|출금|납부)\\s*예정|결제\\s*하실|청구\\s*(금액|서|되|됩|예정)");
    private static final Pattern APPROVED = Pattern.compile("승인(?!\\s*내역)");

    static boolean isPayment(String text) {
        return text != null
            && AMOUNT.matcher(text).find()
            && PAID.matcher(text).find()
            && !NEVER.matcher(text).find()
            && !(BILL.matcher(text).find() && !APPROVED.matcher(text).find());
    }

    /** 제목과 본문을 한 글로. 펼친 글이 있으면 그걸 쓴다(짧은 글은 '…'로 잘려 있다) */
    static String join(CharSequence title, CharSequence text, CharSequence bigText) {
        String t = title == null ? "" : title.toString().trim();
        String big = bigText == null ? "" : bigText.toString().trim();
        String small = text == null ? "" : text.toString().trim();
        String body = big.length() >= small.length() ? big : small;
        String all = t.isEmpty() || body.startsWith(t) ? body : t + "\n" + body;
        return all.length() > 1000 ? all.substring(0, 1000) : all;
    }
}
