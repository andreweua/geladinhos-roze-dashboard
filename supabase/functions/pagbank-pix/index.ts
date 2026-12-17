// ============================================================================
// SUPABASE EDGE FUNCTION — PAGBANK PIX API v4 (COBRANÇA DINÂMICA + WEBHOOK)
// Pronta para ativação futura: basta configurar PAGBANK_TOKEN nos Secrets do Supabase
// ============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const PAGBANK_TOKEN = Deno.env.get("PAGBANK_TOKEN") || "";
    const PAGBANK_ENV = Deno.env.get("PAGBANK_ENV") || "production"; // 'sandbox' | 'production'
    const BASE_URL =
      PAGBANK_ENV === "sandbox"
        ? "https://sandbox.api.pagseguro.com"
        : "https://api.pagseguro.com";

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
    const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    const body = await req.json();

    // 1. Modo Webhook (notificação enviada pelo PagBank quando o Pix é pago)
    if (body?.charges || body?.qr_codes) {
      const refId = String(body.reference_id || "");
      const paidCharge = Array.isArray(body.charges)
        ? body.charges.find((c: any) => c.status === "PAID")
        : null;

      if (paidCharge && refId) {
        const amountBrl = Number(paidCharge.amount?.value || 0) / 100;
        await sb
          .from("pedidos_online")
          .update({ pix_confirmado: true, updated_at: new Date().toISOString() })
          .or(`id.eq.${refId},codigo.eq.${refId}`);

        await sb.from("pix_notificacoes").insert({
          empresa_id: body.metadata?.empresa_id || "emp-mx0tejej-ix70",
          origem: "pagbank_api",
          titulo: "Pix Confirmado via API PagBank",
          mensagem: `Pedido ${refId} liquidado automaticamente via PagBank`,
          valor: amountBrl,
          pagador_nome: body.customer?.name || null,
          pedido_online_id: refId,
          status_conciliacao: "confirmado",
        });
      }

      return new Response(JSON.stringify({ received: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Modo Criação de Cobrança Pix Dinâmica PagBank
    if (!PAGBANK_TOKEN) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "PAGBANK_TOKEN não configurado nos Secrets do Supabase.",
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const amountCents = Math.round(Number(body.amount || 0) * 100);
    const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();

    const orderPayload = {
      reference_id: body.order_code || `PED-${Date.now()}`,
      customer: {
        name: body.cliente_nome || "Cliente Estacao da Ro",
        email: body.cliente_email || "cliente@estacaodaro.com.br",
        tax_id: body.cliente_cpf || "00000000000",
      },
      items: (body.itens || []).map((it: any, idx: number) => ({
        reference_id: String(it.produto_id || idx + 1),
        name: String(it.nome || "Geladinho Gourmet 150ml").slice(0, 64),
        quantity: Number(it.quantidade || 1),
        unit_amount: Math.round(Number(it.preco_unitario || 0) * 100),
      })),
      qr_codes: [
        {
          amount: { value: amountCents },
          expiration_date: expiresAt,
        },
      ],
      notification_urls: body.webhook_url ? [body.webhook_url] : [],
    };

    const res = await fetch(`${BASE_URL}/orders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PAGBANK_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(orderPayload),
    });

    const data = await res.json();
    if (!res.ok) {
      return new Response(
        JSON.stringify({ success: false, error: data?.error_messages || data }),
        { status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const qr = Array.isArray(data.qr_codes) ? data.qr_codes[0] : null;
    const qrImgLink = qr?.links?.find((l: any) => l.rel === "QRCODE.PNG")?.href;

    return new Response(
      JSON.stringify({
        success: true,
        order_id: data.id,
        reference_id: data.reference_id,
        copia_e_cola: qr?.text || "",
        qrcode_url: qrImgLink || null,
        expires_at: qr?.expiration_date || expiresAt,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
