import React, { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  TrendingUp,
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
  Landmark,
  Briefcase,
  Search,
  Download,
  FileText,
  FileCode,
  ShieldCheck,
  Calendar,
  CreditCard,
  Banknote,
  Settings2,
  Repeat,
  AlertTriangle,
} from "lucide-react";
import {
  addOrUpdateLancamento,
  CATEGORIAS_ENTRADA_EXTRA,
  CATEGORIAS_FINANCIAMENTO,
  CATEGORIAS_INVESTIMENTO,
  CATEGORIAS_SAIDA_OPERACIONAL,
  CompanyFiscalConfig,
  computeCompleteDreAndDfc,
  computeMeiSummary,
  CONTA_FINANCEIRA_LABELS,
  ContaFinanceiraTipo,
  deleteLancamentoFinanceiro,
  generateRecurringEntriesForMonth,
  GrupoDfc,
  inferContaFinanceira,
  LancamentoFinanceiro,
  loadCompanyFiscalConfig,
  loadLancamentosFinanceiros,
  saveCompanyFiscalConfig,
  StatusLancamento,
  syncLancamentosWithSupabase,
  TipoLancamento,
  toggleLancamentoPago,
} from "@/services/financeService";
import {
  downloadAccountantCsv,
  downloadAccountantPdf,
  downloadBankOfx,
  downloadMeiMonthlyReportPdf,
} from "@/lib/accountingExporter";
import { getActiveCompany } from "@/services/companyService";
import { ComputedDashboardAnalytics } from "@/lib/analytics";
import { CashShift } from "@/services/cashShiftService";
import { DateFilterRange } from "@/types/dashboard";
import { RegimeTributario } from "@/types/multiTenant";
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
  const [subTab, setSubTab] = useState<"lancamentos" | "dre" | "dfc" | "mei">("lancamentos");
  const [lancamentos, setLancamentos] = useState<LancamentoFinanceiro[]>(() =>
    loadLancamentosFinanceiros(empresaId)
  );
  const [fiscalConfig, setFiscalConfig] = useState<CompanyFiscalConfig>(() =>
    loadCompanyFiscalConfig(empresaId)
  );
  const [fiscalModalOpen, setFiscalModalOpen] = useState(false);

  // Seletor de período próprio dentro do Financeiro (Mês/Ano ou Filtro Global)
  const [periodMode, setPeriodMode] = useState<"mes" | "global">("mes");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });

  const [isSyncing, setIsSyncing] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Filtros avançados de Lançamentos
  const [filterMode, setFilterMode] = useState<"todos" | "pendentes" | "pagos" | "saidas" | "entradas">("todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("todas");
  const [accountFilter, setAccountFilter] = useState<"todas" | ContaFinanceiraTipo>("todas");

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
  const [formConta, setFormConta] = useState<ContaFinanceiraTipo>("CONTA_BANCARIA");
  const [formCpfCnpj, setFormCpfCnpj] = useState("");
  const [formPossuiNf, setFormPossuiNf] = useState(false);
  const [formRecorrente, setFormRecorrente] = useState(false);
  const [formObs, setFormObs] = useState("");

  const showToast = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 3500);
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      const res = await syncLancamentosWithSupabase(empresaId);
      setLancamentos(res.items);
      showToast(res.synced ? "Nuvem sincronizada!" : "Salvo localmente (offline)");
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    setLancamentos(loadLancamentosFinanceiros(empresaId));
    setFiscalConfig(loadCompanyFiscalConfig(empresaId));
    syncLancamentosWithSupabase(empresaId).then((res) => {
      setLancamentos(res.items);
    });
  }, [empresaId]);

  // Atualiza conta financeira sugerida quando muda a forma de pagamento
  useEffect(() => {
    setFormConta(inferContaFinanceira(formForma));
  }, [formForma]);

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

  // DateFilter efetivo para o Financeiro
  const effectiveDateFilter: DateFilterRange = useMemo(() => {
    if (periodMode === "global") return dateFilter;
    const [y, m] = selectedMonth.split("-").map(Number);
    const startDate = new Date(y, (m || 1) - 1, 1, 0, 0, 0);
    const endDate = new Date(y, m || 1, 0, 23, 59, 59);
    return {
      preset: dateFilter.preset,
      startDate,
      endDate,
      label: `${String(m).padStart(2, "0")}/${y}`,
    };
  }, [periodMode, selectedMonth, dateFilter]);

  const statements = useMemo(
    () =>
      computeCompleteDreAndDfc(
        empresaId,
        analytics,
        lancamentos,
        effectiveDateFilter,
        currentShift,
        fiscalConfig
      ),
    [empresaId, analytics, lancamentos, effectiveDateFilter, currentShift, fiscalConfig]
  );

  const meiSummary = useMemo(
    () => computeMeiSummary(empresaId, lancamentos, selectedMonth, fiscalConfig),
    [empresaId, lancamentos, selectedMonth, fiscalConfig]
  );

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    lancamentos.forEach((l) => set.add(l.categoria));
    return Array.from(set).sort();
  }, [lancamentos]);

  const filteredLancamentos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lancamentos.filter((l) => {
      if (filterMode === "pendentes" && l.status !== "pendente") return false;
      if (filterMode === "pagos" && l.status !== "pago") return false;
      if (filterMode === "saidas" && l.tipo !== "saida") return false;
      if (filterMode === "entradas" && l.tipo !== "entrada") return false;
      if (categoryFilter !== "todas" && l.categoria !== categoryFilter) return false;
      const acc = l.conta_financeira || inferContaFinanceira(l.forma_pagamento);
      if (accountFilter !== "todas" && acc !== accountFilter) return false;
      if (
        q &&
        !l.descricao.toLowerCase().includes(q) &&
        !l.categoria.toLowerCase().includes(q) &&
        !(l.observacoes || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [lancamentos, filterMode, searchQuery, categoryFilter, accountFilter]);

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
        conta_financeira: formConta,
        cpf_cnpj: formCpfCnpj.trim() || undefined,
        possui_nota_fiscal: formTipo === "entrada" ? formPossuiNf : undefined,
        recorrente: formRecorrente,
        observacoes: formObs.trim() || undefined,
      },
      empresaId
    );
    setLancamentos(loadLancamentosFinanceiros(empresaId));
    setFormDescricao("");
    setFormValor(0);
    setFormCpfCnpj("");
    setFormObs("");
    setModalOpen(false);
    showToast("Lançamento registrado!");
  };

  const handleGenerateRecurring = () => {
    const res = generateRecurringEntriesForMonth(selectedMonth, empresaId);
    setLancamentos(res.items);
    if (res.created > 0) {
      showToast(`${res.created} recorrência(s) gerada(s) para ${selectedMonth.split("-").reverse().join("/")}!`);
    } else {
      showToast("Todas as recorrências deste mês já estão lançadas (ou não há itens marcados como recorrentes).");
    }
  };

  const handleLaunchDasMei = () => {
    const { competencia, vencimento, valorPrevisto } = meiSummary.dasMesAtual;
    addOrUpdateLancamento(
      {
        tipo: "saida",
        grupo_dfc: "operacional",
        categoria: "MEI / Impostos (DAS)",
        descricao: `Guia DAS-MEI — Competência ${competencia.split("-").reverse().join("/")}`,
        valor: valorPrevisto || fiscalConfig.valor_das_mei || 76.9,
        data_vencimento: vencimento,
        status: "pendente",
        forma_pagamento: "Boleto",
        conta_financeira: "CONTA_BANCARIA",
        recorrente: true,
        observacoes: "Tributo fixo mensal MEI (vencimento dia 20)",
      },
      empresaId
    );
    setLancamentos(loadLancamentosFinanceiros(empresaId));
    showToast(`Guia DAS-MEI (${competencia.split("-").reverse().join("/")}) lançada como pendente!`);
  };

  const handleSaveFiscal = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveCompanyFiscalConfig(fiscalConfig, empresaId);
    setFiscalConfig(saved);
    setFiscalModalOpen(false);
    showToast(`Regime tributário salvo: ${saved.regime_tributario}`);
  };

  const handleTogglePago = (id: string) => {
    setLancamentos(toggleLancamentoPago(id, empresaId));
  };

  const handleDelete = (id: string) => {
    if (!window.confirm("Excluir este lançamento financeiro?")) return;
    setLancamentos(deleteLancamentoFinanceiro(id, empresaId));
  };

  const { dre, dfc } = statements;
  const periodLabel = `${effectiveDateFilter.startDate.toLocaleDateString("pt-BR")} a ${effectiveDateFilter.endDate.toLocaleDateString("pt-BR")}`;
  const pctDre = (val: number) =>
    dre.receitaBrutaTotal > 0
      ? `${((val / dre.receitaBrutaTotal) * 100).toFixed(1)}%`
      : "0,0%";

  const todayIso = new Date().toISOString().split("T")[0];
  const activeCompany = getActiveCompany();

  return (
    <section id="secao-financeiro" className="space-y-5">
      {/* Cabeçalho Financeiro */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-foreground">
                  Gestão Financeira • DRE, DFC &amp; Área MEI
                </h2>
                <Badge variant="outline" className="text-[10px] font-bold">
                  {fiscalConfig.regime_tributario === "MEI"
                    ? "Regime: MEI"
                    : fiscalConfig.regime_tributario === "SIMPLES_NACIONAL"
                    ? `Simples Nacional (${fiscalConfig.aliquota_simples_pct}%)`
                    : "Regime: Outro"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {empresaNome} — DRE por Competência (NBC TG 1000) • DFC por Caixa com separação de contas
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFiscalModalOpen(true)}
              className="gap-1.5 font-bold"
            >
              <Settings2 className="h-4 w-4 text-primary" />
              <span>Regime Fiscal</span>
            </Button>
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
              <span>Sincronizar</span>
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

        {/* Barra de Período Próprio + Fechamento Mensal do Contador */}
        <div className="flex flex-col gap-2.5 pt-3 border-t border-border/60 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-muted-foreground flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" /> Período:
            </span>
            <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
              <button
                type="button"
                onClick={() => setPeriodMode("mes")}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  periodMode === "mes"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Por Mês
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode("global")}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  periodMode === "global"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Filtro Global
              </button>
            </div>
            {periodMode === "mes" && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-bold text-foreground"
              />
            )}
            <span className="text-[11px] text-muted-foreground font-mono">
              ({periodLabel})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-muted-foreground mr-1">
              Fechamento do Contador:
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                downloadAccountantPdf(
                  empresaNome,
                  statements,
                  effectiveDateFilter,
                  fiscalConfig,
                  meiSummary
                );
                showToast("PDF Contábil (DRE + DFC + MEI) baixado!");
              }}
              className="gap-1 text-xs h-8 font-bold border-rose-500/40 text-rose-700 dark:text-rose-300"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>PDF Contábil</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                downloadAccountantCsv(
                  empresaId,
                  empresaNome,
                  lancamentos,
                  effectiveDateFilter,
                  fiscalConfig
                );
                showToast("Planilha Excel (.csv) baixada com 14 colunas!");
              }}
              className="gap-1 text-xs h-8 font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel (.csv)</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                downloadBankOfx(empresaId, empresaNome, lancamentos, effectiveDateFilter);
                showToast("Extrato bancário (.ofx) gerado apenas para Conta Bancária!");
              }}
              className="gap-1 text-xs h-8 font-bold border-blue-500/40 text-blue-700 dark:text-blue-300"
            >
              <FileCode className="h-3.5 w-3.5" />
              <span>Banco (.ofx)</span>
            </Button>
          </div>
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}
      </div>

      {/* 4 KPIs Financeiros */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground">
              Lucro Líquido (DRE Competência)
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
              Saldo Consolidado (DFC Caixa)
            </p>
            <p
              className={`mt-1 text-xl font-black ${
                dfc.saldoProjetadoCaixa >= 0
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatCurrency(dfc.saldoProjetadoCaixa)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Gaveta: <strong>{formatCurrency(dfc.saldoCaixaFisico)}</strong> • Banco:{" "}
              <strong>{formatCurrency(dfc.saldoContaBancaria)}</strong>
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground">
              Despesas Fixas &amp; Pró-labore
            </p>
            <p className="mt-1 text-xl font-black text-amber-600 dark:text-amber-400">
              {formatCurrency(dre.despesasFixasTotal)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Pró-labore: <strong>{formatCurrency(dre.proLaboreTotal)}</strong> • Cortesias:{" "}
              <strong>{formatCurrency(dre.cortesiasFidelidadeCusto)}</strong>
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
          <span>DRE (Competência)</span>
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
          <span>DFC &amp; Contas (Caixa)</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("mei")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
            subTab === "mei"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Área MEI &amp; Fiscal</span>
          {fiscalConfig.regime_tributario === "MEI" && meiSummary.nivelAlerta !== "normal" && (
            <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          )}
        </button>
      </div>

      {/* SUB-ABA 1: LANÇAMENTOS */}
      {subTab === "lancamentos" && (
        <Card>
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Contas a Pagar, Receber &amp; Despesas Fixas</CardTitle>
                <CardDescription>
                  Lançamentos alimentam a DRE pela data de vencimento/competência e a DFC somente quando marcados como Pagos.
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerateRecurring}
                className="gap-1.5 text-xs font-bold shrink-0"
              >
                <Repeat className="h-3.5 w-3.5 text-primary" />
                <span>Gerar Recorrências ({selectedMonth.split("-").reverse().join("/")})</span>
              </Button>
            </div>

            {/* Busca, Categoria, Conta e Status */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por descrição, categoria ou observação..."
                  className="w-full rounded-xl border border-input bg-background pl-8 pr-3 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
              >
                <option value="todas">Todas as categorias</option>
                {uniqueCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value as "todas" | ContaFinanceiraTipo)}
                className="rounded-xl border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
              >
                <option value="todas">Todas as contas</option>
                <option value="CAIXA_FISICO">Caixa Físico (Gaveta)</option>
                <option value="CONTA_BANCARIA">Conta Bancária (Pix/Banco)</option>
                <option value="ADQUIRENTE">Adquirente (Cartões)</option>
              </select>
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
          </CardHeader>
          <CardContent>
            {filteredLancamentos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-8 text-center space-y-2">
                <p className="text-sm font-bold text-foreground">
                  Nenhum lançamento financeiro encontrado
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Clique em <strong>+ Novo Lançamento</strong> para cadastrar despesas fixas, Pró-labore, DAS-MEI, perdas/quebras ou distribuição de lucros.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredLancamentos.map((item) => {
                  const isOverdue = item.status === "pendente" && item.data_vencimento < todayIso;
                  const conta = item.conta_financeira || inferContaFinanceira(item.forma_pagamento);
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
                            <Badge variant="outline" className="text-[10px]">
                              {CONTA_FINANCEIRA_LABELS[conta]}
                            </Badge>
                            {item.grupo_dfc !== "operacional" && (
                              <Badge variant="outline" className="uppercase text-[10px]">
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
                            Competência/Venc.:{" "}
                            <strong>{item.data_vencimento.split("-").reverse().join("/")}</strong>
                            {item.data_pagamento && (
                              <>
                                {" • "}Pago em:{" "}
                                <strong>{item.data_pagamento.split("-").reverse().join("/")}</strong>
                              </>
                            )}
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
                          {item.tipo === "entrada" ? "+" : "-"} {formatCurrency(item.valor)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePago(item.id)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              item.status === "pago"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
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
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 transition-colors"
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

      {/* SUB-ABA 2: DRE CONTÁBIL COMPLETA (NBC TG 1000 — REGIME DE COMPETÊNCIA) */}
      {subTab === "dre" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              DRE Contábil — Regime de Competência (NBC TG 1000 • {periodLabel})
            </CardTitle>
            <CardDescription>
              Taxas de maquininha e delivery são classificadas como Despesas Variáveis (nunca reduzem base de impostos). Pró-labore, DAS-MEI, Cortesias (10+1) e Perdas aparecem em linhas próprias. Distribuição de lucros não entra na DRE.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-y border-border bg-secondary/40 text-muted-foreground">
                  <th className="px-4 py-3 font-bold">Estrutura Contábil da DRE</th>
                  <th className="px-4 py-3 font-bold text-right">Valor (R$)</th>
                  <th className="px-4 py-3 font-bold text-right">% Rec. Bruta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                <tr className="bg-emerald-500/5 font-bold">
                  <td className="px-4 py-3">(+) Receita Bruta de Vendas (PDV)</td>
                  <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(dre.receitaBrutaPdv)}
                  </td>
                  <td className="px-4 py-3 text-right">{pctDre(dre.receitaBrutaPdv)}</td>
                </tr>

                {dre.outrasReceitasOperacionais > 0 && (
                  <tr>
                    <td className="px-4 py-2.5 pl-6">(+) Outras Receitas Operacionais</td>
                    <td className="px-4 py-2.5 text-right text-emerald-600">
                      {formatCurrency(dre.outrasReceitasOperacionais)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{pctDre(dre.outrasReceitasOperacionais)}</td>
                  </tr>
                )}

                {dre.estornosInformativo > 0 && (
                  <tr className="text-muted-foreground italic text-xs">
                    <td className="px-4 py-2 pl-6">
                      (i) Vendas Estornadas / Canceladas no período (já excluídas acima)
                    </td>
                    <td className="px-4 py-2 text-right">{formatCurrency(dre.estornosInformativo)}</td>
                    <td className="px-4 py-2 text-right">—</td>
                  </tr>
                )}

                <tr>
                  <td className="px-4 py-2.5 text-rose-600 dark:text-rose-400">
                    (-) Deduções da Receita Bruta{" "}
                    {fiscalConfig.regime_tributario === "SIMPLES_NACIONAL"
                      ? `(DAS Simples ${dre.aliquotaSimplesAplicada}% s/ Receita Bruta)`
                      : "(MEI: tributo fixo nas despesas)"}
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600 dark:text-rose-400">
                    - {formatCurrency(dre.impostosSobreVendas)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.impostosSobreVendas)}</td>
                </tr>

                <tr className="bg-secondary/30 font-bold">
                  <td className="px-4 py-2.5">(=) Receita Líquida</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(dre.receitaLiquida)}</td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.receitaLiquida)}</td>
                </tr>

                <tr>
                  <td className="px-4 py-2.5 pl-6 text-muted-foreground">
                    (-) CMV — Insumos das Fichas Técnicas (vendas pagas)
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600">
                    - {formatCurrency(dre.cmvInsumos)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.cmvInsumos)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 pl-6 text-muted-foreground">
                    (-) Embalagens &amp; Adesivos
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600">
                    - {formatCurrency(dre.custoEmbalagens)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.custoEmbalagens)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 pl-6 text-muted-foreground">
                    (-) Custo Operacional Direto (Produção)
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600">
                    - {formatCurrency(dre.custoOperacionalDireto)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.custoOperacionalDireto)}</td>
                </tr>

                <tr className="bg-secondary/30 font-bold">
                  <td className="px-4 py-3">(=) Lucro Bruto</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(dre.lucroBruto)}</td>
                  <td className="px-4 py-3 text-right">{pctDre(dre.lucroBruto)}</td>
                </tr>

                <tr>
                  <td className="px-4 py-2.5 text-rose-600 dark:text-rose-400">
                    (-) Despesas Variáveis Comerciais (Taxas Maquininha Ton/PagBank &amp; Delivery)
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600 dark:text-rose-400">
                    - {formatCurrency(dre.taxasPagamentoEDelivery)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.taxasPagamentoEDelivery)}</td>
                </tr>

                <tr className="bg-blue-500/5 font-bold">
                  <td className="px-4 py-3">(=) Margem de Contribuição</td>
                  <td className="px-4 py-3 text-right text-blue-700 dark:text-blue-400">
                    {formatCurrency(dre.margemContribuicao)}
                  </td>
                  <td className="px-4 py-3 text-right">{pctDre(dre.margemContribuicao)}</td>
                </tr>

                <tr className="bg-amber-500/5 font-semibold">
                  <td className="px-4 py-2.5 text-amber-800 dark:text-amber-300">
                    (-) Despesas Fixas e Administrativas (Competência)
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600">
                    - {formatCurrency(dre.despesasFixasTotal)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.despesasFixasTotal)}</td>
                </tr>

                {dre.proLaboreTotal > 0 && (
                  <tr className="text-xs">
                    <td className="px-4 py-2 pl-8 font-semibold text-foreground">
                      • Pró-labore (Remuneração dos Sócios)
                    </td>
                    <td className="px-4 py-2 text-right text-rose-500">
                      - {formatCurrency(dre.proLaboreTotal)}
                    </td>
                    <td className="px-4 py-2 text-right">{pctDre(dre.proLaboreTotal)}</td>
                  </tr>
                )}

                {dre.dasMeiFixoTotal > 0 && (
                  <tr className="text-xs">
                    <td className="px-4 py-2 pl-8 font-semibold text-foreground">
                      • DAS-MEI (Tributo Fixo Mensal)
                    </td>
                    <td className="px-4 py-2 text-right text-rose-500">
                      - {formatCurrency(dre.dasMeiFixoTotal)}
                    </td>
                    <td className="px-4 py-2 text-right">{pctDre(dre.dasMeiFixoTotal)}</td>
                  </tr>
                )}

                {dre.cortesiasFidelidadeCusto > 0 && (
                  <tr className="text-xs">
                    <td className="px-4 py-2 pl-8 font-semibold text-foreground">
                      • Bonificações / Cortesias / Fidelidade (10+1) — Custo Separado do CMV
                    </td>
                    <td className="px-4 py-2 text-right text-rose-500">
                      - {formatCurrency(dre.cortesiasFidelidadeCusto)}
                    </td>
                    <td className="px-4 py-2 text-right">{pctDre(dre.cortesiasFidelidadeCusto)}</td>
                  </tr>
                )}

                {dre.perdasQuebrasTotal > 0 && (
                  <tr className="text-xs">
                    <td className="px-4 py-2 pl-8 font-semibold text-foreground">
                      • Perdas / Quebras / Desperdício
                    </td>
                    <td className="px-4 py-2 text-right text-rose-500">
                      - {formatCurrency(dre.perdasQuebrasTotal)}
                    </td>
                    <td className="px-4 py-2 text-right">{pctDre(dre.perdasQuebrasTotal)}</td>
                  </tr>
                )}

                {dre.despesasFixasPorCategoria.map((c) => (
                  <tr key={c.categoria} className="text-xs text-muted-foreground">
                    <td className="px-4 py-2 pl-8">• {c.categoria}</td>
                    <td className="px-4 py-2 text-right text-rose-500">
                      - {formatCurrency(c.valor)}
                    </td>
                    <td className="px-4 py-2 text-right">{pctDre(c.valor)}</td>
                  </tr>
                ))}

                <tr className="bg-emerald-500/15 font-black text-sm sm:text-base">
                  <td className="px-4 py-4">(=) LUCRO LÍQUIDO DO EXERCÍCIO</td>
                  <td
                    className={`px-4 py-4 text-right ${
                      dre.lucroLiquidoReal >= 0
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {formatCurrency(dre.lucroLiquidoReal)}
                  </td>
                  <td className="px-4 py-4 text-right">{dre.margemLiquidaPct}%</td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* SUB-ABA 3: DFC & SEPARAÇÃO DE CONTAS FINANCEIRAS (REGIME DE CAIXA) */}
      {subTab === "dfc" && (
        <div className="space-y-4">
          {/* 3 Contas Financeiras Separadas (Caixa Físico vs Banco vs Adquirente) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="border-t-4 border-t-emerald-500">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                  <span>CAIXA FÍSICO (GAVETA)</span>
                  <Banknote className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-1.5 text-xl font-black text-foreground">
                  {formatCurrency(dfc.saldoCaixaFisico)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Inclui fundo de troco ({formatCurrency(dfc.fundoTrocoCaixaAberto)}) + Dinheiro
                </p>
              </CardContent>
            </Card>

            <Card className="border-t-4 border-t-blue-500">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                  <span>CONTA BANCÁRIA (PIX / BANCO)</span>
                  <Landmark className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-1.5 text-xl font-black text-foreground">
                  {formatCurrency(dfc.saldoContaBancaria)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Pix, transferências, boletos e notas fiscais pagas
                </p>
              </CardContent>
            </Card>

            <Card className="border-t-4 border-t-violet-500">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                  <span>ADQUIRENTE (CARTÕES)</span>
                  <CreditCard className="h-4 w-4 text-violet-600" />
                </div>
                <p className="mt-1.5 text-xl font-black text-foreground">
                  {formatCurrency(dfc.saldoAdquirenteAReceber)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Recebíveis Ton/PagBank/Stone (prazo D+{fiscalConfig.prazo_recebimento_credito_dias})
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                DFC — Demonstração dos Fluxos de Caixa (Método Direto • {periodLabel})
              </CardTitle>
              <CardDescription>
                Regime de Caixa: considera apenas lançamentos efetivamente pagos/recebidos. Distribuição de lucros entra exclusivamente no bloco de Financiamento &amp; Sócios.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 1. Operacional */}
              <div className="rounded-xl border border-border/80 p-4 space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-emerald-600" />
                    1. Fluxo de Caixa das Atividades Operacionais
                  </span>
                  <span
                    className={
                      dfc.caixaOperacionalLiquido >= 0 ? "text-emerald-600" : "text-rose-600"
                    }
                  >
                    {formatCurrency(dfc.caixaOperacionalLiquido)}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground pl-6">
                  <div className="flex justify-between">
                    <span>(+) Recebimentos de Vendas no PDV</span>
                    <span className="font-semibold text-emerald-600">
                      + {formatCurrency(dfc.entradasVendasPdv)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>(+) Outras Entradas Operacionais Pagas</span>
                    <span className="font-semibold text-emerald-600">
                      + {formatCurrency(dfc.entradasExtrasPagas)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Taxas de Maquininha / Delivery</span>
                    <span className="font-semibold text-rose-600">
                      - {formatCurrency(dfc.saidasTaxasPagamento)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Compras de Insumos / Notas Fiscais</span>
                    <span className="font-semibold text-rose-600">
                      - {formatCurrency(dfc.saidasComprasNotas)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Despesas Operacionais &amp; Pró-labore Pagos</span>
                    <span className="font-semibold text-rose-600">
                      - {formatCurrency(dfc.saidasDespesasOperacionaisPagas)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Investimentos */}
              <div className="rounded-xl border border-border/80 p-4 space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span>2. Fluxo de Caixa de Investimentos (Freezer / Equipamentos)</span>
                  <span
                    className={
                      dfc.caixaInvestimentosLiquido >= 0 ? "text-emerald-600" : "text-rose-600"
                    }
                  >
                    {formatCurrency(dfc.caixaInvestimentosLiquido)}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground pl-6">
                  <div className="flex justify-between">
                    <span>(+) Venda de Equipamentos / Bens</span>
                    <span>+ {formatCurrency(dfc.entradasInvestimentosPagas)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Aquisição de Equipamentos / Reformas</span>
                    <span className="text-rose-600">
                      - {formatCurrency(dfc.saidasInvestimentosPagas)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Financiamento & Sócios */}
              <div className="rounded-xl border border-border/80 p-4 space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span>3. Fluxo de Caixa de Financiamento &amp; Sócios</span>
                  <span
                    className={
                      dfc.caixaFinanciamentoLiquido >= 0 ? "text-emerald-600" : "text-rose-600"
                    }
                  >
                    {formatCurrency(dfc.caixaFinanciamentoLiquido)}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground pl-6">
                  <div className="flex justify-between">
                    <span>(+) Aportes de Capital / Empréstimos</span>
                    <span>+ {formatCurrency(dfc.entradasFinanciamentoPagas)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Distribuição de Lucros (não afeta DRE)</span>
                    <span className="text-rose-600">
                      - {formatCurrency(dfc.distribuicaoLucrosPagas)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Total Retiradas &amp; Parcelas de Empréstimo</span>
                    <span className="text-rose-600">
                      - {formatCurrency(dfc.saidasFinanciamentoPagas)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Consolidação */}
              <div className="rounded-xl border-2 border-primary/30 bg-primary/5 p-4 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">Variação Líquida de Caixa (1 + 2 + 3)</span>
                  <span className="font-bold">{formatCurrency(dfc.variacaoLiquidaCaixa)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>(+) Fundo de Troco do Caixa Aberto Atual</span>
                  <span>+ {formatCurrency(dfc.fundoTrocoCaixaAberto)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-primary/20 text-base font-black text-primary">
                  <span>(=) SALDO TOTAL CONSOLIDADO</span>
                  <span>{formatCurrency(dfc.saldoProjetadoCaixa)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* SUB-ABA 4: ÁREA MEI & OBRIGAÇÕES FISCAIS */}
      {subTab === "mei" && (
        <div className="space-y-4">
          {/* Termômetro do Teto Anual MEI */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                    Termômetro do Limite Anual MEI ({meiSummary.ano})
                  </CardTitle>
                  <CardDescription>
                    Teto anual: <strong>{formatCurrency(meiSummary.tetoAnual)}</strong> ({meiSummary.mesesAtivos}{" "}
                    meses ativos • R$ 6.750,00/mês). Alertas preventivos em 70%, 85%, 100% e 120% (desenquadramento retroativo).
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFiscalModalOpen(true)}
                  className="text-xs font-bold"
                >
                  Configurar CNPJ / Abertura
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm font-bold">
                  <span>
                    Faturamento Bruto Acumulado ({meiSummary.ano}):{" "}
                    <strong className="text-primary">
                      {formatCurrency(meiSummary.receitaBrutaAnual)}
                    </strong>
                  </span>
                  <span>{meiSummary.percentualTeto}% do teto</span>
                </div>
                <div className="h-4 w-full rounded-full bg-secondary overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      meiSummary.nivelAlerta === "critico_120" || meiSummary.nivelAlerta === "limite_100"
                        ? "bg-rose-600"
                        : meiSummary.nivelAlerta === "atencao_85"
                        ? "bg-orange-500"
                        : meiSummary.nivelAlerta === "aviso_70"
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    }`}
                    style={{ width: `${Math.min(100, meiSummary.percentualTeto)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>R$ 0</span>
                  <span>70% ({formatCurrency(meiSummary.tetoAnual * 0.7)})</span>
                  <span>85% ({formatCurrency(meiSummary.tetoAnual * 0.85)})</span>
                  <span>100% ({formatCurrency(meiSummary.tetoAnual)})</span>
                </div>
              </div>

              {meiSummary.nivelAlerta !== "normal" && (
                <div
                  className={`rounded-xl border p-3.5 text-xs font-semibold flex items-start gap-2.5 ${
                    meiSummary.nivelAlerta === "critico_120" || meiSummary.nivelAlerta === "limite_100"
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {meiSummary.nivelAlerta === "critico_120"
                      ? "ALERTA CRÍTICO (≥120% / R$ 97.200): Risco de desenquadramento retroativo a janeiro do mesmo ano! Procure imediatamente seu contador."
                      : meiSummary.nivelAlerta === "limite_100"
                      ? "LIMITE ATINGIDO (≥100%): Faturamento anual atingiu o teto do MEI — planeje a migração para Simples Nacional (ME) com seu contador."
                      : meiSummary.nivelAlerta === "atencao_85"
                      ? "ATENÇÃO (≥85%): Você já utilizou mais de 85% do teto anual MEI. Acompanhe mês a mês."
                      : "AVISO PREVENTIVO (≥70%): Você ultrapassou 70% do limite anual MEI."}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Relatório Mensal Anexo X */}
                <div className="rounded-xl border border-border p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-foreground">
                      Relatório Mensal de Receitas Brutas
                    </h4>
                    <Badge variant="outline" className="text-[10px]">
                      Anexo X • CGSN 140/2018
                    </Badge>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <div className="flex justify-between">
                      <span>Comércio/Indústria (Sem NF):</span>
                      <strong className="text-foreground">
                        {formatCurrency(meiSummary.relatorioMensal.comercioSemNf)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Comércio/Indústria (Com NF):</span>
                      <strong className="text-foreground">
                        {formatCurrency(meiSummary.relatorioMensal.comercioComNf)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Serviços (Sem NF / Com NF):</span>
                      <strong className="text-foreground">
                        {formatCurrency(
                          meiSummary.relatorioMensal.servicosSemNf +
                            meiSummary.relatorioMensal.servicosComNf
                        )}
                      </strong>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-border text-sm font-black text-primary">
                      <span>Total Mês ({meiSummary.mesReferencia.split("-").reverse().join("/")}):</span>
                      <span>{formatCurrency(meiSummary.relatorioMensal.totalMes)}</span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      downloadMeiMonthlyReportPdf(
                        empresaNome,
                        activeCompany?.responsavel || "",
                        fiscalConfig,
                        meiSummary
                      );
                      showToast("Relatório Mensal MEI (Anexo X) baixado em PDF!");
                    }}
                    className="w-full gap-1.5 font-bold"
                  >
                    <Download className="h-4 w-4" />
                    <span>Baixar Relatório Mensal MEI (PDF)</span>
                  </Button>
                </div>

                {/* Calendário DAS-MEI & DASN-SIMEI */}
                <div className="rounded-xl border border-border p-4 space-y-3">
                  <h4 className="text-sm font-bold text-foreground">
                    Obrigações MEI: DAS (Dia 20) &amp; DASN-SIMEI
                  </h4>

                  <div className="rounded-lg bg-secondary/40 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">
                        DAS-MEI ({meiSummary.dasMesAtual.competencia.split("-").reverse().join("/")})
                      </span>
                      <Badge
                        variant={
                          meiSummary.dasMesAtual.status === "pago"
                            ? "default"
                            : "outline"
                        }
                      >
                        {meiSummary.dasMesAtual.status === "pago"
                          ? "✅ Pago"
                          : meiSummary.dasMesAtual.status === "pendente"
                          ? "⏳ Pendente"
                          : "Não lançado"}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      Vencimento: <strong>{meiSummary.dasMesAtual.vencimento.split("-").reverse().join("/")}</strong> •
                      Valor: <strong>{formatCurrency(meiSummary.dasMesAtual.valorPrevisto)}</strong>
                    </p>
                    {meiSummary.dasMesAtual.status === "nao_lancado" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleLaunchDasMei}
                        className="w-full mt-1 text-xs font-bold"
                      >
                        + Lançar DAS-MEI deste mês automaticamente
                      </Button>
                    )}
                    {meiSummary.dasMesAtual.status === "pendente" &&
                      meiSummary.dasMesAtual.lancamentoId && (
                        <Button
                          size="sm"
                          onClick={() => handleTogglePago(meiSummary.dasMesAtual.lancamentoId!)}
                          className="w-full mt-1 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          ✓ Marcar DAS-MEI como Pago
                        </Button>
                      )}
                  </div>

                  <div className="rounded-lg border border-border/70 p-3 text-xs space-y-1">
                    <div className="flex justify-between font-bold text-foreground">
                      <span>DASN-SIMEI ({meiSummary.ano})</span>
                      <span className="text-primary">Prazo: 31/05/{meiSummary.ano + 1}</span>
                    </div>
                    <p className="text-muted-foreground">
                      Receita Bruta Anual pronta para declaração:{" "}
                      <strong className="text-foreground">
                        {formatCurrency(meiSummary.receitaBrutaAnual)}
                      </strong>{" "}
                      (Margem restante no teto: {formatCurrency(meiSummary.margemRestante)}).
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Histórico Permanente de Entradas Pix Capturadas */}
      <PixEntriesCard empresaId={empresaId} />

      {/* MODAL: CONFIGURAÇÃO FISCAL / REGIME TRIBUTÁRIO */}
      {fiscalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-extrabold text-foreground">
                Configuração Fiscal &amp; Regime Tributário
              </h3>
              <button
                type="button"
                onClick={() => setFiscalModalOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFiscal} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Regime Tributário da Empresa
                </label>
                <select
                  value={fiscalConfig.regime_tributario}
                  onChange={(e) =>
                    setFiscalConfig((prev) => ({
                      ...prev,
                      regime_tributario: e.target.value as RegimeTributario,
                    }))
                  }
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
                >
                  <option value="MEI">MEI (Microempreendedor Individual)</option>
                  <option value="SIMPLES_NACIONAL">Simples Nacional (ME / EPP)</option>
                  <option value="OUTRO">Outro / Pessoa Física</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  CNPJ (opcional — aparece nos relatórios do Contador e Anexo X MEI)
                </label>
                <input
                  type="text"
                  value={fiscalConfig.cnpj}
                  onChange={(e) =>
                    setFiscalConfig((prev) => ({ ...prev, cnpj: e.target.value }))
                  }
                  placeholder="00.000.000/0001-00"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              {fiscalConfig.regime_tributario === "MEI" && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-bold text-muted-foreground block mb-1">
                      Valor DAS-MEI Mensal (R$)
                    </label>
                    <LocaleCurrencyInput
                      value={fiscalConfig.valor_das_mei}
                      onValueChange={(num) =>
                        setFiscalConfig((prev) => ({ ...prev, valor_das_mei: num ?? 0 }))
                      }
                      className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-muted-foreground block mb-1">
                      Data Abertura MEI (opcional)
                    </label>
                    <input
                      type="date"
                      value={fiscalConfig.data_abertura_mei}
                      onChange={(e) =>
                        setFiscalConfig((prev) => ({
                          ...prev,
                          data_abertura_mei: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {fiscalConfig.regime_tributario === "SIMPLES_NACIONAL" && (
                <div>
                  <label className="font-bold text-muted-foreground block mb-1">
                    Alíquota Efetiva do Simples Nacional (% sobre Receita Bruta)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="35"
                    value={fiscalConfig.aliquota_simples_pct}
                    onChange={(e) =>
                      setFiscalConfig((prev) => ({
                        ...prev,
                        aliquota_simples_pct: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
                  />
                </div>
              )}

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Prazo de Recebimento Cartão de Crédito (dias — ex: D+1, D+14, D+30)
                </label>
                <input
                  type="number"
                  min="0"
                  max="90"
                  value={fiscalConfig.prazo_recebimento_credito_dias}
                  onChange={(e) =>
                    setFiscalConfig((prev) => ({
                      ...prev,
                      prazo_recebimento_credito_dias: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFiscalModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" className="font-bold">
                  Salvar Configuração
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NOVO LANÇAMENTO FINANCEIRO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-extrabold text-foreground">
                Novo Lançamento Financeiro
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormTipo("saida")}
                  className={`rounded-xl border py-2.5 font-bold transition-all ${
                    formTipo === "saida"
                      ? "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  Saída / Despesa
                </button>
                <button
                  type="button"
                  onClick={() => setFormTipo("entrada")}
                  className={`rounded-xl border py-2.5 font-bold transition-all ${
                    formTipo === "entrada"
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  Entrada / Receita
                </button>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Classificação Contábil (DRE / DFC)
                </label>
                <select
                  value={formGrupo}
                  onChange={(e) => setFormGrupo(e.target.value as GrupoDfc)}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold"
                >
                  <option value="operacional">
                    Operacional (Despesa Fixa, Pró-labore, DAS-MEI, Perdas — Entra na DRE)
                  </option>
                  <option value="investimento">
                    Investimento (Freezer, Equipamentos, Reforma — Apenas DFC)
                  </option>
                  <option value="financiamento">
                    Financiamento / Sócios (Distribuição de Lucros, Aporte — Apenas DFC)
                  </option>
                </select>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Categoria</label>
                <select
                  value={formCategoria}
                  onChange={(e) => setFormCategoria(e.target.value)}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold"
                >
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Descrição *</label>
                <input
                  type="text"
                  required
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value)}
                  placeholder="Ex: Conta de Energia, Pró-labore, DAS-MEI, Distribuição de Lucros..."
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-muted-foreground block mb-1">Valor (R$) *</label>
                  <LocaleCurrencyInput
                    value={formValor}
                    onValueChange={(num) => setFormValor(num ?? 0)}
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-muted-foreground block mb-1">
                    Competência / Vencimento *
                  </label>
                  <input
                    type="date"
                    required
                    value={formVencimento}
                    onChange={(e) => setFormVencimento(e.target.value)}
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-muted-foreground block mb-1">Situação</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as StatusLancamento)}
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                  >
                    <option value="pago">Já Pago / Recebido (entra na DFC)</option>
                    <option value="pendente">Pendente (entra só na DRE por competência)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-muted-foreground block mb-1">
                    Forma de Pagamento
                  </label>
                  <select
                    value={formForma}
                    onChange={(e) =>
                      setFormForma(e.target.value as LancamentoFinanceiro["forma_pagamento"])
                    }
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-muted-foreground block mb-1">
                    Conta Financeira (Separação Caixa vs Banco)
                  </label>
                  <select
                    value={formConta}
                    onChange={(e) => setFormConta(e.target.value as ContaFinanceiraTipo)}
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CAIXA_FISICO">Caixa Físico (Gaveta)</option>
                    <option value="CONTA_BANCARIA">Conta Bancária (Pix / Banco)</option>
                    <option value="ADQUIRENTE">Adquirente (A Receber Cartões)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-muted-foreground block mb-1">
                    CPF / CNPJ (opcional)
                  </label>
                  <input
                    type="text"
                    value={formCpfCnpj}
                    onChange={(e) => setFormCpfCnpj(e.target.value)}
                    placeholder="Para planilha do contador"
                    className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {formTipo === "entrada" && (
                <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formPossuiNf}
                    onChange={(e) => setFormPossuiNf(e.target.checked)}
                    className="rounded border-input"
                  />
                  <span>Receita com emissão de Nota Fiscal (classifica no Anexo X MEI)</span>
                </label>
              )}

              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={formRecorrente}
                  onChange={(e) => setFormRecorrente(e.target.checked)}
                  className="rounded border-input"
                />
                <span>Despesa/receita fixa mensal (recorrente — replicável em 1 clique)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" className="font-bold">
                  Salvar Lançamento
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
