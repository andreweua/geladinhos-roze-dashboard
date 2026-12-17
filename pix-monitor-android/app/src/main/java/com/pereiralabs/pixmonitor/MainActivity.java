package com.pereiralabs.pixmonitor;

import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {

    private TextView statusView;
    private EditText empresaInput;
    private TextView logsView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#FDF8F9"));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(42, 56, 42, 48);
        scroll.addView(root);

        // Cabeçalho
        TextView title = new TextView(this);
        title.setText("PereiraLabs Pix Monitor");
        title.setTextSize(22);
        title.setTypeface(null, Typeface.BOLD);
        title.setTextColor(Color.parseColor("#6B122B"));
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Automação PagBank & Ton → PDV Online (Taxa R$ 0,00)");
        sub.setTextSize(13);
        sub.setTextColor(Color.parseColor("#6B5B61"));
        sub.setPadding(0, 6, 0, 28);
        root.addView(sub);

        // Status da Permissão
        statusView = new TextView(this);
        statusView.setTextSize(14);
        statusView.setTypeface(null, Typeface.BOLD);
        statusView.setPadding(28, 22, 28, 22);
        root.addView(statusView);

        // Botão Permissão
        Button btnPerm = new Button(this);
        btnPerm.setText("1. Ativar Acesso às Notificações (PagBank / Ton)");
        btnPerm.setBackgroundColor(Color.parseColor("#7C1D38"));
        btnPerm.setTextColor(Color.WHITE);
        btnPerm.setAllCaps(false);
        LinearLayout.LayoutParams lpBtn = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lpBtn.setMargins(0, 20, 0, 28);
        btnPerm.setLayoutParams(lpBtn);
        btnPerm.setOnClickListener(v -> {
            startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
        });
        root.addView(btnPerm);

        // ID da Empresa
        TextView lblEmp = new TextView(this);
        lblEmp.setText("2. ID da Unidade / Empresa no Supabase:");
        lblEmp.setTextSize(13);
        lblEmp.setTypeface(null, Typeface.BOLD);
        lblEmp.setTextColor(Color.parseColor("#1F171A"));
        root.addView(lblEmp);

        empresaInput = new EditText(this);
        empresaInput.setText(SupabaseClient.getEmpresaId(this));
        empresaInput.setSingleLine(true);
        empresaInput.setTextSize(14);
        root.addView(empresaInput);

        Button btnSaveEmp = new Button(this);
        btnSaveEmp.setText("Salvar ID da Unidade");
        btnSaveEmp.setBackgroundColor(Color.parseColor("#0F766E"));
        btnSaveEmp.setTextColor(Color.WHITE);
        btnSaveEmp.setAllCaps(false);
        LinearLayout.LayoutParams lpSave = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lpSave.setMargins(0, 10, 0, 24);
        btnSaveEmp.setLayoutParams(lpSave);
        btnSaveEmp.setOnClickListener(v -> {
            String id = empresaInput.getText().toString().trim();
            if (id.isEmpty()) {
                Toast.makeText(this, "Informe o ID da empresa!", Toast.LENGTH_SHORT).show();
                return;
            }
            SupabaseClient.setEmpresaId(this, id);
            SupabaseClient.appendLog(this, "Unidade salva: " + id);
            refreshUi();
            Toast.makeText(this, "Unidade salva: " + id, Toast.LENGTH_SHORT).show();
        });
        root.addView(btnSaveEmp);

        // Botão Teste
        Button btnTest = new Button(this);
        btnTest.setText("🧪 Testar Envio (Pix Simulado R$ 8,00)");
        btnTest.setBackgroundColor(Color.parseColor("#D97706"));
        btnTest.setTextColor(Color.WHITE);
        btnTest.setAllCaps(false);
        LinearLayout.LayoutParams lpTest = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lpTest.setMargins(0, 0, 0, 28);
        btnTest.setLayoutParams(lpTest);
        btnTest.setOnClickListener(v -> {
            Toast.makeText(this, "Enviando teste ao Supabase...", Toast.LENGTH_SHORT).show();
            SupabaseClient.sendPixNotification(
                    this,
                    "pagbank_notif",
                    "Pix recebido (Teste)",
                    "Você recebeu um Pix de R$ 8,00 de Cliente Teste",
                    8.00,
                    "Cliente Teste",
                    (ok, summary) -> runOnUiThread(() -> {
                        refreshUi();
                        Toast.makeText(this, ok ? "✅ Teste enviado!" : "❌ " + summary, Toast.LENGTH_LONG).show();
                    })
            );
        });
        root.addView(btnTest);

        // Log ao vivo
        TextView lblLogs = new TextView(this);
        lblLogs.setText("Últimas Notificações Capturadas:");
        lblLogs.setTextSize(13);
        lblLogs.setTypeface(null, Typeface.BOLD);
        lblLogs.setTextColor(Color.parseColor("#1F171A"));
        lblLogs.setPadding(0, 0, 0, 10);
        root.addView(lblLogs);

        logsView = new TextView(this);
        logsView.setTextSize(11);
        logsView.setTypeface(Typeface.MONOSPACE);
        logsView.setBackgroundColor(Color.parseColor("#FFFFFF"));
        logsView.setTextColor(Color.parseColor("#1E293B"));
        logsView.setPadding(24, 20, 24, 20);
        root.addView(logsView);

        TextView footer = new TextView(this);
        footer.setText("\nPereiraLabs - Divisão de Tecnologia e IA\nLouzada & Pereira - Soluções Digitais • v1.0.0");
        footer.setTextSize(11);
        footer.setGravity(Gravity.CENTER);
        footer.setTextColor(Color.parseColor("#6B5B61"));
        footer.setPadding(0, 24, 0, 12);
        root.addView(footer);

        setContentView(scroll);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshUi();
    }

    private boolean isNotificationServiceEnabled() {
        String flat = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        if (TextUtils.isEmpty(flat)) return false;
        ComponentName cn = new ComponentName(this, PixNotificationListener.class);
        return flat.contains(cn.flattenToString()) || flat.contains(getPackageName());
    }

    private void refreshUi() {
        boolean enabled = isNotificationServiceEnabled();
        if (enabled) {
            statusView.setText("✅ MONITORAMENTO ATIVO — Lendo Pix do PagBank e Ton em tempo real");
            statusView.setBackgroundColor(Color.parseColor("#DCFCE7"));
            statusView.setTextColor(Color.parseColor("#166534"));
        } else {
            statusView.setText("⚠️ PERMISSÃO PENDENTE — Toque no botão abaixo e ative 'PereiraLabs Pix Monitor'");
            statusView.setBackgroundColor(Color.parseColor("#FEF3C7"));
            statusView.setTextColor(Color.parseColor("#92400E"));
        }
        logsView.setText(SupabaseClient.getLogs(this));
    }
}
