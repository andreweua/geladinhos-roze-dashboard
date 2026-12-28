import { BRAND_CONFIG } from "@/config/brand.config";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";
import { getActiveCompanyId } from "@/services/companyService";

export type OnlineOrderStatus =
  | "recebido"
  | "preparando"
  | "saiu_entrega"
  | "entregue"
  | "cancelado";

export interface OnlineOrderItem {
  produto_id: string;
  nome: string;
  quantidade: number;
  preco_unitario: number;
  subtotal: number;
}

export interface OnlineOrder {
  id: string;
  codigo: string;
  empresa_id: string;
  cliente_nome: string;
  cliente_telefone?: string;
  modalidade: "retirada" | "delivery";
  endereco?: string;
  forma_pagamento: string;
  itens: OnlineOrderItem[];
  subtotal: number;
  taxa_entrega: number;
  total: number;
  observacoes?: string;
  status: OnlineOrderStatus;
  pix_copia_cola?: string;
  pix_confirmado?: boolean;
  pix_confirmado_por?: string;
  pix_confirmado_em?: string;
  convertido_pdv?: boolean;
  created_at: string;
  updated_at: string;
}

interface LocalPixAuditRecord {
  confirmed: boolean;
  by?: string;
  at?: string;
}

function getPixConfirmedStorageKey(empresaId: string): string {
  return `${BRAND_CONFIG.storagePrefix}_online_pix_confirmed_${empresaId}_v1`;
}

function getLocalPixConfirmedMap(empresaId: string): Record<string, LocalPixAuditRecord> {
  try {
    const raw = localStorage.getItem(getPixConfirmedStorageKey(empresaId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const out: Record<string, LocalPixAuditRecord> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      if (typeof v === "boolean") out[k] = { confirmed: v };
      else if (v && typeof v === "object") out[k] = v as LocalPixAuditRecord;
    }
    return out;
  } catch {
    return {};
  }
}

function setLocalPixConfirmed(
  empresaId: string,
  orderId: string,
  confirmed: boolean,
  by?: string,
  at?: string
): void {
  try {
    const map = getLocalPixConfirmedMap(empresaId);
    map[orderId] = confirmed ? { confirmed: true, by, at } : { confirmed: false };
    localStorage.setItem(getPixConfirmedStorageKey(empresaId), JSON.stringify(map));
  } catch {
    // ignore
  }
}

export interface StorefrontConfig {
  vitrineAberta: boolean;
  taxaEntrega: number;
  horarioFuncionamento: string;
  dominioCustomizado: string;
}

function getStorefrontKey(empresaId: string): string {
  return `${BRAND_CONFIG.storagePrefix}_storefront_cfg_${empresaId}_v1`;
}

export function loadLocalStorefrontConfig(empresaId?: string): StorefrontConfig {
  const id = empresaId || getActiveCompanyId();
  try {
    const raw = localStorage.getItem(getStorefrontKey(id));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        vitrineAberta: parsed.vitrineAberta !== false,
        taxaEntrega: Number(parsed.taxaEntrega) || 0,
        horarioFuncionamento: parsed.horarioFuncionamento || "Todos os dias • 13h às 21h",
        dominioCustomizado: parsed.dominioCustomizado || "",
      };
    }
  } catch {
    // ignore
  }
  return {
    vitrineAberta: true,
    taxaEntrega: 0,
    horarioFuncionamento: "Todos os dias • 13h às 21h",
    dominioCustomizado: "",
  };
}

export async function fetchStorefrontConfig(empresaId?: string): Promise<StorefrontConfig> {
  const id = empresaId || getActiveCompanyId();
  const local = loadLocalStorefrontConfig(id);
  if (!checkIsSupabaseConfigured() || !supabase) return local;

  try {
    const { data, error } = await supabase
      .from("empresas")
      .select("vitrine_aberta, taxa_entrega, horario_funcionamento, dominio_customizado")
      .eq("id", id)
      .maybeSingle();

    if (error || !data) return local;

    const cfg: StorefrontConfig = {
      vitrineAberta: data.vitrine_aberta !== false,
      taxaEntrega: Number(data.taxa_entrega) || 0,
      horarioFuncionamento: data.horario_funcionamento || local.horarioFuncionamento,
      dominioCustomizado: data.dominio_customizado || local.dominioCustomizado,
    };
    localStorage.setItem(getStorefrontKey(id), JSON.stringify(cfg));
    return cfg;
  } catch {
    return local;
  }
}

export async function saveStorefrontConfig(
  cfg: StorefrontConfig,
  empresaId?: string
): Promise<{ ok: boolean; error?: string }> {
  const id = empresaId || getActiveCompanyId();
  try {
    localStorage.setItem(getStorefrontKey(id), JSON.stringify(cfg));
  } catch {
    // ignore
  }

  if (!checkIsSupabaseConfigured() || !supabase) {
    return { ok: true };
  }

  try {
    const { error } = await supabase
      .from("empresas")
      .update({
        vitrine_aberta: cfg.vitrineAberta,
        taxa_entrega: Math.max(0, Number(cfg.taxaEntrega) || 0),
        horario_funcionamento: cfg.horarioFuncionamento.trim() || "Todos os dias • 13h às 21h",
        dominio_customizado: cfg.dominioCustomizado.trim().toLowerCase() || null,
      })
      .eq("id", id);

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function fetchOnlineOrders(
  empresaId?: string
): Promise<{ orders: OnlineOrder[]; error?: string }> {
  const id = empresaId || getActiveCompanyId();
  if (!checkIsSupabaseConfigured() || !supabase) {
    return { orders: [] };
  }

  try {
    const { data, error } = await supabase
      .from("pedidos_online")
      .select("*")
      .eq("empresa_id", id)
      .order("created_at", { ascending: false })
      .limit(80);

    if (error) {
      return { orders: [], error: error.message };
    }

    const localPixMap = getLocalPixConfirmedMap(id);
    const orders: OnlineOrder[] = (data || []).map((r: any) => ({
      id: String(r.id),
      codigo: String(r.codigo || "#00000"),
      empresa_id: String(r.empresa_id),
      cliente_nome: String(r.cliente_nome || "Cliente"),
      cliente_telefone: r.cliente_telefone || undefined,
      modalidade: r.modalidade === "delivery" ? "delivery" : "retirada",
      endereco: r.endereco || undefined,
      forma_pagamento: String(r.forma_pagamento || "Pix"),
      itens: Array.isArray(r.itens) ? r.itens : [],
      subtotal: Number(r.subtotal) || 0,
      taxa_entrega: Number(r.taxa_entrega) || 0,
      total: Number(r.total) || 0,
      observacoes: r.observacoes || undefined,
      status: (r.status || "recebido") as OnlineOrderStatus,
      pix_copia_cola: r.pix_copia_cola || undefined,
      pix_confirmado:
        typeof r.pix_confirmado === "boolean"
          ? r.pix_confirmado
          : Boolean(localPixMap[String(r.id)]?.confirmed),
      pix_confirmado_por:
        r.pix_confirmado_por || localPixMap[String(r.id)]?.by || undefined,
      pix_confirmado_em:
        r.pix_confirmado_em || localPixMap[String(r.id)]?.at || undefined,
      convertido_pdv: Boolean(r.convertido_pdv),
      created_at: String(r.created_at || new Date().toISOString()),
      updated_at: String(r.updated_at || new Date().toISOString()),
    }));

    return { orders };
  } catch (err: any) {
    return { orders: [], error: err?.message || String(err) };
  }
}

export async function confirmOnlineOrderPix(
  orderId: string,
  confirmed: boolean,
  empresaId?: string,
  confirmedBy?: string
): Promise<{ ok: boolean; error?: string; confirmedBy?: string; confirmedAt?: string }> {
  const id = empresaId || getActiveCompanyId();
  const nowIso = new Date().toISOString();
  const auditBy = confirmed ? confirmedBy || "Manual (Operador)" : undefined;
  const auditAt = confirmed ? nowIso : undefined;
  setLocalPixConfirmed(id, orderId, confirmed, auditBy, auditAt);

  if (!checkIsSupabaseConfigured() || !supabase) {
    return { ok: true, confirmedBy: auditBy, confirmedAt: auditAt };
  }

  try {
    const { error } = await supabase
      .from("pedidos_online")
      .update({
        pix_confirmado: confirmed,
        pix_confirmado_por: auditBy || null,
        pix_confirmado_em: auditAt || null,
        updated_at: nowIso,
      })
      .eq("id", orderId)
      .eq("empresa_id", id);

    // Se as colunas extras ainda não existirem no banco, tenta gravar apenas pix_confirmado
    if (error && /pix_confirmado_por|pix_confirmado_em/i.test(error.message)) {
      await supabase
        .from("pedidos_online")
        .update({
          pix_confirmado: confirmed,
          updated_at: nowIso,
        })
        .eq("id", orderId)
        .eq("empresa_id", id);
      return { ok: true, confirmedBy: auditBy, confirmedAt: auditAt };
    }

    if (error && !/pix_confirmado/i.test(error.message)) {
      return { ok: false, error: error.message };
    }
    return { ok: true, confirmedBy: auditBy, confirmedAt: auditAt };
  } catch {
    return { ok: true, confirmedBy: auditBy, confirmedAt: auditAt };
  }
}

export interface PixNotificationItem {
  id: string;
  empresa_id: string;
  origem: string;
  titulo?: string;
  mensagem: string;
  valor: number;
  pagador_nome?: string;
  pedido_online_id?: string;
  status_conciliacao: "confirmado" | "pendente_revisao" | "ignorado";
  created_at: string;
}

export async function fetchPendingPixNotifications(
  empresaId?: string
): Promise<PixNotificationItem[]> {
  const id = empresaId || getActiveCompanyId();
  if (!checkIsSupabaseConfigured() || !supabase) return [];
  try {
    const { data, error } = await supabase
      .from("pix_notificacoes")
      .select("*")
      .eq("empresa_id", id)
      .eq("status_conciliacao", "pendente_revisao")
      .order("created_at", { ascending: false })
      .limit(10);
    if (error || !Array.isArray(data)) return [];
    return data.map((r: any) => ({
      id: String(r.id),
      empresa_id: String(r.empresa_id),
      origem: String(r.origem || "pagbank_notif"),
      titulo: r.titulo || undefined,
      mensagem: String(r.mensagem || ""),
      valor: Number(r.valor) || 0,
      pagador_nome: r.pagador_nome || undefined,
      pedido_online_id: r.pedido_online_id || undefined,
      status_conciliacao: (r.status_conciliacao || "pendente_revisao") as PixNotificationItem["status_conciliacao"],
      created_at: String(r.created_at || new Date().toISOString()),
    }));
  } catch {
    return [];
  }
}

export async function fetchAllPixNotifications(
  empresaId?: string,
  limit = 40
): Promise<PixNotificationItem[]> {
  const id = empresaId || getActiveCompanyId();
  if (!checkIsSupabaseConfigured() || !supabase) return [];
  try {
    const { data, error } = await supabase
      .from("pix_notificacoes")
      .select("*")
      .eq("empresa_id", id)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error || !Array.isArray(data)) return [];
    return data.map((r: any) => ({
      id: String(r.id),
      empresa_id: String(r.empresa_id),
      origem: String(r.origem || "pagbank_notif"),
      titulo: r.titulo || undefined,
      mensagem: String(r.mensagem || ""),
      valor: Number(r.valor) || 0,
      pagador_nome: r.pagador_nome || undefined,
      pedido_online_id: r.pedido_online_id || undefined,
      status_conciliacao: (r.status_conciliacao || "pendente_revisao") as PixNotificationItem["status_conciliacao"],
      created_at: String(r.created_at || new Date().toISOString()),
    }));
  } catch {
    return [];
  }
}

export async function linkPixNotificationToOrder(
  notifId: string,
  orderId: string,
  empresaId?: string,
  confirmedBy?: string
): Promise<{ ok: boolean }> {
  const id = empresaId || getActiveCompanyId();
  await confirmOnlineOrderPix(orderId, true, id, confirmedBy || "Vinculado Manualmente");
  if (!checkIsSupabaseConfigured() || !supabase) return { ok: true };
  try {
    await supabase
      .from("pix_notificacoes")
      .update({
        status_conciliacao: "confirmado",
        pedido_online_id: orderId,
      })
      .eq("id", notifId)
      .eq("empresa_id", id);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function linkPixNotificationToPdvSale(
  notifId: string,
  vendaId: string,
  empresaId?: string
): Promise<{ ok: boolean }> {
  const id = empresaId || getActiveCompanyId();
  if (!checkIsSupabaseConfigured() || !supabase) return { ok: true };
  try {
    await supabase
      .from("pix_notificacoes")
      .update({
        status_conciliacao: "confirmado",
        pedido_online_id: `pdv:${vendaId}`,
      })
      .eq("id", notifId)
      .eq("empresa_id", id);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function dismissPixNotification(notifId: string): Promise<void> {
  if (!checkIsSupabaseConfigured() || !supabase) return;
  try {
    await supabase
      .from("pix_notificacoes")
      .update({ status_conciliacao: "ignorado" })
      .eq("id", notifId);
  } catch {
    // ignore
  }
}

export async function updateOnlineOrderStatus(
  orderId: string,
  status: OnlineOrderStatus,
  empresaId?: string,
  markConvertedToPdv = false
): Promise<{ ok: boolean; error?: string }> {
  const id = empresaId || getActiveCompanyId();
  if (!checkIsSupabaseConfigured() || !supabase) {
    return { ok: false, error: "Supabase não conectado" };
  }

  try {
    const updatePayload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (markConvertedToPdv) {
      updatePayload.convertido_pdv = true;
    }

    const { error } = await supabase
      .from("pedidos_online")
      .update(updatePayload)
      .eq("id", orderId)
      .eq("empresa_id", id);

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}
