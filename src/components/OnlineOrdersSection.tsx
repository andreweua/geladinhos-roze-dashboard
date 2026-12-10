import React, { useEffect, useState } from "react";
import {
  Globe,
  RefreshCw,
  CheckCircle2,
  Clock,
  Truck,
  ChefHat,
  XCircle,
  Copy,
  Check,
  ExternalLink,
  Store,
  Save,
  MessageCircle,
  ShoppingBag,
} from "lucide-react";
import {
  fetchOnlineOrders,
  fetchStorefrontConfig,
  loadLocalStorefrontConfig,
  OnlineOrder,
  OnlineOrderStatus,
  saveStorefrontConfig,
  StorefrontConfig,
  updateOnlineOrderStatus,
} from "@/services/onlineOrdersService";
import { supabase } from "@/lib/supabase";
import { formatCurrency } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { LocaleCurrencyInput } from "@/components/ui/LocaleInputs";
import { NewSalePayload } from "@/services/dataService";
import { PaymentMethod } from "@/types/dashboard";

interface OnlineOrdersSectionProps {
  empresaId: string;
  empresaNome: string;
  onConvertOrderToSale?: (payload: NewSalePayload) => Promise<void>;
}

const STATUS_META: Record<
  OnlineOrderStatus,
  { label: string; colorClass: string; icon: React.ReactNode }
> = {
  recebido: {
    label: "Novo Pedido (Recebido)",
    colorClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  preparando: {
    label: "Separando no Freezer",
    colorClass: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
    icon: <ChefHat className="h-3.5 w-3.5" />,
  },
  saiu_entrega: {
    label: "Saiu para Entrega / Pronto",
    colorClass: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
    icon: <Truck className="h-3.5 w-3.5" />,
  },
  entregue: {
    label: "Entregue / Concluído",
    colorClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  cancelado: {
    label: "Cancelado",
    colorClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
};

export const OnlineOrdersSection: React.FC<OnlineOrdersSectionProps> = ({
  empresaId,
  empresaNome,
  onConvertOrderToSale,
}) => {
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<"ativos" | "todos" | "entregue">("ativos");

  const [storeCfg, setStoreCfg] = useState<StorefrontConfig>(() =>
    loadLocalStorefrontConfig(empresaId)
  );
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgSavedMsg, setCfgSavedMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ordRes, cfgRes] = await Promise.all([
        fetchOnlineOrders(empresaId),
        fetchStorefrontConfig(empresaId),
      ]);
      setOrders(ordRes.orders);
      if (ordRes.error) setErrorMsg(ordRes.error);
      setStoreCfg(cfgRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();

    if (!supabase) return;
    const channel = supabase
      .channel(`pedidos-online-${empresaId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedidos_online",
          filter: `empresa_id=eq.${empresaId}`,
        },
        () => {
          fetchOnlineOrders(empresaId).then((r) => setOrders(r.orders));
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [empresaId]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    setCfgSavedMsg(null);
    const res = await saveStorefrontConfig(storeCfg, empresaId);
    setSavingCfg(false);
    setCfgSavedMsg(
      res.ok
        ? "✓ Configurações da Vitrine salvas na nuvem!"
        : `Salvo localmente (rode a migração SQL no Supabase: ${res.error})`
    );
    setTimeout(() => setCfgSavedMsg(null), 4000);
  };

  const handleChangeStatus = async (order: OnlineOrder, nextStatus: OnlineOrderStatus) => {
    setBusyOrderId(order.id);
    try {
      const res = await updateOnlineOrderStatus(order.id, nextStatus, empresaId);
      if (res.ok) {
        setOrders((prev) =>
          prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o))
        );
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConvertToPdv = async (order: OnlineOrder) => {
    if (!onConvertOrderToSale) return;
    if (order.convertido_pdv) return;
    setBusyOrderId(order.id);
    try {
      const mapPay = (raw: string): PaymentMethod => {
        const lower = raw.toLowerCase();
        if (lower.includes("dinheiro")) return "Dinheiro";
        if (lower.includes("débito") || lower.includes("debito")) return "Cartao_Debito";
        if (lower.includes("crédito") || lower.includes("credito")) return "Cartao_Credito";
        return "Pix";
      };

      await onConvertOrderToSale({
        forma_pagamento: mapPay(order.forma_pagamento),
        canal_venda: "WhatsApp",
        status: "concluida",
        cliente_nome: order.cliente_nome,
        cliente_telefone: order.cliente_telefone,
        tipo_entrega: order.modalidade === "delivery" ? "DELIVERY" : "NA_ESTACAO",
        plataforma_delivery: "Vitrine Online",
        endereco_entrega: order.endereco,
        itens: order.itens.map((it) => ({
          produto_id: it.produto_id,
          quantidade: it.quantidade,
          preco_unitario: it.preco_unitario,
        })),
      });

      await updateOnlineOrderStatus(order.id, "entregue", empresaId, true);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, status: "entregue", convertido_pdv: true } : o
        )
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const storefrontBaseUrl = storeCfg.dominioCustomizado
    ? `https://${storeCfg.dominioCustomizado.replace(/^https?:\/\//, "")}`
    : `${window.location.origin}${window.location.pathname.replace(/index\.html$/, "")}estacao-da-ro.html`;
  const unitStorefrontUrl = `${storefrontBaseUrl}?empresa=${encodeURIComponent(empresaId)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(unitStorefrontUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt("Link da Vitrine:", unitStorefrontUrl);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (filterStatus === "ativos") {
      return o.status === "recebido" || o.status === "preparando" || o.status === "saiu_entrega";
    }
    if (filterStatus === "entregue") return o.status === "entregue";
    return true;
  });

  const activeCount = orders.filter(
    (o) => o.status === "recebido" || o.status === "preparando" || o.status === "saiu_entrega"
  ).length;

  return (
    <section id="secao-pedidos-online" className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-foreground flex items-center gap-2">
              <span>Pedidos Online &amp; Controle da Vitrine</span>
              {activeCount > 0 && (
                <Badge variant="default" className="bg-amber-500 text-white">
                  {activeCount} em andamento
                </Badge>
              )}
            </h2>
            <p className="text-xs text-muted-foreground">
              {empresaNome} — Gerencie pedidos recebidos pelo site e controle o status Aberto/Fechado da unidade
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCopyLink} className="gap-1.5 font-bold">
            {copiedLink ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            <span>{copiedLink ? "Link Copiado!" : "Copiar Link do Site"}</span>
          </Button>
          <a
            href={unitStorefrontUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary/80"
          >
            <ExternalLink className="h-3.5 w-3.5 text-primary" />
            <span>Abrir Vitrine</span>
          </a>
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading} className="gap-1.5 font-bold">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span>Atualizar</span>
          </Button>
        </div>
      </div>

      {/* Controle Rápido da Vitrine desta Unidade */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Store className="h-4 w-4 text-primary" />
            Configuração da Vitrine Online — {empresaNome}
          </CardTitle>
          <CardDescription>
            As alterações abaixo refletem instantaneamente no cardápio digital desta unidade (Matriz ou Filial).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveConfig} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Status da Loja no Site</label>
              <button
                type="button"
                onClick={() =>
                  setStoreCfg((prev) => ({ ...prev, vitrineAberta: !prev.vitrineAberta }))
                }
                className={`w-full rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                  storeCfg.vitrineAberta
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                }`}
              >
                {storeCfg.vitrineAberta ? "🟢 ABERTA PARA PEDIDOS" : "🔴 FECHADA NO MOMENTO"}
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Taxa de Entrega (R$)</label>
              <LocaleCurrencyInput
                value={storeCfg.taxaEntrega}
                onValueChange={(val) => setStoreCfg((prev) => ({ ...prev, taxaEntrega: val ?? 0 }))}
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">Horário de Funcionamento</label>
              <input
                type="text"
                value={storeCfg.horarioFuncionamento}
                onChange={(e) =>
                  setStoreCfg((prev) => ({ ...prev, horarioFuncionamento: e.target.value }))
                }
                placeholder="Ex: Ter a Dom • 13h às 21h"
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={savingCfg}
                className="w-full gap-1.5 bg-primary text-primary-foreground font-bold"
              >
                <Save className="h-4 w-4" />
                <span>{savingCfg ? "Salvando..." : "Salvar Vitrine"}</span>
              </Button>
            </div>
          </form>
          {cfgSavedMsg && (
            <p className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {cfgSavedMsg}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Fila de Pedidos Online */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-primary" />
                Fila de Pedidos do Site ({filteredOrders.length})
              </CardTitle>
              <CardDescription>
                Pedidos feitos no cardápio digital caem aqui em tempo real. Atualize o status para o cliente acompanhar!
              </CardDescription>
            </div>
            <div className="flex gap-1.5">
              {(["ativos", "entregue", "todos"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterStatus(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${
                    filterStatus === f
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f === "ativos" ? `Em Andamento (${activeCount})` : f === "entregue" ? "Entregues" : "Todos"}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {errorMsg && (
            <div className="mb-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              Aviso: execute a migração SQL <code>20261210_pedidos_online_e_vitrine.sql</code> no Supabase para ativar a fila de pedidos online ({errorMsg}).
            </div>
          )}

          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-8 text-center space-y-2">
              <p className="text-sm font-bold text-foreground">Nenhum pedido online nesta aba</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Compartilhe o link da sua vitrine com os clientes — assim que um cliente finalizar um pedido no site, ele aparecerá aqui instantaneamente!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const meta = STATUS_META[order.status] || STATUS_META.recebido;
                const trackUrl = `${storefrontBaseUrl}?acompanhar=${encodeURIComponent(order.id)}`;
                const waReply = order.cliente_telefone
                  ? `https://wa.me/${order.cliente_telefone.replace(/\D/g, "").replace(/^(?!55)/, "55")}?text=${encodeURIComponent(
                      `Olá ${order.cliente_nome}! Atualizamos o status do seu pedido ${order.codigo} na ${empresaNome} para: *${meta.label}*.\n\nAcompanhe ao vivo: ${trackUrl}`
                    )}`
                  : null;

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-border/80 bg-background/60 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-foreground">
                            Pedido {order.codigo}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.colorClass}`}
                          >
                            {meta.icon}
                            {meta.label}
                          </span>
                          {order.convertido_pdv && (
                            <Badge variant="success">✓ Lançado no PDV/DRE</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          <strong>{order.cliente_nome}</strong>
                          {" • "}
                          {order.modalidade === "delivery" ? "🛵 Delivery" : "🚂 Retirada na Estação"}
                          {" • "}
                          {order.forma_pagamento}
                          {" • "}
                          {new Date(order.created_at).toLocaleString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                        {order.endereco && (
                          <p className="text-xs text-foreground mt-0.5">
                            📍 {order.endereco}
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="text-base font-black text-primary">
                          {formatCurrency(order.total)}
                        </p>
                        {order.taxa_entrega > 0 && (
                          <p className="text-[11px] text-muted-foreground">
                            (inclui entrega {formatCurrency(order.taxa_entrega)})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-secondary/40 p-2.5 text-xs space-y-1">
                      {order.itens.map((it, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>
                            <strong>{it.quantidade}x</strong> {it.nome}
                          </span>
                          <span className="font-semibold">{formatCurrency(it.subtotal)}</span>
                        </div>
                      ))}
                      {order.observacoes && (
                        <p className="pt-1 border-t border-border/60 text-muted-foreground italic">
                          Obs: {order.observacoes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {order.status === "recebido" && (
                        <Button
                          size="sm"
                          disabled={busyOrderId === order.id}
                          onClick={() => handleChangeStatus(order, "preparando")}
                          className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700 font-bold"
                        >
                          <ChefHat className="h-3.5 w-3.5" />
                          <span>Separar no Freezer</span>
                        </Button>
                      )}

                      {(order.status === "recebido" || order.status === "preparando") && (
                        <Button
                          size="sm"
                          disabled={busyOrderId === order.id}
                          onClick={() => handleChangeStatus(order, "saiu_entrega")}
                          className="gap-1.5 bg-purple-600 text-white hover:bg-purple-700 font-bold"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          <span>
                            {order.modalidade === "delivery" ? "Saiu p/ Entrega" : "Pronto p/ Retirada"}
                          </span>
                        </Button>
                      )}

                      {order.status !== "entregue" && order.status !== "cancelado" && (
                        <Button
                          size="sm"
                          disabled={busyOrderId === order.id}
                          onClick={() =>
                            onConvertOrderToSale && !order.convertido_pdv
                              ? handleConvertToPdv(order)
                              : handleChangeStatus(order, "entregue")
                          }
                          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 font-bold"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Concluir &amp; Lançar no PDV</span>
                        </Button>
                      )}

                      {waReply && (
                        <a
                          href={waReply}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Avisar Cliente</span>
                        </a>
                      )}

                      {order.status !== "entregue" && order.status !== "cancelado" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyOrderId === order.id}
                          onClick={() => handleChangeStatus(order, "cancelado")}
                          className="ml-auto text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
                        >
                          Cancelar
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
};
