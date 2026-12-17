package com.pereiralabs.pixmonitor;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

public class PixNotificationListener extends NotificationListenerService {

    private String lastFingerprint = "";
    private long lastEventTime = 0L;

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (PixParser.resolveOrigin(pkg) == null) return;

        Notification notif = sbn.getNotification();
        if (notif == null || notif.extras == null) return;

        Bundle extras = notif.extras;
        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (textCs == null || textCs.length() == 0) {
            textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        }

        String title = titleCs != null ? titleCs.toString() : "";
        String body = textCs != null ? textCs.toString() : "";

        PixParser.ParsedPix parsed = PixParser.parseIncomingPix(pkg, title, body);
        if (parsed == null) return;

        // Deduplicação simples (evita enviar 2x a mesma notificação em < 10s)
        String fingerprint = parsed.origem + "|" + parsed.valor + "|" + body;
        long now = System.currentTimeMillis();
        if (fingerprint.equals(lastFingerprint) && (now - lastEventTime) < 10_000L) {
            return;
        }
        lastFingerprint = fingerprint;
        lastEventTime = now;

        SupabaseClient.sendPixNotification(
                getApplicationContext(),
                parsed.origem,
                title,
                body,
                parsed.valor,
                parsed.pagador,
                null
        );
    }
}
