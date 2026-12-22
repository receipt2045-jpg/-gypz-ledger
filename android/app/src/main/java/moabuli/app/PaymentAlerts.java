package moabuli.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * 결제 알림을 서버(auto-log)로 보내고, 적힌 뒤 '다이소 9,000원 적었어요 [수정] [되돌리기]'를 띄운다 (2026-12-23).
 * 인터넷이 없으면 폰에 잠깐 모아 뒀다가 다시 보내고, 보낸 글은 바로 지운다. 하루가 지난 글도 지운다.
 * 알림 글과 키는 로그에 남기지 않는다.
 */
final class PaymentAlerts {
    private PaymentAlerts() {}

    private static final String TAG = "PaymentAlerts";
    /** 키는 이 주소로만 간다 — 화면(JS)이 주소를 바꿀 수 없게 여기 고정한다 */
    private static final String URL_AUTO_LOG = "https://moabuli.com/api/auto-log";
    private static final String CHANNEL = "auto_log";
    private static final String TAG_NOTICE = "auto_log";
    private static final String NID = "auto_log_nid";
    private static final int QUEUE_MAX = 50;
    private static final long KEEP_MS = 23L * 60 * 60 * 1000;
    /** 같은 글이 이 안에 또 올라오면(알림이 갱신된 것) 다시 보내지 않는다 (서버 auto-log의 DUP_MS와 같게) */
    private static final long SAME_MS = 3L * 60 * 1000;

    /** 모아 둔 글을 만지는 일은 모두 여기서 차례대로 한다 */
    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("payment_alerts", Context.MODE_PRIVATE);
    }

    static boolean isOn(Context c) {
        return !prefs(c).getString("key", "").isEmpty();
    }

    static void turnOn(Context c, String key) {
        prefs(c).edit().clear().putString("key", key).commit();
    }

    /** 끄면 키와 모아 둔 글을 모두 지운다 */
    static void turnOff(Context c) {
        prefs(c).edit().clear().commit();
    }

    static void add(Context context, String text, long at) {
        Context c = context.getApplicationContext();
        WORK.execute(() -> {
            if (!isOn(c)) return;
            SharedPreferences p = prefs(c);
            int hash = text.hashCode();
            if (p.getInt("lastHash", 0) == hash && at - p.getLong("lastAt", 0) < SAME_MS) return;
            try {
                JSONArray q = new JSONArray(p.getString("queue", "[]"));
                while (q.length() >= QUEUE_MAX) q.remove(0);
                q.put(new JSONObject().put("text", text).put("at", at));
                p.edit().putString("queue", q.toString()).putInt("lastHash", hash).putLong("lastAt", at).commit();
            } catch (JSONException e) {
                p.edit().remove("queue").commit();
            }
            sendAll(c);
        });
    }

    static void flush(Context context) {
        Context c = context.getApplicationContext();
        WORK.execute(() -> sendAll(c));
    }

    private static void sendAll(Context c) {
        SharedPreferences p = prefs(c);
        while (isOn(c)) {
            JSONArray q;
            JSONObject first;
            try {
                q = new JSONArray(p.getString("queue", "[]"));
                if (q.length() == 0) return;
                first = q.getJSONObject(0);
            } catch (JSONException e) {
                p.edit().remove("queue").commit();
                return;
            }
            String key = p.getString("key", "");
            long at = first.optLong("at");
            Reply r = null;
            if (System.currentTimeMillis() - at < KEEP_MS) {
                try {
                    r = post(key, new JSONObject()
                        .put("raw_text", first.optString("text"))
                        .put("source", "android_app")
                        .put("received_at", iso(at)));
                } catch (JSONException e) {
                    r = null;
                }
                // 인터넷이 없거나 서버가 잠깐 안 되면 그대로 두고 나중에 다시
                if (r == null || r.status >= 500) return;
                if (r.status == 401) {
                    // 다른 폰·단축어에서 새 주소를 만들어 이 키가 끝났다. 그 사이 새 키로 바뀌었으면 그대로 둔다
                    if (key.equals(p.getString("key", ""))) turnOff(c);
                    return;
                }
            }
            // 보내는 동안 껐다 켰으면(키가 바뀜) 모아 둔 글은 이미 비었다
            if (!key.equals(p.getString("key", ""))) return;
            q.remove(0);
            p.edit().putString("queue", q.toString()).commit();
            if (r != null && r.body != null) showLogged(c, r.body);
        }
    }

    /** 서버가 notice를 줬을 때만 띄운다 — 설정에서 껐거나 겹친 결제면 안 온다 */
    private static void showLogged(Context c, JSONObject body) {
        JSONObject n = body.optJSONObject("notice");
        String id = body.optString("id");
        if (n == null || id.isEmpty()) return;
        int nid = id.hashCode();
        Intent undo = new Intent(c, UndoReceiver.class).putExtra("id", id);
        PendingIntent undoTap = PendingIntent.getBroadcast(
            c, nid, undo, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        notify(c, nid, base(c, n.optString("title"), n.optString("body"))
            .setContentIntent(open(c, nid, nid, "/?auto=" + id))
            .addAction(0, "수정", open(c, nid, nid + 1, "/?auto=" + id + "&edit=1"))
            .addAction(0, "되돌리기", undoTap)
            .build());
    }

    /** 되돌리기 버튼. 앱을 열지 않고 지우고, 결과를 같은 자리에 보여 준다 */
    static void undo(Context context, String id, Runnable done) {
        Context c = context.getApplicationContext();
        WORK.execute(() -> {
            try {
                Reply r = post(prefs(c).getString("key", ""), new JSONObject().put("action", "undo").put("id", id));
                boolean ok = r != null && r.status == 200;
                NotificationCompat.Builder b = ok
                    ? base(c, "되돌렸어요", "가계부에서 지웠어요").setTimeoutAfter(5000)
                    : base(c, "되돌리지 못했어요", "누르면 앱에서 지울 수 있어요");
                notify(c, id.hashCode(),
                    b.setSilent(true).setContentIntent(open(c, id.hashCode(), id.hashCode(), ok ? "/" : "/?auto=" + id)).build());
            } catch (JSONException e) {
                Log.w(TAG, "undo");
            } finally {
                done.run();
            }
        });
    }

    private static NotificationCompat.Builder base(Context c, String title, String body) {
        return new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_moabuli)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            // 잠금화면에서 내용을 가리도록 해 둔 폰이면 금액을 가린다
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPriority(NotificationCompat.PRIORITY_HIGH);
    }

    /**
     * 앱의 그 화면을 연다. 푸시 알림을 눌렀을 때와 같은 모양으로 넘겨서
     * PushNotifications 플러그인 → pushNative.ts의 openFromNotification이 그대로 받게 한다.
     */
    private static PendingIntent open(Context c, int nid, int code, String path) {
        Intent i = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("google.message_id", "auto-log-" + code)
            .putExtra("path", path)
            .putExtra(NID, nid);
        return PendingIntent.getActivity(
            c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void notify(Context c, int id, Notification n) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch =
                new NotificationChannel(CHANNEL, "결제 자동 기록", NotificationManager.IMPORTANCE_HIGH);
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        NotificationManagerCompat.from(c).notify(TAG_NOTICE, id, n);
    }

    /** [수정] 버튼은 눌러도 알림이 저절로 안 사라진다 — 앱이 열리면 그 알림을 치운다 */
    static void opened(Context c, Intent i) {
        if (i != null && i.hasExtra(NID))
            NotificationManagerCompat.from(c).cancel(TAG_NOTICE, i.getIntExtra(NID, 0));
    }

    private static final class Reply {
        int status;
        JSONObject body;
    }

    /** 연결이 안 되면 null */
    private static Reply post(String key, JSONObject json) {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(URL_AUTO_LOG).openConnection();
            h.setRequestMethod("POST");
            h.setConnectTimeout(10_000);
            h.setReadTimeout(15_000);
            // 키를 든 채로 다른 주소로 넘어가지 않게
            h.setInstanceFollowRedirects(false);
            h.setDoOutput(true);
            h.setRequestProperty("Authorization", "Bearer " + key);
            h.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = h.getOutputStream()) {
                o.write(json.toString().getBytes(StandardCharsets.UTF_8));
            }
            Reply r = new Reply();
            r.status = h.getResponseCode();
            try (InputStream in = r.status < 400 ? h.getInputStream() : h.getErrorStream()) {
                if (in != null) {
                    ByteArrayOutputStream buf = new ByteArrayOutputStream();
                    byte[] b = new byte[4096];
                    for (int n = in.read(b); n > 0 && buf.size() < 65_536; n = in.read(b)) buf.write(b, 0, n);
                    r.body = new JSONObject(buf.toString("UTF-8"));
                }
            } catch (JSONException e) {
                r.body = null;
            }
            return r;
        } catch (Exception e) {
            Log.w(TAG, "post " + e.getClass().getSimpleName());
            return null;
        } finally {
            if (h != null) h.disconnect();
        }
    }

    private static String iso(long at) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(at));
    }
}
