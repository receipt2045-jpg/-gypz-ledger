package moabuli.app;

import static org.junit.Assert.*;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.junit.Test;

public class PaymentTextTest {
    @Test
    public void 결제와_취소_알림만_보낸다() {
        assertTrue(PaymentText.isPayment("[신한카드(1945)승인] 장*빈\n- 승인금액: 9,000원(일시불)"));
        assertTrue(PaymentText.isPayment("[토스] 14,500원 출금 (배달의민족)"));
        assertTrue(PaymentText.isPayment("[일시불.취소(4879)]12/20 00:02\n5,960원"));
    }

    @Test
    public void 광고_인증번호_금액없는_글은_폰_밖으로_안_나간다() {
        assertFalse(PaymentText.isPayment("(광고) 결제하면 5,000원 캐시백"));
        assertFalse(PaymentText.isPayment("인증번호 123456 결제 9,000원"));
        assertFalse(PaymentText.isPayment("결제 비밀번호를 바꿨어요"));
        assertFalse(PaymentText.isPayment("친구가 10,000원을 보냈어요"));
        assertFalse(PaymentText.isPayment("[신한카드] 결제대금 1,200,000원 출금 완료"));
        assertTrue(PaymentText.isPayment("[삼성카드] 승인 12,000원 대왕마트 결제예정금액 345,000원"));
        assertFalse(PaymentText.isPayment(null));
    }

    @Test
    public void 펼친_글이_있으면_잘린_글_대신_쓴다() {
        assertEquals("신한카드\n승인 9,000원 다이소", PaymentText.join("신한카드", "승인 9,0…", "승인 9,000원 다이소"));
        assertEquals("승인 9,000원", PaymentText.join(null, "승인 9,000원", null));
        assertEquals("KB Pay 승인", PaymentText.join("KB Pay", "KB Pay 승인", null));
    }

    @Test
    public void 읽는_앱은_매니페스트_queries와_같고_문자_카톡은_없다() throws Exception {
        String manifest =
            new String(Files.readAllBytes(new File("src/main/AndroidManifest.xml").toPath()), StandardCharsets.UTF_8);
        for (String pkg : PaymentText.APPS.keySet())
            assertTrue(pkg, manifest.contains("<package android:name=\"" + pkg + "\" />"));
        assertEquals(PaymentText.APPS.size(), manifest.split("<package android:name=", -1).length - 1);
        for (String pkg : PaymentText.APPS.keySet()) {
            assertFalse(pkg.contains("messaging"));
            assertFalse(pkg.contains("kakao.talk"));
        }
    }
}
