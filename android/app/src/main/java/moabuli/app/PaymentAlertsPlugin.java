package moabuli.app;

import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Map;

/** 설정 화면(src/lib/paymentAlerts.ts)이 부르는 창구 (2026-12-23) */
@CapacitorPlugin(name = "PaymentAlerts")
public class PaymentAlertsPlugin extends Plugin {

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        PaymentAlerts.opened(getContext(), intent);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSArray apps = new JSArray();
        for (Map.Entry<String, String> a : PaymentText.APPS.entrySet())
            if (installed(a.getKey())) apps.put(a.getValue());
        JSObject r = new JSObject();
        r.put("allowed", NotificationManagerCompat.getEnabledListenerPackages(getContext())
            .contains(getContext().getPackageName()));
        r.put("on", PaymentAlerts.isOn(getContext()));
        r.put("apps", apps);
        call.resolve(r);
    }

    @PluginMethod
    public void turnOn(PluginCall call) {
        String key = call.getString("key", "");
        if (!key.matches("moa_[0-9a-f]{48}")) {
            call.reject("bad key");
            return;
        }
        PaymentAlerts.turnOn(getContext(), key);
        call.resolve();
    }

    @PluginMethod
    public void turnOff(PluginCall call) {
        PaymentAlerts.turnOff(getContext());
        call.resolve();
    }

    /** 폰 설정의 '알림 읽기 허용' 화면 */
    @PluginMethod
    public void openSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Intent one = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                    new ComponentName(getContext(), PaymentListener.class).flattenToString());
            if (start(one)) {
                call.resolve();
                return;
            }
        }
        if (start(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))) call.resolve();
        else call.reject("no settings");
    }

    private boolean start(Intent i) {
        try {
            getActivity().startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean installed(String pkg) {
        try {
            getContext().getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
