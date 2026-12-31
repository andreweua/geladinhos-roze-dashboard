import React, { useEffect, useMemo, useState } from "react";
import {
  QrCode,
  RefreshCw,
  CheckCircle2,
  Clock,
  Link2,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import {
  dismissPixNotification,
  fetchAllPixNotifications,
  fetchOnlineOrders,
  linkPixNotificationToOrder,
  linkPixNotificationToPdvSale,
  OnlineOrder,
  PixNotificationItem,
} from "@/services/onlineOrdersService";
import { completePendingSale, getLocalSnapshot } from "@/services/dataService";
import { getCurrentUser } from "@/services/authService";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";
import { formatCurrency } from "@/lib/utils";
import { VendaDetalhada } from "@/types/dashboard";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";

interface PixEntriesCardProps {
  empresaId: string;
  /** Vendas pendentes (QR Code Pix gerado e abandonado no PDV) que podem ser reabertas e vinculadas */
  pendingPdvSales?: VendaDetalhada[];
  onReopenAndCompletePendingSale?: (vendaId: string, pixNotifId?: string) => Promise<void>;
  compact?: boolean;
}

export const PixEntriesCard: React.FC<PixEntriesCardProps> = ({
  empresaId,
  pendingPdvSales = [],
  onReopenAndCompletePendingSale,
  compact = false,
}) => {
  const [items, setItems] = useState<PixNotificationItem[]>([]);
  const [onlineOrders, setOnlineOrders] = useState<OnlineOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<"todos" | "pendente_revisao" | "confirmado">("todos");
  const [selectedTargetByNotif, setSelectedTargetByNotif] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [list, ordersRes] = await Promise.all([
        fetchAllPixNotifications(empresaId, compact ? 15 : 50).catch(() => [] as PixNotificationItem[]),
        fetchOnlineOrders(empresaId).catch(() => ({ orders: [] as OnlineOrder[] })),
      ]);
      setItems(Array.isArray(list) ? list : []);
      setOnlineOrders(Array.isArray(ordersRes?.orders) ? ordersRes.orders : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    if (!checkIsSupabaseConfigured() || !supabase) return;
    const ch = supabase
      .channel(`pix-entries-card-${empresaId}-${compact ? "home" : "fin"}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pix_notificacoes",
          filter: `empresa_id=eq.${empresaId}`,
        },
        () => {
          load();
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(ch);
    };
  }, [empresaId, compact]);

  const filtered = useMemo(() => {
    if (filter === "todos") return items;
    return items.filter((i) => i.status_conciliacao === filter);
  }, [items, filter]);

  const totalPixCaptured = useMemo(
    () => items.reduce((acc, i) => acc + (Number(i.valor) || 0), 0),
    [items]
  );

  const pendingCount = useMemo(
    () => items.filter((i) => i.status_conciliacao === "pendente_revisao").length,
    [items]
  );

  // Combina opções disponíveis para vinculação direta:
  // 1) Pedidos Online aguardando Pix
  // 2) Vendas PDV Pendentes (QR Code abandonado)
  // 3) Últimas vendas Pix concluídas do PDV
  const localSales = useMemo(() => {
    try {
      const snap = getLocalSnapshot(empresaId);
      return Array.isArray(snap?.vendas) ? snap.vendas : [];
    } catch {
      return [];
    }
  }, [empresaId, items]);

  const effectivePendingPdvSales = useMemo(() => {
    if (pendingPdvSales.length > 0) return pendingPdvSales;
    return localSales.filter((v) => v.status === "pendente" && v.forma_pagamento === "Pix");
  }, [pendingPdvSales, localSales]);

  const recentConcludedPixSales = useMemo(
    () =>
      localSales
        .filter((v) => v.status !== "cancelada" && v.status !== "pendente" && v.forma_pagamento === "Pix")
        .sort((a, b) => String(b.data_venda).localeCompare(String(a.data_venda)))
        .slice(0, 15),
    [localSales]
  );

  const openOnlineOrders = useMemo(
    () =>
      onlineOrders.filter(
        (o) => o.status !== "cancelado" && o.status !== "entregue" && !o.pix_confirmado
      ),
    [onlineOrders]
  );

  const handleLinkTarget = async (notif: PixNotificationItem) => {
    const target = selectedTargetByNotif[notif.id];
    if (!target) return;
    setBusyId(notif.id);
    try {
      const [kind, targetId] = target.split("::");
      const user = getCurrentUser();
      const operatorName = user?.name || "Operador";

      if (kind === "online") {
        await linkPixNotificationToOrder(notif.id, targetId, operatorName);
      } else if (kind === "pending_pdv") {
        await linkPixNotificationToPdvSale(notif.id, targetId, empresaId);
        if (onReopenAndCompletePendingSale) {
          await onReopenAndCompletePendingSale(targetId, notif.id);
        } else {
          await completePendingSale(targetId);
        }
      } else if (kind === "pdv_sale") {
        await linkPixNotificationToPdvSale(notif.id, targetId, empresaId);
      } else if (kind === "manual_ok") {
        await linkPixNotificationToPdvSale(notif.id, `manual-${Date.now()}`, empresaId);
      }
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="border-teal-500/30">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <QrCode className="h-4 w-4 text-teal-600" />
              <span>Entradas Pix Capturadas (PagBank / Ton)</span>
              {pendingCount > 0 && (
                <span className="rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {pendingCount} pendente(s)
                </span>
              )}
            </CardTitle>
            <CardDescription>
              Histórico permanente de todos os Pix recebidos no celular do caixa (mesmo após dispensar da tela de alerta) — Total listado:{" "}
              <strong className="text-teal-700 dark:text-teal-300">{formatCurrency(totalPixCaptured)}</strong>
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["todos", "pendente_revisao", "confirmado"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  filter === f
                    ? "bg-teal-600 text-white"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                {f === "todos" ? "Todos" : f === "pendente_revisao" ? "Pendentes" : "Vinculados"}
              </button>
            ))}
            <Button size="sm" variant="outline" onClick={load} disabled={loading} className="h-7 px-2">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-5 text-center text-xs text-muted-foreground">
            Nenhuma entrada Pix registrada neste filtro ainda. Assim que o <strong>PereiraLabs Pix Monitor</strong> detectar um Pix no PagBank ou Ton, ele aparecerá aqui com data, hora e pagador.
          </div>
        ) : (
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {filtered.map((n) => {
              const dt = new Date(n.created_at);
              const dateStr = dt.toLocaleDateString("pt-BR");
              const timeStr = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
              const originLabel =
                n.origem === "ton_notif"
                  ? "Ton"
                  : n.origem === "pagbank_api"
                  ? "PagBank API"
                  : "PagBank";

              const statusBadge =
                n.status_conciliacao === "confirmado" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Vinculado / Confirmado
                  </span>
                ) : n.status_conciliacao === "ignorado" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary border border-border px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                    <EyeOff className="h-3 w-3" />
                    Dispensado (Histórico)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    <Clock className="h-3 w-3" />
                    Aguardando Vinculação
                  </span>
                );

              return (
                <div
                  key={n.id}
                  className="rounded-xl border border-border/80 bg-background/70 p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-sm text-teal-700 dark:text-teal-300">
                          {formatCurrency(n.valor)}
                        </strong>
                        <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-foreground">
                          {originLabel}
                        </span>
                        {statusBadge}
                      </div>
                      <p className="text-[11px] text-foreground">
                        📅 <strong>{dateStr}</strong> às <strong>{timeStr}</strong>
                        {n.pagador_nome ? (
                          <>
                            {" • "}👤 Pagador: <strong>{n.pagador_nome}</strong>
                          </>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{n.mensagem}</p>
                    </div>

                    {n.status_conciliacao === "pendente_revisao" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === n.id}
                        onClick={async () => {
                          setBusyId(n.id);
                          try {
                            await dismissPixNotification(n.id);
                            await load();
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-7 text-[11px]"
                      >
                        Dispensar
                      </Button>
                    )}
                  </div>

                  {/* Vinculação direta: Pedido Online, Venda PDV Pendente, Venda Pix do PDV ou Conciliação Avulsa */}
                  {n.status_conciliacao !== "confirmado" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-border/60">
                      <select
                        value={selectedTargetByNotif[n.id] || ""}
                        onChange={(e) =>
                          setSelectedTargetByNotif((prev) => ({ ...prev, [n.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[210px] rounded-lg border border-input bg-background px-2 py-1 text-[11px]"
                      >
                        <option value="">-- Escolha onde vincular este Pix --</option>
                        {openOnlineOrders.length > 0 && (
                          <optgroup label="🌐 Pedidos Online aguardando Pix">
                            {openOnlineOrders.map((o) => (
                              <option key={o.id} value={`online::${o.id}`}>
                                Pedido {o.codigo} • {o.cliente_nome} • {formatCurrency(o.total)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {effectivePendingPdvSales.length > 0 && (
                          <optgroup label="⏳ Vendas PDV Pendentes (Reabrir & Confirmar)">
                            {effectivePendingPdvSales.map((v) => (
                              <option key={v.id} value={`pending_pdv::${v.id}`}>
                                ⏳ {new Date(v.data_venda).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} • {v.cliente_nome || "Balcão"} • {formatCurrency(v.valor_total)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {recentConcludedPixSales.length > 0 && (
                          <optgroup label="🧾 Vendas Pix Recentes do PDV">
                            {recentConcludedPixSales.map((v) => (
                              <option key={v.id} value={`pdv_sale::${v.id}`}>
                                {new Date(v.data_venda).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} • {v.cliente_nome || "Balcão"} • {formatCurrency(v.valor_total)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="✅ Outros">
                          <option value="manual_ok::avulso">
                            Conciliar como Pix avulso confirmado (sem pedido)
                          </option>
                        </optgroup>
                      </select>
                      <Button
                        size="sm"
                        disabled={!selectedTargetByNotif[n.id] || busyId === n.id}
                        onClick={() => handleLinkTarget(n)}
                        className="h-7 gap-1 bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-bold"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>Vincular Pix</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Aviso rápido se houver vendas PDV pendentes (QR Code abandonado) */}
        {pendingPdvSales.length > 0 && onReopenAndCompletePendingSale && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5" />
              <span>
                {pendingPdvSales.length} venda(s) do PDV com QR Code Pix gerado aguardando pagamento (não entraram nos gráficos/estoque):
              </span>
            </p>
            <div className="space-y-1.5">
              {pendingPdvSales.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background/80 border border-amber-500/30 px-2.5 py-1.5 text-[11px]"
                >
                  <div>
                    <strong>{formatCurrency(v.valor_total)}</strong> • {v.cliente_nome || "Cliente Balcão"} •{" "}
                    {new Date(v.data_venda).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {v.pix_txid ? <span className="ml-1 font-mono text-[10px] text-muted-foreground">({v.pix_txid})</span> : null}
                  </div>
                  <Button
                    size="sm"
                    disabled={busyId === v.id}
                    onClick={async () => {
                      setBusyId(v.id);
                      try {
                        await onReopenAndCompletePendingSale(v.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="h-6 px-2 text-[10px] bg-emerald-600 text-white hover:bg-emerald-700 font-bold gap-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reabrir &amp; Confirmar Venda</span>
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
