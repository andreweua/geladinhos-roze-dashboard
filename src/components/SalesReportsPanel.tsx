import React, { useMemo, useState } from "react";
import {
  BarChart3,
  FileText,
  FileSpreadsheet,
  Search,
  Calendar,
  TrendingUp,
  ShoppingBag,
  Award,
} from "lucide-react";
import {
  buildDetailedSalesRows,
  buildMonthlySalesReport,
  downloadDetailedSalesReportCsv,
  downloadDetailedSalesReportPdf,
  downloadMonthlySalesReportCsv,
  downloadMonthlySalesReportPdf,
} from "@/lib/salesReportExporter";
import { formatCurrency } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";

interface SalesReportsPanelProps {
  empresaId: string;
  empresaNome: string;
  defaultYearMonth: string; // YYYY-MM
  periodStartYmd: string;
  periodEndYmd: string;
  periodLabel: string;
  onToast?: (msg: string) => void;
}

export const SalesReportsPanel: React.FC<SalesReportsPanelProps> = ({
  empresaId,
  empresaNome,
  defaultYearMonth,
  periodStartYmd,
  periodEndYmd,
  periodLabel,
  onToast,
}) => {
  const [viewMode, setViewMode] = useState<"mensal" | "detalhado">("mensal");
  const [reportMonth, setReportMonth] = useState<string>(defaultYearMonth);

  // Filtros do Relatório Detalhado
  const [statusFilter, setStatusFilter] = useState<"concluida" | "todas" | "cancelada" | "pendente">("concluida");
  const [paymentFilter, setPaymentFilter] = useState<string>("todas");
  const [searchText, setSearchText] = useState<string>("");

  React.useEffect(() => {
    setReportMonth(defaultYearMonth);
  }, [defaultYearMonth]);

  const monthlyReport = useMemo(
    () => buildMonthlySalesReport(empresaId, reportMonth),
    [empresaId, reportMonth]
  );

  const detailedRowsAll = useMemo(
    () => buildDetailedSalesRows(empresaId, periodStartYmd, periodEndYmd),
    [empresaId, periodStartYmd, periodEndYmd]
  );

  const filteredDetailedRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return detailedRowsAll.filter((r) => {
      if (statusFilter !== "todas" && r.status !== statusFilter) return false;
      if (paymentFilter !== "todas" && r.formaPagamento !== paymentFilter) return false;
      if (
        q &&
        !r.cliente.toLowerCase().includes(q) &&
        !r.itensResumo.toLowerCase().includes(q) &&
        !r.codigoCurto.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [detailedRowsAll, statusFilter, paymentFilter, searchText]);

  const detailedTotalConcluidas = useMemo(
    () =>
      filteredDetailedRows
        .filter((r) => r.status === "concluida")
        .reduce((a, r) => a + r.valorTotal, 0),
    [filteredDetailedRows]
  );

  return (
    <div className="space-y-4">
      {/* Seletor entre Relatório Mensal de Vendas e Relatório Detalhado de Vendas */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border bg-card p-3.5">
        <div className="inline-flex rounded-xl border border-border bg-secondary/40 p-1">
          <button
            type="button"
            onClick={() => setViewMode("mensal")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              viewMode === "mensal"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Relatório Mensal das Vendas</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("detalhado")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              viewMode === "detalhado"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Relatório Detalhado das Vendas ({detailedRowsAll.length})</span>
          </button>
        </div>

        {viewMode === "mensal" ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-bold"
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                downloadMonthlySalesReportPdf(empresaNome, monthlyReport);
                onToast?.(`Relatório Mensal de Vendas (${monthlyReport.mesLabel}) baixado em PDF!`);
              }}
              className="gap-1.5 text-xs font-bold border-rose-500/40 text-rose-700 dark:text-rose-300"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>PDF Mensal</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                downloadMonthlySalesReportCsv(empresaNome, monthlyReport);
                onToast?.(`Relatório Mensal de Vendas (${monthlyReport.mesLabel}) baixado em Excel (.csv)!`);
              }}
              className="gap-1.5 text-xs font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel (.csv)</span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                downloadDetailedSalesReportPdf(empresaNome, filteredDetailedRows, periodLabel);
                onToast?.("Relatório Detalhado de Vendas baixado em PDF!");
              }}
              className="gap-1.5 text-xs font-bold border-rose-500/40 text-rose-700 dark:text-rose-300"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>PDF Detalhado</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                downloadDetailedSalesReportCsv(empresaNome, filteredDetailedRows, periodLabel);
                onToast?.("Relatório Detalhado de Vendas baixado em Excel (.csv)!");
              }}
              className="gap-1.5 text-xs font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel (.csv)</span>
            </Button>
          </div>
        )}
      </div>

      {/* VISÃO 1: RELATÓRIO MENSAL DAS VENDAS */}
      {viewMode === "mensal" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">
                  Faturamento ({monthlyReport.mesLabel})
                </span>
                <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {formatCurrency(monthlyReport.faturamentoBruto)}
                </p>
                <span className="text-[11px] text-muted-foreground">
                  {monthlyReport.totalPedidos} pedido(s) • {monthlyReport.totalUnidades} un.
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">
                  Lucro Bruto Estimado
                </span>
                <p className="text-xl font-black text-primary mt-1">
                  {formatCurrency(monthlyReport.lucroEstimado)}
                </p>
                <span className="text-[11px] text-muted-foreground">
                  Margem: <strong>{monthlyReport.margemPct}%</strong>
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">
                  Ticket Médio
                </span>
                <p className="text-xl font-black text-foreground mt-1">
                  {formatCurrency(monthlyReport.ticketMedio)}
                </p>
                <span className="text-[11px] text-muted-foreground">
                  Cortesias (10+1): <strong>{monthlyReport.cortesiasUnidades} un.</strong>
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">
                  Estornos / Cancelados
                </span>
                <p className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
                  {formatCurrency(monthlyReport.estornosValor)}
                </p>
                <span className="text-[11px] text-muted-foreground">
                  {monthlyReport.estornosQtd} pedido(s) estornado(s)
                </span>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Formas de Pagamento & Canais */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  Resumo por Forma de Pagamento &amp; Canal
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <p className="font-bold text-muted-foreground uppercase text-[10px]">
                    Formas de Pagamento
                  </p>
                  {monthlyReport.porFormaPagamento.length === 0 ? (
                    <p className="text-muted-foreground">Sem vendas concluídas neste mês.</p>
                  ) : (
                    monthlyReport.porFormaPagamento.map((p) => (
                      <div key={p.forma} className="flex justify-between py-1 border-b border-border/50">
                        <span>
                          <strong>{p.forma}</strong> ({p.pedidos} ped.)
                        </span>
                        <span className="font-bold">
                          {formatCurrency(p.valor)} ({p.pct}%)
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="font-bold text-muted-foreground uppercase text-[10px]">
                    Canais de Venda
                  </p>
                  {monthlyReport.porCanal.length === 0 ? (
                    <p className="text-muted-foreground">Sem dados no mês.</p>
                  ) : (
                    monthlyReport.porCanal.map((c) => (
                      <div key={c.canal} className="flex justify-between py-1 border-b border-border/50">
                        <span>
                          <strong>{c.canal}</strong> ({c.pedidos} ped.)
                        </span>
                        <span className="font-bold">
                          {formatCurrency(c.valor)} ({c.pct}%)
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Ranking de Sabores/Produtos */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-500" />
                  Ranking de Produtos Mais Vendidos ({monthlyReport.mesLabel})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {monthlyReport.rankingProdutos.length === 0 ? (
                  <p className="text-muted-foreground">Nenhum produto vendido neste mês.</p>
                ) : (
                  monthlyReport.rankingProdutos.slice(0, 10).map((p, idx) => (
                    <div key={p.nome} className="flex items-center justify-between py-1.5 border-b border-border/50">
                      <span className="font-semibold">
                        <span className="text-primary font-black mr-1.5">#{idx + 1}</span>
                        {p.nome}
                      </span>
                      <span className="font-mono font-bold">
                        {p.quantidade} un. • {formatCurrency(p.receita)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Evolução Dia a Dia */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Evolução Dia a Dia ({monthlyReport.mesLabel})</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {monthlyReport.porDia.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">
                  Nenhuma venda concluída registrada em {monthlyReport.mesLabel}.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-y border-border bg-secondary/40 text-muted-foreground">
                      <th className="px-4 py-2 font-bold">Data</th>
                      <th className="px-4 py-2 font-bold text-right">Pedidos</th>
                      <th className="px-4 py-2 font-bold text-right">Unidades</th>
                      <th className="px-4 py-2 font-bold text-right">Faturamento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {monthlyReport.porDia.map((d) => (
                      <tr key={d.dia}>
                        <td className="px-4 py-2 font-mono font-semibold">
                          {d.dia.split("-").reverse().join("/")}
                        </td>
                        <td className="px-4 py-2 text-right">{d.pedidos}</td>
                        <td className="px-4 py-2 text-right">{d.unidades} un.</td>
                        <td className="px-4 py-2 text-right font-bold text-emerald-600">
                          {formatCurrency(d.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* VISÃO 2: RELATÓRIO DETALHADO DAS VENDAS */}
      {viewMode === "detalhado" && (
        <Card>
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Relatório Detalhado das Vendas ({periodLabel})
                </CardTitle>
                <CardDescription>
                  {filteredDetailedRows.length} pedido(s) encontrado(s) • Total Concluídas:{" "}
                  <strong className="text-foreground">{formatCurrency(detailedTotalConcluidas)}</strong>
                </CardDescription>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar por cliente, sabor ou código..."
                  className="w-full rounded-xl border border-input bg-background pl-8 pr-3 py-1.5 text-xs"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="rounded-xl border border-input bg-background px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="concluida">Somente Concluídas</option>
                <option value="todas">Todos os Status</option>
                <option value="cancelada">Somente Estornadas</option>
                <option value="pendente">Somente Pendentes (Pix)</option>
              </select>

              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="rounded-xl border border-input bg-background px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="todas">Todas as Formas</option>
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartao_Debito">Cartão de Débito</option>
                <option value="Cartao_Credito">Cartão de Crédito</option>
              </select>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {filteredDetailedRows.length === 0 ? (
              <p className="p-8 text-center text-xs text-muted-foreground">
                Nenhuma venda encontrada com os filtros selecionados neste período.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-y border-border bg-secondary/40 text-muted-foreground">
                    <th className="px-4 py-2.5 font-bold">Data / Hora</th>
                    <th className="px-4 py-2.5 font-bold">Cliente</th>
                    <th className="px-4 py-2.5 font-bold">Itens Vendidos</th>
                    <th className="px-4 py-2.5 font-bold">Canal / Pgto</th>
                    <th className="px-4 py-2.5 font-bold text-center">Status</th>
                    <th className="px-4 py-2.5 font-bold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredDetailedRows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2 font-mono whitespace-nowrap">{r.dataFormatada}</td>
                      <td className="px-4 py-2 font-semibold">{r.cliente}</td>
                      <td className="px-4 py-2 text-muted-foreground max-w-xs truncate" title={r.itensResumo}>
                        {r.itensResumo}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {r.canal} • <strong>{r.formaLabel}</strong>
                      </td>
                      <td className="px-4 py-2 text-center">
                        <Badge
                          variant={
                            r.status === "concluida"
                              ? "default"
                              : r.status === "cancelada"
                              ? "destructive"
                              : "outline"
                          }
                          className="text-[10px]"
                        >
                          {r.status === "concluida"
                            ? "Concluída"
                            : r.status === "cancelada"
                            ? "Estornada"
                            : "Pendente"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 text-right font-black text-foreground whitespace-nowrap">
                        {formatCurrency(r.valorTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
