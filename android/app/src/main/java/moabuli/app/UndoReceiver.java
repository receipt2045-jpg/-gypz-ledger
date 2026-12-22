package moabuli.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** '적었어요' 알림의 [되돌리기] (2026-12-23) */
public class UndoReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String id = intent.getStringExtra("id");
        if (id == null) return;
        PendingResult result = goAsync();
        PaymentAlerts.undo(context, id, result::finish);
    }
}
