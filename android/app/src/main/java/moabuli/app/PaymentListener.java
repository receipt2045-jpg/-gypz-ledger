package moabuli.app;

import android.app.Notification;
import android.content.ComponentName;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * 카드·페이 앱의 결제 알림을 읽는다 (2026-12-23 결영: MacroDroid 없이).
 * 폰 설정에서 '알림 읽기'를 허용하고, 모아불리에서 동의하고 켠 동안에만 읽는다.
 */
public class PaymentListener extends NotificationListenerService {
    private ConnectivityManager.NetworkCallback net;

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || !PaymentText.APPS.containsKey(sbn.getPackageName())) return;
        if (!PaymentAlerts.isOn(this)) return;
        Notification n = sbn.getNotification();
        if (n == null || n.extras == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle x = n.extras;
        String text = PaymentText.join(
            x.getCharSequence(Notification.EXTRA_TITLE),
            x.getCharSequence(Notification.EXTRA_TEXT),
            x.getCharSequence(Notification.EXTRA_BIG_TEXT));
        if (PaymentText.isPayment(text)) PaymentAlerts.add(this, text, sbn.getPostTime());
    }

    @Override
    public void onListenerConnected() {
        PaymentAlerts.flush(this);
        if (net != null) return;
        // 인터넷이 다시 되면 모아 둔 걸 보낸다
        net = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                PaymentAlerts.flush(PaymentListener.this);
            }
        };
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(net);
    }

    @Override
    public void onListenerDisconnected() {
        stopNet();
        if (PaymentAlerts.isOn(this)) requestRebind(new ComponentName(this, PaymentListener.class));
    }

    @Override
    public void onDestroy() {
        stopNet();
        super.onDestroy();
    }

    private void stopNet() {
        if (net == null) return;
        getSystemService(ConnectivityManager.class).unregisterNetworkCallback(net);
        net = null;
    }
}
