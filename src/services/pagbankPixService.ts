// ============================================================================
// SERVIÇO DE COBRANÇAS PIX — PAGBANK API v4 (Pronto para ativação futura)
// Mantido em paralelo ao stonePixService.ts (Ton / Stone) e ao Mini-App Pix Monitor
// ============================================================================

import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { getActiveCompany } from "@/services/companyService";
import { generatePixPayload } from "@/lib/pix";

export interface CreatePagBankPixParams {
  amount: number;
  orderCode: string;
  txId: string;
  description: string;
  cliente_nome?: string;
  itens: Array<{
    produto_id: string;
    nome: string;
    quantidade: number;
    preco_unitario: number;
  }>;
}

export interface PagBankPixResult {
  order_id: string;
  txid: string;
  copia_e_cola: string;
  qrcode_url?: string;
  expires_at: string;
  source: "pagbank_api" | "bacen_static_fallback";
}

/**
 * Cria uma cobrança Pix via Edge Function 'pagbank-pix'.
 * Caso PAGBANK_TOKEN ainda não esteja ativo no Supabase, faz fallback seguro para o BR Code BACEN da empresa ativa.
 */
export async function createPagBankPixCharge(
  params: CreatePagBankPixParams
): Promise<PagBankPixResult> {
  const activeCompany = getActiveCompany();
  const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke("pagbank-pix", {
        body: {
          amount: params.amount,
          order_code: params.orderCode,
          cliente_nome: params.cliente_nome,
          itens: params.itens,
        },
      });

      if (!error && data && data.success && data.copia_e_cola) {
        return {
          order_id: data.order_id,
          txid: params.txId,
          copia_e_cola: data.copia_e_cola,
          qrcode_url: data.qrcode_url || undefined,
          expires_at: data.expires_at || expiresAt,
          source: "pagbank_api",
        };
      }
    } catch (err) {
      console.warn("API PagBank ainda não ativada nos Secrets; usando BR Code BACEN:", err);
    }
  }

  const brCode = generatePixPayload({
    pixKey: activeCompany.chavePix || "",
    merchantName: activeCompany.nome || "Estacao da Ro",
    merchantCity: (activeCompany.cidade || "JAU").split("-")[0].trim(),
    amount: params.amount,
    txId: params.txId,
    description: params.description,
  });

  return {
    order_id: `pb-local-${Date.now()}`,
    txid: brCode.txId,
    copia_e_cola: brCode.payload,
    expires_at: expiresAt,
    source: "bacen_static_fallback",
  };
}
