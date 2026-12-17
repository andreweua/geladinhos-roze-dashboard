package com.pereiralabs.pixmonitor;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class PixParser {

    public static final class ParsedPix {
        public final String origem;
        public final double valor;
        public final String pagador;

        public ParsedPix(String origem, double valor, String pagador) {
            this.origem = origem;
            this.valor = valor;
            this.pagador = pagador;
        }
    }

    private static final Pattern BRL_PATTERN =
            Pattern.compile("R\\$\\s*([0-9]{1,3}(?:\\.[0-9]{3})*,[0-9]{2}|[0-9]+,[0-9]{2})");

    private static final Pattern PAYER_PATTERN =
            Pattern.compile("(?:recebido de|pix de|enviado por|por|de)\\s+([A-ZÀ-Úa-zà-ú][A-ZÀ-Úa-zà-ú\\s]{2,40})",
                    Pattern.CASE_INSENSITIVE);

    public static String resolveOrigin(String packageName) {
        if (packageName == null) return null;
        String pkg = packageName.toLowerCase(Locale.ROOT);
        if (pkg.contains("pagseguro") || pkg.contains("uol.ps")) {
            return "pagbank_notif";
        }
        if (pkg.contains("stone.ton") || pkg.contains("stone.banking") || pkg.equals("co.stone.app")) {
            return "ton_notif";
        }
        return null;
    }

    public static ParsedPix parseIncomingPix(String packageName, String title, String body) {
        String origem = resolveOrigin(packageName);
        if (origem == null) return null;

        String combined = ((title != null ? title : "") + " " + (body != null ? body : "")).trim();
        String lower = combined.toLowerCase(Locale.ROOT);

        // Ignora notificações de Pix enviado / saída de dinheiro
        if (lower.contains("você enviou")
                || lower.contains("voce enviou")
                || lower.contains("pix enviado")
                || lower.contains("transferência realizada")
                || lower.contains("transferencia realizada")
                || lower.contains("pagamento realizado")) {
            return null;
        }

        // Exige menção a recebimento / Pix
        boolean looksLikeIncoming = lower.contains("recebeu")
                || lower.contains("recebido")
                || lower.contains("pix")
                || lower.contains("crédito")
                || lower.contains("credito");
        if (!looksLikeIncoming) return null;

        Matcher mVal = BRL_PATTERN.matcher(combined);
        if (!mVal.find()) return null;

        String numStr = mVal.group(1).replace(".", "").replace(",", ".");
        double valor;
        try {
            valor = Double.parseDouble(numStr);
        } catch (NumberFormatException e) {
            return null;
        }
        if (valor <= 0) return null;

        String pagador = "";
        Matcher mPayer = PAYER_PATTERN.matcher(combined);
        while (mPayer.find()) {
            String candidate = mPayer.group(1).trim();
            if (!candidate.toLowerCase(Locale.ROOT).startsWith("r$")) {
                pagador = candidate.replaceAll("[\\.!,]+$", "").trim();
                break;
            }
        }

        return new ParsedPix(origem, valor, pagador);
    }
}
