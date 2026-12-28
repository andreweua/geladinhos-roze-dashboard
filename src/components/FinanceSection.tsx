import React, { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  RefreshCw,
  CheckCircle2,
  Clock,
  Trash2,
  FileSpreadsheet,
  ArrowUpCircle,
  ArrowDownCircle,
  AlertCircle,
  X,
  Building2,
  Landmark,
  Briefcase,
} from "lucide-react";
import {
  addOrUpdateLancamento,
  CATEGORIAS_ENTRADA_EXTRA,
  CATEGORIAS_FINANCIAMENTO,
  CATEGORIAS_INVESTIMENTO,
  CATEGORIAS_SAIDA_OPERACIONAL,
  computeCompleteDreAndDfc,
  deleteLancamentoFinanceiro,
  GrupoDfc,
  LancamentoFinanceiro,
  loadLancamentosFinanceiros,
  StatusLancamento,
  syncLancamentosWithSupabase,
  TipoLancamento,
  toggleLancamentoPago,
} from "@/services/financeService";
import { ComputedDashboardAnalytics } from "@/lib/analytics";
import { CashShift } from "@/services/cashShiftService";
import { DateFilterRange } from "@/types/dashboard";
import { formatCurrency } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { LocaleCurrencyInput } from "@/components/ui/LocaleInputs";
import { PixEntriesCard } from "@/components/PixEntriesCard";

interface FinanceSectionProps {
  empresaId: string;
  empresaNome: string;
  analytics: ComputedDashboardAnalytics;
  dateFilter: DateFilterRange;
  currentShift: CashShift | null;
  onOpenCashShift?: () => void;
}

export const FinanceSection: React.FC<FinanceSectionProps> = ({
  empresaId,
  empresaNome,
  analytics,
  dateFilter,
  currentShift,
  onOpenCashShift,
}) => {
  const [subTab, setSubTab] = useState<"lancamentos" | "dre" | "dfc">("lancamentos");
  const [lancamentos, setLancamentos] = useState<LancamentoFinanceiro[]>(() =>
    loadLancamentosFinanceiros(empresaId)
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<"todos" | "pendentes" | "pagos" | "saidas" | "entradas">("todos");

  // Modal Novo Lançamento
  const [modalOpen, setModalOpen] = useState(false);
  const [formTipo, setFormTipo] = useState<TipoLancamento>("saida");
  const [formGrupo, setFormGrupo] = useState<GrupoDfc>("operacional");
  const [formCategoria, setFormCategoria] = useState<string>(CATEGORIAS_SAIDA_OPERACIONAL[0]);
  const [formDescricao, setFormDescricao] = useState("");
  const [formValor, setFormValor] = useState<number>(0);
  const [formVencimento, setFormVencimento] = useState(() => new Date().toISOString().split("T")[0]);
  const [formStatus, setFormStatus] = useState<StatusLancamento>("pago");
  const [formForma, setFormForma] = useState<LancamentoFinanceiro["forma_pagamento"]>("Pix");
  const [formRecorrente, setFormRecorrente] = useState(false);
  const [formObs, setFormObs] = useState("");

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      const res = await syncLancamentosWithSupabase(empresaId);
      setLancamentos(res.items);
      setSyncMsg(res.synced ? "Nuvem sincronizada!" : "Salvo localmente (offline)");
      setTimeout(() => setSyncMsg(null), 3000);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    setLancamentos(loadLancamentosFinanceiros(empresaId));
    syncLancamentosWithSupabase(empresaId).then((res) => {
      setLancamentos(res.items);
    });
  }, [empresaId]);

  const availableCategories = useMemo(() => {
    if (formGrupo === "investimento") return CATEGORIAS_INVESTIMENTO;
    if (formGrupo === "financiamento") return CATEGORIAS_FINANCIAMENTO;
    return formTipo === "entrada" ? CATEGORIAS_ENTRADA_EXTRA : CATEGORIAS_SAIDA_OPERACIONAL;
  }, [formTipo, formGrupo]);

  useEffect(() => {
    if (!availableCategories.includes(formCategoria)) {
      setFormCategoria(availableCategories[0]);
    }
  }, [availableCategories, formCategoria]);

  const statements = useMemo(
    () =>
      computeCompleteDreAndDfc(
        empresaId,
        analytics,
        lancamentos,
        dateFilter,
        currentShift
      ),
    [empresaId, analytics, lancamentos, dateFilter, currentShift]
  );

  const filteredLancamentos = useMemo(() => {
    return lancamentos.filter((l) => {
      if (filterMode === "pendentes") return l.status === "pendente";
      if (filterMode === "pagos") return l.status === "pago";
      if (filterMode === "saidas") return l.tipo === "saida";
      if (filterMode === "entradas") return l.tipo === "entrada";
      return true;
    });
  }, [lancamentos, filterMode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDescricao.trim() || formValor <= 0) return;

    addOrUpdateLancamento(
      {
        tipo: formTipo,
        grupo_dfc: formGrupo,
        categoria: formCategoria,
        descricao: formDescricao.trim(),
        valor: formValor,
        data_vencimento: formVencimento,
        data_pagamento: formStatus === "pago" ? formVencimento : undefined,
        status: formStatus,
        forma_pagamento: formForma,
        recorrente: formRecorrente,
        observacoes: formObs.trim() || undefined,
      },
      empresaId
    );
    setLancamentos(loadLancamentosFinanceiros(empresaId));
    setFormDescricao("");
    setFormValor(0);
    setFormObs("");
    setModalOpen(false);
  };

  const handleTogglePago = (id: string) => {
    setLancamentos(toggleLancamentoPago(id, empresaId));
  };

  const handleDelete = (id: string) => {
    if (!window.confirm("Excluir este lançamento financeiro?")) return;
    setLancamentos(deleteLancamentoFinanceiro(id, empresaId));
  };

  const { dre, dfc } = statements;
  const periodLabel = `${dateFilter.startDate.toLocaleDateString("pt-BR")} a ${dateFilter.endDate.toLocaleDateString("pt-BR")}`;
  const pctDre = (val: number) =>
    dre.receitaBrutaTotal > 0
      ? `${((val / dre.receitaBrutaTotal) * 100).toFixed(1)}%`
      : "0,0%";

  const todayIso = new Date().toISOString().split("T")[0];

  return (
    <section id="secao-financeiro" className="space-y-6">
      {/* Cabeçalho Financeiro */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-foreground">
              Gestão Financeira • DRE &amp; DFC
            </h2>
            <p className="text-xs text-muted-foreground">
              {empresaNome} — Contas a Pagar/Receber, Despesas Fixas e Fluxo de Caixa sincronizados na nuvem
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenCashShift && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenCashShift}
              className="gap-1.5 font-bold"
            >
              <Landmark className="h-4 w-4 text-primary" />
              <span>{currentShift ? "Caixa Aberto" : "Abrir Caixa"}</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleSync}
            disabled={isSyncing}
            className="gap-1.5 font-bold"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
            <span>{syncMsg || "Sincronizar"}</span>
          </Button>
          <Button
            size="sm"
            onClick={() => setModalOpen(true)}
            className="gap-1.5 font-bold bg-primary text-primary-foreground"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Lançamento</span>
          </Button>
        </div>
      </div>

      {/* 4 KPIs Financeiros */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground">
              Lucro Líquido Real (DRE)
            </p>
            <p
              className={`mt-1 text-xl font-black ${
                dre.lucroLiquidoReal >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatCurrency(dre.lucroLiquidoReal)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Margem líquida: <strong>{dre.margemLiquidaPct}%</strong>
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-blue-500">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground">
              Geração de Caixa (DFC)
            </p>
            <p
              className={`mt-1 text-xl font-black ${
                dfc.variacaoLiquidaCaixa >= 0
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatCurrency(dfc.variacaoLiquidaCaixa)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Saldo c/ fundo de troco: <strong>{formatCurrency(dfc.saldoProjetadoCaixa)}</strong>
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground">
              Despesas Fixas no Período
            </p>
            <p className="mt-1 text-xl font-black text-amber-600 dark:text-amber-400">
              {formatCurrency(dre.despesasFixasTotal)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {dre.despesasFixasPorCategoria.length} categoria(s) lançada(s)
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-rose-500">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground">
              Contas a Pagar (Pendentes)
            </p>
            <p className="mt-1 text-xl font-black text-rose-600 dark:text-rose-400">
              {formatCurrency(dfc.contasPagarPendentes)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              A receber: <strong>{formatCurrency(dfc.contasReceberPendentes)}</strong>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Sub-abas */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setSubTab("lancamentos")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
            subTab === "lancamentos"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Wallet className="h-4 w-4" />
          <span>Lançamentos ({lancamentos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("dre")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
            subTab === "dre"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>DRE Contábil Completa</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("dfc")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
            subTab === "dfc"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          <span>DFC (Fluxo de Caixa)</span>
        </button>
      </div>

      {/* SUB-ABA 1: LANÇAMENTOS */}
      {subTab === "lancamentos" && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Contas a Pagar, Receber &amp; Despesas Fixas</CardTitle>
                <CardDescription>
                  Lance aluguel, energia, gás, MEI, retiradas ou receitas extras para alimentar a DRE e a DFC automaticamente.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(["todos", "pendentes", "pagos", "saidas", "entradas"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilterMode(f)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize transition-colors ${
                      filterMode === f
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {filteredLancamentos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-8 text-center space-y-2">
                <p className="text-sm font-bold text-foreground">
                  Nenhum lançamento financeiro encontrado
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Clique em <strong>+ Novo Lançamento</strong> para cadastrar despesas fixas (aluguel, energia, gás, MEI), compra de equipamentos ou pró-labore.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredLancamentos.map((item) => {
                  const isOverdue =
                    item.status === "pendente" && item.data_vencimento < todayIso;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border/80 bg-background/60 p-3.5"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            item.tipo === "entrada"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-rose-500/15 text-rose-600"
                          }`}
                        >
                          {item.tipo === "entrada" ? (
                            <ArrowUpCircle className="h-5 w-5" />
                          ) : (
                            <ArrowDownCircle className="h-5 w-5" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm text-foreground">
                              {item.descricao}
                            </span>
                            <Badge variant="secondary">{item.categoria}</Badge>
                            {item.grupo_dfc !== "operacional" && (
                              <Badge variant="outline" className="uppercase">
                                {item.grupo_dfc}
                              </Badge>
                            )}
                            {isOverdue && (
                              <Badge variant="destructive" className="gap-1">
                                <AlertCircle className="h-3 w-3" /> Vencida
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Vencimento: <strong>{item.data_vencimento.split("-").reverse().join("/")}</strong>
                            {" • "}Forma: <strong>{item.forma_pagamento.replace("_", " ")}</strong>
                            {item.recorrente ? " • Mensal Recorrente" : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50">
                        <span
                          className={`text-base font-black ${
                            item.tipo === "entrada"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {item.tipo === "entrada" ? "+" : "-"}{" "}
                          {formatCurrency(item.valor)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePago(item.id)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              item.status === "pago"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-emerald-500/20"
                            }`}
                          >
                            {item.status === "pago" ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Pago
                              </>
                            ) : (
                              <>
                                <Clock className="h-3.5 w-3.5" /> Pendente
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                            title="Excluir lançamento"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* SUB-ABA 2: DRE CONTÁBIL COMPLETA */}
      {subTab === "dre" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              DRE — Demonstração do Resultado do Exercício ({periodLabel})
            </CardTitle>
            <CardDescription>
              Cruzamento automático das Vendas do PDV + Fichas Técnicas (CMV/CPV) + Despesas Fixas lançadas no Financeiro.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 pr-3">Estrutura da DRE</th>
                    <th className="py-2.5 px-3 text-right">Valor (R$)</th>
                    <th className="py-2.5 pl-3 text-right">% Rec. Bruta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  <tr className="font-bold">
                    <td className="py-2.5 pr-3">(+) Receita Bruta de Vendas (PDV)</td>
                    <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(dre.receitaBrutaPdv)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">{pctDre(dre.receitaBrutaPdv)}</td>
                  </tr>
                  {dre.outrasReceitasOperacionais > 0 && (
                    <tr>
                      <td className="py-2 pr-3 pl-4 text-muted-foreground">(+) Outras Receitas Operacionais</td>
                      <td className="py-2 px-3 text-right text-emerald-600">
                        {formatCurrency(dre.outrasReceitasOperacionais)}
                      </td>
                      <td className="py-2 pl-3 text-right">{pctDre(dre.outrasReceitasOperacionais)}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="py-2 pr-3 text-rose-600 dark:text-rose-400">
                      (-) Deduções: Taxas de Pagamento &amp; Delivery
                    </td>
                    <td className="py-2 px-3 text-right text-rose-600 dark:text-rose-400">
                      -{formatCurrency(dre.taxasPagamentoEDelivery)}
                    </td>
                    <td className="py-2 pl-3 text-right">{pctDre(dre.taxasPagamentoEDelivery)}</td>
                  </tr>
                  <tr className="bg-secondary/40 font-extrabold">
                    <td className="py-2.5 pr-3">(=) Receita Líquida</td>
                    <td className="py-2.5 px-3 text-right">{formatCurrency(dre.receitaLiquida)}</td>
                    <td className="py-2.5 pl-3 text-right">{pctDre(dre.receitaLiquida)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 pl-4 text-muted-foreground">(-) CMV — Insumos das Fichas Técnicas</td>
                    <td className="py-2 px-3 text-right text-rose-600">-{formatCurrency(dre.cmvInsumos)}</td>
                    <td className="py-2 pl-3 text-right">{pctDre(dre.cmvInsumos)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 pl-4 text-muted-foreground">(-) Embalagens &amp; Adesivos</td>
                    <td className="py-2 px-3 text-right text-rose-600">-{formatCurrency(dre.custoEmbalagens)}</td>
                    <td className="py-2 pl-3 text-right">{pctDre(dre.custoEmbalagens)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 pl-4 text-muted-foreground">(-) Custo Operacional Direto (Produção)</td>
                    <td className="py-2 px-3 text-right text-rose-600">
                      -{formatCurrency(dre.custoOperacionalDireto)}
                    </td>
                    <td className="py-2 pl-3 text-right">{pctDre(dre.custoOperacionalDireto)}</td>
                  </tr>
                  <tr className="bg-secondary/40 font-extrabold">
                    <td className="py-2.5 pr-3">(=) Margem de Contribuição (Lucro Bruto)</td>
                    <td className="py-2.5 px-3 text-right text-primary">
                      {formatCurrency(dre.margemContribuicao)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">{pctDre(dre.margemContribuicao)}</td>
                  </tr>
                  <tr className="font-bold text-amber-700 dark:text-amber-400">
                    <td className="py-2.5 pr-3">(-) Despesas Fixas e Administrativas</td>
                    <td className="py-2.5 px-3 text-right">-{formatCurrency(dre.despesasFixasTotal)}</td>
                    <td className="py-2.5 pl-3 text-right">{pctDre(dre.despesasFixasTotal)}</td>
                  </tr>
                  {dre.despesasFixasPorCategoria.map((cat) => (
                    <tr key={cat.categoria} className="text-xs text-muted-foreground">
                      <td className="py-1.5 pr-3 pl-6">• {cat.categoria}</td>
                      <td className="py-1.5 px-3 text-right">-{formatCurrency(cat.valor)}</td>
                      <td className="py-1.5 pl-3 text-right">{pctDre(cat.valor)}</td>
                    </tr>
                  ))}
                  <tr
                    className={`text-base font-black ${
                      dre.lucroLiquidoReal >= 0
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    <td className="py-3 pr-3">(=) LUCRO LÍQUIDO REAL DO EXERCÍCIO</td>
                    <td className="py-3 px-3 text-right">{formatCurrency(dre.lucroLiquidoReal)}</td>
                    <td className="py-3 pl-3 text-right">{dre.margemLiquidaPct}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* SUB-ABA 3: DFC (FLUXO DE CAIXA) */}
      {subTab === "dfc" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-5 w-5 text-blue-500" />
                DFC — Demonstração do Fluxo de Caixa (Método Direto • {periodLabel})
              </CardTitle>
              <CardDescription>
                Dinheiro que efetivamente entrou e saiu do caixa/banco no período (Vendas PDV + Notas Fiscais + Lançamentos Pagos).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {/* 1. Operacional */}
              <div className="rounded-xl border border-border/80 bg-background/60 p-4 space-y-2">
                <h4 className="font-extrabold text-foreground flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-primary" />
                  1. Fluxo de Caixa das Atividades Operacionais
                </h4>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(+) Recebimentos de Vendas no PDV</span>
                  <span className="font-bold text-emerald-600">+{formatCurrency(dfc.entradasVendasPdv)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(+) Outras Entradas Operacionais Pagas</span>
                  <span className="font-bold text-emerald-600">+{formatCurrency(dfc.entradasExtrasPagas)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(-) Taxas de Maquininha / Pix / Delivery</span>
                  <span className="font-bold text-rose-600">-{formatCurrency(dfc.saidasTaxasPagamento)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(-) Compras de Insumos / Notas Fiscais</span>
                  <span className="font-bold text-rose-600">-{formatCurrency(dfc.saidasComprasNotas)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(-) Despesas Operacionais Pagas</span>
                  <span className="font-bold text-rose-600">-{formatCurrency(dfc.saidasDespesasOperacionaisPagas)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-extrabold">
                  <span>(=) Caixa Líquido Operacional</span>
                  <span className={dfc.caixaOperacionalLiquido >= 0 ? "text-emerald-600" : "text-rose-600"}>
                    {formatCurrency(dfc.caixaOperacionalLiquido)}
                  </span>
                </div>
              </div>

              {/* 2. Investimentos */}
              <div className="rounded-xl border border-border/80 bg-background/60 p-4 space-y-2">
                <h4 className="font-extrabold text-foreground flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-amber-500" />
                  2. Fluxo de Caixa de Investimentos (Equipamentos / Freezer / Reforma)
                </h4>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(+) Venda de Equipamentos / Bens</span>
                  <span className="font-bold text-emerald-600">+{formatCurrency(dfc.entradasInvestimentosPagas)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(-) Aquisição de Equipamentos / Reformas</span>
                  <span className="font-bold text-rose-600">-{formatCurrency(dfc.saidasInvestimentosPagas)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-extrabold">
                  <span>(=) Caixa Líquido de Investimentos</span>
                  <span>{formatCurrency(dfc.caixaInvestimentosLiquido)}</span>
                </div>
              </div>

              {/* 3. Financiamentos / Sócios */}
              <div className="rounded-xl border border-border/80 bg-background/60 p-4 space-y-2">
                <h4 className="font-extrabold text-foreground flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-blue-500" />
                  3. Fluxo de Caixa de Financiamento &amp; Sócios (Aportes / Pró-labore)
                </h4>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(+) Aportes de Capital / Empréstimos</span>
                  <span className="font-bold text-emerald-600">+{formatCurrency(dfc.entradasFinanciamentoPagas)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">(-) Pró-labore / Retiradas / Parcelas</span>
                  <span className="font-bold text-rose-600">-{formatCurrency(dfc.saidasFinanciamentoPagas)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-extrabold">
                  <span>(=) Caixa Líquido de Financiamentos</span>
                  <span>{formatCurrency(dfc.caixaFinanciamentoLiquido)}</span>
                </div>
              </div>

              {/* Resumo DFC */}
              <div className="rounded-2xl border-2 border-primary/40 bg-primary/5 p-4 space-y-2">
                <div className="flex justify-between font-bold">
                  <span>Variação Líquida de Caixa no Período (1 + 2 + 3)</span>
                  <span className={dfc.variacaoLiquidaCaixa >= 0 ? "text-emerald-600" : "text-rose-600"}>
                    {formatCurrency(dfc.variacaoLiquidaCaixa)}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>(+) Fundo de Troco do Caixa Aberto Atual</span>
                  <span>{formatCurrency(dfc.fundoTrocoCaixaAberto)}</span>
                </div>
                <div className="flex justify-between border-t border-primary/30 pt-2 text-base font-black text-foreground">
                  <span>(=) SALDO PROJETADO EM CAIXA</span>
                  <span className="text-primary">{formatCurrency(dfc.saldoProjetadoCaixa)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: NOVO LANÇAMENTO FINANCEIRO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border p-4">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Plus className="h-5 w-5 text-primary" />
                Novo Lançamento Financeiro
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-sm">
                {/* Tipo */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormTipo("saida")}
                    className={`rounded-xl border p-2.5 font-bold flex items-center justify-center gap-1.5 ${
                      formTipo === "saida"
                        ? "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    <TrendingDown className="h-4 w-4" /> Saída / Despesa
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormTipo("entrada")}
                    className={`rounded-xl border p-2.5 font-bold flex items-center justify-center gap-1.5 ${
                      formTipo === "entrada"
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    <TrendingUp className="h-4 w-4" /> Entrada / Receita
                  </button>
                </div>

                {/* Grupo DFC */}
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Classificação (DRE / DFC)
                  </label>
                  <select
                    value={formGrupo}
                    onChange={(e) => setFormGrupo(e.target.value as GrupoDfc)}
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="operacional">Operacional (Despesa Fixa / Receita do Dia a Dia)</option>
                    <option value="investimento">Investimento (Freezer, Equipamentos, Reforma)</option>
                    <option value="financiamento">Financiamento / Sócios (Pró-labore, Aporte, Empréstimo)</option>
                  </select>
                </div>

                {/* Categoria */}
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Categoria
                  </label>
                  <select
                    value={formCategoria}
                    onChange={(e) => setFormCategoria(e.target.value)}
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  >
                    {availableCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Descrição */}
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Descrição *
                  </label>
                  <input
                    type="text"
                    required
                    value={formDescricao}
                    onChange={(e) => setFormDescricao(e.target.value)}
                    placeholder="Ex: Conta de Energia Novembro, Guia DAS MEI, Freezer..."
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Valor (R$) *
                    </label>
                    <LocaleCurrencyInput
                      value={formValor}
                      onValueChange={(val) => setFormValor(val ?? 0)}
                      className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Vencimento / Data *
                    </label>
                    <input
                      type="date"
                      required
                      value={formVencimento}
                      onChange={(e) => setFormVencimento(e.target.value)}
                      className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Situação
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as StatusLancamento)}
                      className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="pago">Já Pago / Recebido</option>
                      <option value="pendente">Pendente (A Pagar/Receber)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Forma de Pagamento
                    </label>
                    <select
                      value={formForma}
                      onChange={(e) =>
                        setFormForma(e.target.value as LancamentoFinanceiro["forma_pagamento"])
                      }
                      className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="Pix">Pix</option>
                      <option value="Dinheiro">Dinheiro</option>
                      <option value="Cartao_Debito">Cartão de Débito</option>
                      <option value="Cartao_Credito">Cartão de Crédito</option>
                      <option value="Boleto">Boleto</option>
                      <option value="Transferencia">Transferência</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formRecorrente}
                    onChange={(e) => setFormRecorrente(e.target.checked)}
                    className="rounded border-input"
                  />
                  Despesa/receita fixa mensal (recorrente)
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border p-4 bg-card">
                <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" size="sm" className="bg-primary text-primary-foreground font-bold">
                  Salvar Lançamento
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Histórico Permanente de Entradas Pix (PagBank / Ton) no Financeiro */}
      <PixEntriesCard empresaId={empresaId} />
    </section>
  );
};
