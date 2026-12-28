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
  AlertTriangle,
  Package,
  QrCode,
  Lock,
  Link2,
} from "lucide-react";
import { getCurrentUser } from "@/services/authService";
import {
  confirmOnlineOrderPix,
  dismissPixNotification,
  fetchOnlineOrders,
  fetchPendingPixNotifications,
  fetchStorefrontConfig,
  linkPixNotificationToOrder,
  loadLocalStorefrontConfig,
  OnlineOrder,
  OnlineOrderStatus,
  PixNotificationItem,
  saveStorefrontConfig,
  StorefrontConfig,
  updateOnlineOrderStatus,
} from "@/services/onlineOrdersService";
import { supabase } from "@/lib/supabase";
import { formatCurrency } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { LocaleCurrencyInput } from "@/components/ui/LocaleInputs";
import { NewSalePayload } from "@/services/dataService";
import { EstoquePorProduto, PaymentMethod } from "@/types/dashboard";

interface OnlineOrdersSectionProps {
  empresaId: string;
  empresaNome: string;
  inventoryByFlavor?: EstoquePorProduto[];
  onNavigateToStock?: () => void;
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
  inventoryByFlavor = [],
  onNavigateToStock,
  onConvertOrderToSale,
}) => {
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderActionError, setOrderActionError] = useState<Record<string, string>>({});
  const [filterStatus, setFilterStatus] = useState<"ativos" | "todos" | "entregue">("ativos");

  const stockMap = React.useMemo(() => {
    const map = new Map<string, number>();
    inventoryByFlavor.forEach((item) => {
      map.set(item.produto_id, Number(item.quantidade_disponivel) || 0);
    });
    return map;
  }, [inventoryByFlavor]);

  const [storeCfg, setStoreCfg] = useState<StorefrontConfig>(() =>
    loadLocalStorefrontConfig(empresaId)
  );
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgSavedMsg, setCfgSavedMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [pendingPixNotifs, setPendingPixNotifs] = useState<PixNotificationItem[]>([]);
  const [selectedOrderByPix, setSelectedOrderByPix] = useState<Record<string, string>>({});

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ordRes, cfgRes, pixNotifs] = await Promise.all([
        fetchOnlineOrders(empresaId),
        fetchStorefrontConfig(empresaId),
        fetchPendingPixNotifications(empresaId),
      ]);
      setOrders(ordRes.orders);
      if (ordRes.error) setErrorMsg(ordRes.error);
      setStoreCfg(cfgRes);
      setPendingPixNotifs(pixNotifs);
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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pix_notificacoes",
          filter: `empresa_id=eq.${empresaId}`,
        },
        () => {
          fetchPendingPixNotifications(empresaId).then(setPendingPixNotifs);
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

  const handleTogglePixConfirm = async (order: OnlineOrder) => {
    const nextVal = !order.pix_confirmado;
    const currentUser = getCurrentUser();
    const confirmedByLabel = `Manual — ${currentUser?.name || "Operador"}`;
    setBusyOrderId(order.id);
    try {
      const res = await confirmOnlineOrderPix(order.id, nextVal, empresaId, confirmedByLabel);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                pix_confirmado: nextVal,
                pix_confirmado_por: nextVal ? res.confirmedBy : undefined,
                pix_confirmado_em: nextVal ? res.confirmedAt : undefined,
              }
            : o
        )
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConvertToPdv = async (order: OnlineOrder) => {
    if (!onConvertOrderToSale) return;
    if (order.convertido_pdv) return;

    // Limpa erro anterior deste pedido
    setOrderActionError((prev) => {
      const next = { ...prev };
      delete next[order.id];
      return next;
    });

    // Exige confirmação do Pix antes de lançar no PDV e carimbar o Passaporte
    const isPixOrder = order.forma_pagamento.toLowerCase().includes("pix");
    if (isPixOrder && !order.pix_confirmado) {
      const txCode = String(order.codigo || "").replace(/[^A-Za-z0-9]/g, "");
      setOrderActionError((prev) => ({
        ...prev,
        [order.id]: `Confirme primeiro o recebimento do Pix no extrato (ID ${txCode || order.codigo}) clicando em "Confirmar Pix Recebido" antes de concluir no PDV e carimbar o Passaporte!`,
      }));
      return;
    }

    // Verifica estoque disponível no freezer antes de tentar lançar no PDV
    const missingItems = order.itens
      .map((it) => {
        const available = stockMap.get(it.produto_id) ?? 0;
        const falta = Math.max(0, it.quantidade - available);
        return { ...it, available, falta };
      })
      .filter((it) => it.falta > 0);

    if (missingItems.length > 0) {
      const resumoFalta = missingItems
        .map((it) => `${it.falta}x ${it.nome} (${it.available} no freezer)`)
        .join(", ");
      setOrderActionError((prev) => ({
        ...prev,
        [order.id]: `Estoque insuficiente no freezer para lançar no PDV! Falta produzir/dar entrada em: ${resumoFalta}.`,
      }));
      return;
    }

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
        taxa_entrega: order.taxa_entrega > 0 ? order.taxa_entrega : undefined,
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
    } catch (err: any) {
      setOrderActionError((prev) => ({
        ...prev,
        [order.id]:
          err?.message ||
          "Não foi possível finalizar no PDV. Verifique se há estoque disponível ou caixa aberto.",
      }));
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

  const activeOrders = orders.filter(
    (o) => o.status === "recebido" || o.status === "preparando" || o.status === "saiu_entrega"
  );
  const activeCount = activeOrders.length;
  const activeEncomendas = activeOrders.filter(
    (o) =>
      String(o.codigo || "").toUpperCase().includes("ENC") ||
      /ENCOMENDA ESPECIAL/i.test(o.observacoes || "")
  );

  const activeDemandSummary = React.useMemo(() => {
    const demandMap = new Map<string, { produto_id: string; nome: string; pedido: number }>();
    activeOrders.forEach((ord) => {
      ord.itens.forEach((it) => {
        const cur = demandMap.get(it.produto_id) || {
          produto_id: it.produto_id,
          nome: it.nome,
          pedido: 0,
        };
        cur.pedido += Number(it.quantidade) || 0;
        demandMap.set(it.produto_id, cur);
      });
    });

    return Array.from(demandMap.values())
      .map((row) => {
        const freezer = stockMap.get(row.produto_id) ?? 0;
        const falta = Math.max(0, row.pedido - freezer);
        return { ...row, freezer, falta };
      })
      .sort((a, b) => b.falta - a.falta || b.pedido - a.pedido);
  }, [activeOrders, stockMap]);

  const totalMissingUnits = activeDemandSummary.reduce((acc, r) => acc + r.falta, 0);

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

      {/* Alerta em Tempo Real: Pix capturado pelo Mini-App (PagBank / Ton) aguardando revisão */}
      {pendingPixNotifs.length > 0 && (
        <div className="rounded-2xl border-2 border-teal-500 bg-teal-500/10 p-4 space-y-2.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-teal-800 dark:text-teal-200">
              <QrCode className="h-4 w-4 text-teal-600" />
              <span>⚡ Pix Recebido no Celular do Caixa ({pendingPixNotifs.length}) — Conferir &amp; Vincular</span>
            </div>
            <span className="text-[11px] text-teal-700 dark:text-teal-300">
              Todos ficam salvos no histórico da Visão Geral &amp; Financeiro
            </span>
          </div>
          <div className="space-y-2">
            {pendingPixNotifs.map((n) => {
              const dt = new Date(n.created_at);
              const dateStr = dt.toLocaleDateString("pt-BR");
              const timeStr = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
              const unconfirmedPixOrders = activeOrders.filter(
                (o) => o.forma_pagamento.toLowerCase().includes("pix") && !o.pix_confirmado
              );

              return (
                <div
                  key={n.id}
                  className="rounded-xl bg-background/85 border border-teal-500/30 p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-sm text-teal-700 dark:text-teal-300">
                          {formatCurrency(n.valor)}
                        </strong>
                        <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-bold">
                          {n.origem === "ton_notif" ? "Ton" : "PagBank"}
                        </span>
                        <span className="text-[11px] text-foreground">
                          📅 <strong>{dateStr}</strong> às <strong>{timeStr}</strong>
                        </span>
                      </div>
                      {n.pagador_nome && (
                        <p className="text-[11px] text-foreground">
                          👤 Pagador: <strong>{n.pagador_nome}</strong>
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground">{n.mensagem}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      title="Remove deste alerta, mas mantém registrado no histórico da Visão Geral e Financeiro"
                      onClick={async () => {
                        await dismissPixNotification(n.id);
                        setPendingPixNotifs((prev) => prev.filter((item) => item.id !== n.id));
                      }}
                      className="text-[11px] h-7"
                    >
                      Dispensar da Tela
                    </Button>
                  </div>

                  {unconfirmedPixOrders.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-border/60">
                      <select
                        value={selectedOrderByPix[n.id] || ""}
                        onChange={(e) =>
                          setSelectedOrderByPix((prev) => ({ ...prev, [n.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[210px] rounded-lg border border-input bg-background px-2 py-1 text-[11px]"
                      >
                        <option value="">-- Selecionar pedido online para vincular este Pix --</option>
                        {unconfirmedPixOrders.map((ord) => (
                          <option key={ord.id} value={ord.id}>
                            Pedido {ord.codigo} • {ord.cliente_nome} • {formatCurrency(ord.total)}
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        disabled={!selectedOrderByPix[n.id] || busyOrderId === n.id}
                        onClick={async () => {
                          const targetOrderId = selectedOrderByPix[n.id];
                          if (!targetOrderId) return;
                          setBusyOrderId(n.id);
                          try {
                            const who = `Vinculado — ${getCurrentUser()?.name || "Operador"} (${n.origem === "ton_notif" ? "Ton" : "PagBank"})`;
                            await linkPixNotificationToOrder(n.id, targetOrderId, empresaId, who);
                            setPendingPixNotifs((prev) => prev.filter((item) => item.id !== n.id));
                            await loadAll();
                          } finally {
                            setBusyOrderId(null);
                          }
                        }}
                        className="h-7 gap-1 bg-teal-600 text-white hover:bg-teal-700 text-[11px] font-bold"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>Vincular ao Pedido</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Alerta de Notificação para Encomendas Especiais (acima do estoque) */}
      {activeEncomendas.length > 0 && (
        <div className="rounded-2xl border-2 border-amber-500 bg-amber-500/15 p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-black text-amber-900 dark:text-amber-200">
                📣 Você tem {activeEncomendas.length} solicitação(ões) de Encomenda Especial (acima do estoque)!
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                Um cliente tentou comprar acima do saldo do freezer e enviou encomenda pela vitrine. Verifique abaixo e combine a produção/entrega.
              </p>
            </div>
          </div>
          {onNavigateToStock && (
            <Button
              size="sm"
              onClick={onNavigateToStock}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0"
            >
              Ver Estoque &amp; Produção
            </Button>
          )}
        </div>
      )}

      {/* Painel Freezer x Pedidos Online (O que tenho vs. O que produzir) */}
      {activeDemandSummary.length > 0 && (
        <Card className={totalMissingUnits > 0 ? "border-amber-500/50 bg-amber-500/5" : "border-emerald-500/40 bg-emerald-500/5"}>
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  {totalMissingUnits > 0 ? (
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  ) : (
                    <Package className="h-4 w-4 text-emerald-600" />
                  )}
                  <span>
                    Freezer × Pedidos Online em Andamento
                    {totalMissingUnits > 0
                      ? ` — Falta produzir ${totalMissingUnits} un.`
                      : " — Estoque suficiente no freezer"}
                  </span>
                </CardTitle>
                <CardDescription>
                  Comparativo automático entre o total pedido no site e o saldo atual do freezer para você saber exatamente o que produzir antes de lançar no PDV.
                </CardDescription>
              </div>
              {onNavigateToStock && (
                <Button
                  size="sm"
                  variant={totalMissingUnits > 0 ? "default" : "outline"}
                  onClick={onNavigateToStock}
                  className="gap-1.5 font-bold shrink-0"
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>Ir p/ Estoque &amp; Produção</span>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {activeDemandSummary.map((row) => (
                <div
                  key={row.produto_id}
                  className={`flex items-center justify-between rounded-xl border p-2.5 text-xs ${
                    row.falta > 0
                      ? "border-rose-500/40 bg-rose-500/10"
                      : "border-emerald-500/30 bg-background/70"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-bold text-foreground truncate">{row.nome}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Pedido: <strong>{row.pedido} un.</strong> • Freezer: <strong>{row.freezer} un.</strong>
                    </p>
                  </div>
                  {row.falta > 0 ? (
                    <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-black text-white">
                      Produzir +{row.falta}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-bold">
                      ✓ OK
                    </span>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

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
                const pixTxId = String(order.codigo || "").replace(/[^A-Za-z0-9]/g, "");
                const isPix = order.forma_pagamento.toLowerCase().includes("pix");
                const isEncomenda =
                  String(order.codigo || "").toUpperCase().includes("ENC") ||
                  /ENCOMENDA ESPECIAL/i.test(order.observacoes || "");
                const cardError = orderActionError[order.id];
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
                          {isEncomenda && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                              📣 ENCOMENDA ESPECIAL
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.colorClass}`}
                          >
                            {meta.icon}
                            {meta.label}
                          </span>
                          {isPix && pixTxId && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                                order.pix_confirmado
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                              }`}
                            >
                              <QrCode className="h-3 w-3" />
                              {order.pix_confirmado
                                ? `✓ Pix Confirmado • ${order.pix_confirmado_por || "Confirmado"}${
                                    order.pix_confirmado_em
                                      ? " às " +
                                        new Date(order.pix_confirmado_em).toLocaleTimeString("pt-BR", {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })
                                      : ""
                                  }`
                                : `ID Pix Extrato: ${pixTxId}`}
                            </span>
                          )}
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

                    <div className="rounded-xl bg-secondary/40 p-2.5 text-xs space-y-1.5">
                      {order.itens.map((it, idx) => {
                        const available = stockMap.get(it.produto_id) ?? 0;
                        const missing = Math.max(0, it.quantidade - available);
                        return (
                          <div key={idx} className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span>
                                <strong>{it.quantidade}x</strong> {it.nome}
                              </span>
                              {!order.convertido_pdv && order.status !== "entregue" && order.status !== "cancelado" && (
                                missing > 0 ? (
                                  <span className="rounded-md bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                    ⚠️ Falta produzir {missing} ({available} no freezer)
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    ✓ {available} no freezer
                                  </span>
                                )
                              )}
                            </span>
                            <span className="font-semibold">{formatCurrency(it.subtotal)}</span>
                          </div>
                        );
                      })}
                      {order.observacoes && (
                        <p className="pt-1 border-t border-border/60 text-muted-foreground italic">
                          Obs: {order.observacoes}
                        </p>
                      )}
                    </div>

                    {cardError && (
                      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                          <span className="font-semibold">{cardError}</span>
                        </div>
                        {onNavigateToStock && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={onNavigateToStock}
                            className="shrink-0 border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 font-bold"
                          >
                            Ir p/ Estoque
                          </Button>
                        )}
                      </div>
                    )}

                    {isPix && !order.pix_confirmado && order.status !== "cancelado" && order.status !== "entregue" && (
                      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2 font-semibold">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Etapas de preparo, entrega e PDV bloqueadas até a confirmação do Pix (automática pelo <strong>PagBank/Ton</strong> ou manual abaixo).
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isPix && order.status !== "cancelado" && (
                        <Button
                          size="sm"
                          variant={order.pix_confirmado ? "outline" : "default"}
                          disabled={busyOrderId === order.id}
                          onClick={() => handleTogglePixConfirm(order)}
                          className={
                            order.pix_confirmado
                              ? "gap-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold"
                              : "gap-1.5 bg-teal-600 text-white hover:bg-teal-700 font-bold"
                          }
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>{order.pix_confirmado ? "✓ Pix Confirmado (Desfazer)" : "Confirmar Pix Manualmente"}</span>
                        </Button>
                      )}
                      {order.status === "recebido" && (
                        <Button
                          size="sm"
                          disabled={busyOrderId === order.id || (isPix && !order.pix_confirmado)}
                          onClick={() => handleChangeStatus(order, "preparando")}
                          className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700 font-bold disabled:opacity-40"
                          title={isPix && !order.pix_confirmado ? "Confirme o Pix primeiro para liberar" : undefined}
                        >
                          {isPix && !order.pix_confirmado ? <Lock className="h-3.5 w-3.5" /> : <ChefHat className="h-3.5 w-3.5" />}
                          <span>Separar no Freezer</span>
                        </Button>
                      )}

                      {(order.status === "recebido" || order.status === "preparando") && (
                        <Button
                          size="sm"
                          disabled={busyOrderId === order.id || (isPix && !order.pix_confirmado)}
                          onClick={() => handleChangeStatus(order, "saiu_entrega")}
                          className="gap-1.5 bg-purple-600 text-white hover:bg-purple-700 font-bold disabled:opacity-40"
                          title={isPix && !order.pix_confirmado ? "Confirme o Pix primeiro para liberar" : undefined}
                        >
                          {isPix && !order.pix_confirmado ? <Lock className="h-3.5 w-3.5" /> : <Truck className="h-3.5 w-3.5" />}
                          <span>
                            {order.modalidade === "delivery" ? "Saiu p/ Entrega" : "Pronto p/ Retirada"}
                          </span>
                        </Button>
                      )}

                      {order.status !== "entregue" && order.status !== "cancelado" && (
                        <Button
                          size="sm"
                          disabled={busyOrderId === order.id || (isPix && !order.pix_confirmado)}
                          onClick={() =>
                            onConvertOrderToSale && !order.convertido_pdv
                              ? handleConvertToPdv(order)
                              : handleChangeStatus(order, "entregue")
                          }
                          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 font-bold disabled:opacity-40"
                          title={isPix && !order.pix_confirmado ? "Confirme o Pix primeiro para liberar" : undefined}
                        >
                          {isPix && !order.pix_confirmado ? <Lock className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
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
