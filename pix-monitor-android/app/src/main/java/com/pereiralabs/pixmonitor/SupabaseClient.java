package com.pereiralabs.pixmonitor;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class SupabaseClient {

    public static final String SUPABASE_URL = "https://ssmuooziktbhndhqstnl.supabase.co";
    public static final String SUPABASE_KEY = "sb_publishable_2piRGU4-f_xZj8_dq05Taw_wqBI3y1p";
    public static final String DEFAULT_EMPRESA_ID = "emp-mx0tejej-ix70";

    private static final String PREFS = "pereiralabs_pix_monitor_prefs";
    private static final String KEY_EMPRESA_ID = "empresa_id";
    private static final String KEY_LOGS = "event_logs";

    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    public interface Callback {
        void onComplete(boolean ok, String summary);
    }

    public static String getEmpresaId(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String val = sp.getString(KEY_EMPRESA_ID, DEFAULT_EMPRESA_ID);
        return (val == null || val.trim().isEmpty()) ? DEFAULT_EMPRESA_ID : val.trim();
    }

    public static void setEmpresaId(Context ctx, String empresaId) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        sp.edit().putString(KEY_EMPRESA_ID, empresaId.trim()).apply();
    }

    public static String getLogs(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return sp.getString(KEY_LOGS, "Aguardando notificações do PagBank / Ton...\n");
    }

    public static synchronized void appendLog(Context ctx, String line) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String time = new SimpleDateFormat("dd/MM HH:mm:ss", Locale.getDefault()).format(new Date());
        String current = sp.getString(KEY_LOGS, "");
        String next = "[" + time + "] " + line + "\n" + current;
        String[] lines = next.split("\n");
        StringBuilder sb = new StringBuilder();
        int max = Math.min(lines.length, 25);
        for (int i = 0; i < max; i++) {
            sb.append(lines[i]).append("\n");
        }
        sp.edit().putString(KEY_LOGS, sb.toString()).apply();
    }

    public static void sendPixNotification(
            Context ctx,
            String origem,
            String titulo,
            String mensagem,
            double valor,
            String pagador,
            Callback cb
    ) {
        final String empresaId = getEmpresaId(ctx);
        EXECUTOR.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(SUPABASE_URL + "/rest/v1/rpc/processar_notificacao_pix");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(10000);
                conn.setDoOutput(true);
                conn.setRequestProperty("apikey", SUPABASE_KEY);
                conn.setRequestProperty("Authorization", "Bearer " + SUPABASE_KEY);
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

                JSONObject payload = new JSONObject();
                payload.put("p_empresa_id", empresaId);
                payload.put("p_origem", origem);
                payload.put("p_titulo", titulo != null ? titulo : "");
                payload.put("p_mensagem", mensagem != null ? mensagem : "");
                payload.put("p_valor", valor);
                if (pagador != null && !pagador.isEmpty()) {
                    payload.put("p_pagador", pagador);
                } else {
                    payload.put("p_pagador", JSONObject.NULL);
                }

                byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }

                int code = conn.getResponseCode();
                InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
                StringBuilder resp = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String l;
                        while ((l = br.readLine()) != null) resp.append(l);
                    }
                }

                if (code >= 200 && code < 300) {
                    String msg = String.format(Locale.ROOT, "OK R$ %.2f (%s) -> %s", valor, origem, resp.toString());
                    appendLog(ctx, msg);
                    if (cb != null) cb.onComplete(true, msg);
                } else {
                    String err = "HTTP " + code + ": " + resp.toString();
                    appendLog(ctx, "ERRO " + err);
                    if (cb != null) cb.onComplete(false, err);
                }
            } catch (Exception e) {
                String err = "Falha rede: " + e.getMessage();
                appendLog(ctx, err);
                if (cb != null) cb.onComplete(false, err);
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }
}
