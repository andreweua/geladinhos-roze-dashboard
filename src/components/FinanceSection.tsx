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
  FileText,
  FileCode,
  ShieldCheck,
  Calendar,
  CreditCard,
  Banknote,
  Repeat,
  QrCode,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  PiggyBank,
  ClipboardCheck,
  BarChart3,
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
  DasMesItem,
  deleteLancamentoFinanceiro,
  generateRecurringEntriesForMonth,
  GrupoDfc,
  inferContaFinanceira,
  isSimplesNacional,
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
import { formatCurrency } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { LocaleCurrencyInput } from "@/components/ui/LocaleInputs";
import { PixEntriesCard } from "@/components/PixEntriesCard";
import { MeiAreaPanel } from "@/components/MeiAreaPanel";
import { SalesReportsPanel } from "@/components/SalesReportsPanel";

interface FinanceSectionProps {
  empresaId: string;
  empresaNome: string;
  analytics: ComputedDashboardAnalytics;
  dateFilter: DateFilterRange;
  currentShift: CashShift | null;
  onOpenCashShift?: () => void;
}

function getYearMonthOffset(offsetMonths: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + offsetMonths);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const FinanceSection: React.FC<FinanceSectionProps> = ({
  empresaId,
  empresaNome,
  analytics,
  dateFilter,
  currentShift,
  onOpenCashShift,
}) => {
  const [subTab, setSubTab] = useState<"lancamentos" | "dre" | "dfc" | "vendas" | "pix" | "mei">("lancamentos");
  const [lancamentos, setLancamentos] = useState<LancamentoFinanceiro[]>(() =>
    loadLancamentosFinanceiros(empresaId)
  );
  const [fiscalConfig, setFiscalConfig] = useState<CompanyFiscalConfig>(() =>
    loadCompanyFiscalConfig(empresaId)
  );
  const [accountantModalOpen, setAccountantModalOpen] = useState(false);

  // Sticky Filter Bar: Este Mês | Mês Anterior | Mês/Ano | Filtro Global
  const [periodMode, setPeriodMode] = useState<"este_mes" | "mes_anterior" | "mes_custom" | "global">("este_mes");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getYearMonthOffset(0));

  const [isSyncing, setIsSyncing] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Filtros avançados de Lançamentos
  const [filterMode, setFilterMode] = useState<
    "todos" | "pendentes" | "pagos" | "vencidos" | "saidas" | "entradas"
  >("todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("todas");
  const [accountFilter, setAccountFilter] = useState<"todas" | ContaFinanceiraTipo>("todas");

  // DRE Accordion expanded sections
  const [expandedDreKeys, setExpandedDreKeys] = useState<Record<string, boolean>>({
    despesas_fixas: true,
  });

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

  const activeYearMonth = useMemo(() => {
    if (periodMode === "este_mes") return getYearMonthOffset(0);
    if (periodMode === "mes_anterior") return getYearMonthOffset(-1);
    return selectedMonth;
  }, [periodMode, selectedMonth]);

  const effectiveDateFilter: DateFilterRange = useMemo(() => {
    if (periodMode === "global") return dateFilter;
    const [y, m] = activeYearMonth.split("-").map(Number);
    const startDate = new Date(y, (m || 1) - 1, 1, 0, 0, 0);
    const endDate = new Date(y, m || 1, 0, 23, 59, 59);
    return {
      preset: dateFilter.preset,
      startDate,
      endDate,
      label: `${String(m).padStart(2, "0")}/${y}`,
    };
  }, [periodMode, activeYearMonth, dateFilter]);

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
    () => computeMeiSummary(empresaId, lancamentos, activeYearMonth, fiscalConfig),
    [empresaId, lancamentos, activeYearMonth, fiscalConfig]
  );

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    lancamentos.forEach((l) => set.add(l.categoria));
    return Array.from(set).sort();
  }, [lancamentos]);

  const todayIso = new Date().toISOString().split("T")[0];

  const filteredLancamentos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lancamentos.filter((l) => {
      if (filterMode === "pendentes" && l.status !== "pendente") return false;
      if (filterMode === "pagos" && l.status !== "pago") return false;
      if (filterMode === "vencidos" && !(l.status === "pendente" && l.data_vencimento < todayIso)) {
        return false;
      }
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
  }, [lancamentos, filterMode, searchQuery, categoryFilter, accountFilter, todayIso]);

  // Lançamentos no período da DRE (para expandir no Accordion!)
  const periodStartYmd = `${effectiveDateFilter.startDate.getFullYear()}-${String(
    effectiveDateFilter.startDate.getMonth() + 1
  ).padStart(2, "0")}-${String(effectiveDateFilter.startDate.getDate()).padStart(2, "0")}`;
  const periodEndYmd = `${effectiveDateFilter.endDate.getFullYear()}-${String(
    effectiveDateFilter.endDate.getMonth() + 1
  ).padStart(2, "0")}-${String(effectiveDateFilter.endDate.getDate()).padStart(2, "0")}`;

  const lancsDrePeriodo = useMemo(
    () =>
      lancamentos.filter(
        (l) => l.data_vencimento >= periodStartYmd && l.data_vencimento <= periodEndYmd
      ),
    [lancamentos, periodStartYmd, periodEndYmd]
  );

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
    const res = generateRecurringEntriesForMonth(activeYearMonth, empresaId);
    setLancamentos(res.items);
    if (res.created > 0) {
      showToast(`${res.created} recorrência(s) gerada(s) para ${activeYearMonth.split("-").reverse().join("/")}!`);
    } else {
      showToast("Todas as recorrências deste mês já estão lançadas.");
    }
  };

  const handleRegisterDasPayment = (item: DasMesItem, customValue?: number) => {
    if (item.lancamentoId) {
      setLancamentos(toggleLancamentoPago(item.lancamentoId, empresaId));
      showToast(`DAS-MEI ${item.labelCurto}/${meiSummary.ano} marcado como Pago na DFC!`);
      return;
    }
    addOrUpdateLancamento(
      {
        tipo: "saida",
        grupo_dfc: "operacional",
        categoria: "MEI / Impostos (DAS)",
        descricao: `Guia DAS-MEI — Competência ${item.competencia.split("-").reverse().join("/")}`,
        valor: customValue ?? item.valor ?? fiscalConfig.valor_das_mei ?? 76.9,
        data_vencimento: item.vencimento,
        data_pagamento: todayIso,
        status: "pago",
        forma_pagamento: "Boleto",
        conta_financeira: "CONTA_BANCARIA",
        recorrente: true,
        observacoes: "Pagamento DAS-MEI registrado pela Área MEI",
      },
      empresaId
    );
    setLancamentos(loadLancamentosFinanceiros(empresaId));
    showToast(`Pagamento do DAS-MEI (${item.labelCurto}/${meiSummary.ano}) registrado e baixado na DFC!`);
  };

  const handleUndoDasPayment = (item: DasMesItem) => {
    if (!item.lancamentoId) return;
    if (
      !window.confirm(
        `Desfazer o pagamento do DAS-MEI (${item.labelCurto}/${meiSummary.ano})? Ele voltará para Pendente e sairá da DFC.`
      )
    ) {
      return;
    }
    setLancamentos(toggleLancamentoPago(item.lancamentoId, empresaId));
    showToast(`Pagamento do DAS-MEI (${item.labelCurto}/${meiSummary.ano}) desfeito!`);
  };

  const handleEditDasValue = (item: DasMesItem, newValue: number) => {
    const existing = item.lancamentoId
      ? lancamentos.find((l) => l.id === item.lancamentoId)
      : undefined;

    addOrUpdateLancamento(
      {
        id: existing?.id,
        tipo: "saida",
        grupo_dfc: "operacional",
        categoria: "MEI / Impostos (DAS)",
        descricao:
          existing?.descricao ||
          `Guia DAS-MEI — Competência ${item.competencia.split("-").reverse().join("/")}`,
        valor: newValue,
        data_vencimento: existing?.data_vencimento || item.vencimento,
        data_pagamento: existing?.data_pagamento,
        status: existing?.status || "pendente",
        forma_pagamento: existing?.forma_pagamento || "Boleto",
        conta_financeira: existing?.conta_financeira || "CONTA_BANCARIA",
        recorrente: true,
        observacoes: existing?.observacoes || "Valor DAS-MEI ajustado na Área MEI",
      },
      empresaId
    );
    setLancamentos(loadLancamentosFinanceiros(empresaId));
    showToast(`Valor do DAS-MEI (${item.labelCurto}/${meiSummary.ano}) atualizado para ${formatCurrency(newValue)}!`);
  };

  const handleSaveFiscal = (next: CompanyFiscalConfig) => {
    const saved = saveCompanyFiscalConfig(next, empresaId);
    setFiscalConfig(saved);
  };

  const handleTogglePago = (id: string) => {
    setLancamentos(toggleLancamentoPago(id, empresaId));
  };

  const handleDelete = (id: string) => {
    if (!window.confirm("Excluir este lançamento financeiro?")) return;
    setLancamentos(deleteLancamentoFinanceiro(id, empresaId));
  };

  const toggleDreExpand = (key: string) => {
    setExpandedDreKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const { dre, dfc } = statements;
  const periodLabel = `${effectiveDateFilter.startDate.toLocaleDateString("pt-BR")} a ${effectiveDateFilter.endDate.toLocaleDateString("pt-BR")}`;
  const pctDre = (val: number) =>
    dre.receitaBrutaTotal > 0
      ? `${((val / dre.receitaBrutaTotal) * 100).toFixed(1)}%`
      : "0,0%";

  const activeCompany = getActiveCompany();

  // Provisão / Reserva Gerencial sugerida (baseada no lucro do período)
  const lucroPositivo = Math.max(0, dre.lucroLiquidoReal);
  const provisaoImpostos =
    fiscalConfig.regime_tributario === "MEI"
      ? fiscalConfig.valor_das_mei
      : dre.impostosSobreVendas;
  const provisaoEmergencia = Number((lucroPositivo * 0.2).toFixed(2));
  const provisaoProLabore = Number((lucroPositivo * 0.5).toFixed(2));

  // Checklist de Fechamento Mensal (3 passos)
  const hasPendingBillsInMonth = lancsDrePeriodo.some(
    (l) => l.tipo === "saida" && l.status === "pendente"
  );

  return (
    <section id="secao-financeiro" className="space-y-5">
      {/* STICKY FILTER BAR & CABEÇALHO FINANCEIRO */}
      <div className="sticky top-2 z-20 flex flex-col gap-3 rounded-2xl border border-border/90 bg-card/95 backdrop-blur-md p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-foreground">
                  Gestão Financeira • DRE, DFC &amp; Meu MEI
                </h2>
                <Badge variant="outline" className="text-[10px] font-bold">
                  {fiscalConfig.regime_tributario === "MEI"
                    ? "MEI"
                    : isSimplesNacional(fiscalConfig.regime_tributario)
                    ? `Simples Nacional (${fiscalConfig.aliquota_simples_pct}%)`
                    : "Outro"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {empresaNome} — DRE Competência (NBC TG 1000) • DFC Caixa • Período: {periodLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenCashShift && (
              <Button variant="outline" size="sm" onClick={onOpenCashShift} className="gap-1.5 font-bold">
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
              variant="outline"
              size="sm"
              onClick={() => setAccountantModalOpen(true)}
              className="gap-1.5 font-bold border-primary/40 text-primary bg-primary/5 hover:bg-primary/15"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Modo Contador / Exportar</span>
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

        {/* Seletor Rápido de Período independente da Visão Geral */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-muted-foreground flex items-center gap-1 mr-1">
              <Calendar className="h-3.5 w-3.5" /> Período:
            </span>
            {(
              [
                ["este_mes", "Este Mês"],
                ["mes_anterior", "Mês Anterior"],
                ["mes_custom", "Escolher Mês"],
                ["global", "Filtro Global"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriodMode(key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  periodMode === key
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
            {periodMode === "mes_custom" && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-bold text-foreground"
              />
            )}
          </div>

          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
            Lucro Líquido DRE: {formatCurrency(dre.lucroLiquidoReal)} ({dre.margemLiquidaPct}%)
          </span>
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}
      </div>

      {/* 4 CARDS DE KPIs RÁPIDOS (SEÇÃO 7.1) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-muted-foreground">
              <span>Saldo em Gaveta (Dinheiro)</span>
              <Banknote className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-xl font-black text-emerald-600 dark:text-emerald-400">
              {formatCurrency(dfc.saldoCaixaFisico)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Fundo de troco: <strong>{formatCurrency(dfc.fundoTrocoCaixaAberto)}</strong>
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-blue-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-muted-foreground">
              <span>Saldo em Banco / Pix</span>
              <Landmark className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-1 text-xl font-black text-blue-600 dark:text-blue-400">
              {formatCurrency(dfc.saldoContaBancaria)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Total consolidado: <strong>{formatCurrency(dfc.saldoProjetadoCaixa)}</strong>
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-rose-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-muted-foreground">
              <span>A Pagar (Próx. 7 dias)</span>
              <Clock className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-1 text-xl font-black text-rose-600 dark:text-rose-400">
              {formatCurrency(dfc.contasPagarProximos7Dias)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Total pendente: <strong>{formatCurrency(dfc.contasPagarPendentes)}</strong>
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-violet-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-muted-foreground">
              <span>A Receber / Cartões Futuros</span>
              <CreditCard className="h-4 w-4 text-violet-600" />
            </div>
            <p className="mt-1 text-xl font-black text-violet-600 dark:text-violet-400">
              {formatCurrency(dfc.saldoAdquirenteAReceber + dfc.contasReceberPendentes)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Cartões: <strong>{formatCurrency(dfc.saldoAdquirenteAReceber)}</strong> • Outros:{" "}
              <strong>{formatCurrency(dfc.contasReceberPendentes)}</strong>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 5 SUB-ABAS DEDICADAS (INCLUINDO ABA ENTRADAS PIX E ABA MEU MEI & API OFICIAL) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/80 bg-card p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setSubTab("lancamentos")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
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
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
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
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
            subTab === "dfc"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          <span>DFC &amp; Recebíveis</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("vendas")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
            subTab === "vendas"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Relatórios de Vendas</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("pix")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
            subTab === "pix"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>Entradas Pix (PagBank / Ton)</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("mei")}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
            subTab === "mei"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Meu MEI &amp; API Oficial</span>
          {fiscalConfig.regime_tributario === "MEI" && meiSummary.nivelAlerta !== "normal" && (
            <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          )}
        </button>
      </div>

      {/* SUB-ABA 1: LANÇAMENTOS + PROVISÃO GERENCIAL + CHECKLIST FECHAMENTO */}
      {subTab === "lancamentos" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {/* Provisão / Reserva Gerencial */}
            <Card className="border-emerald-500/25 bg-emerald-500/5">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  <PiggyBank className="h-4 w-4" />
                  <span>Provisão &amp; Reserva Gerencial Sugerida ({activeYearMonth.split("-").reverse().join("/")})</span>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Base: Lucro Líquido DRE de <strong>{formatCurrency(lucroPositivo)}</strong> → 20% Reserva + 50% Pró-labore + 30% Capital de Giro (DAS é o valor fixo mensal configurado).
                </p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-card border border-border/70 p-2">
                    <span className="text-[10px] text-muted-foreground block">DAS / Impostos</span>
                    <strong className="text-foreground">{formatCurrency(provisaoImpostos)}</strong>
                  </div>
                  <div className="rounded-lg bg-card border border-border/70 p-2">
                    <span className="text-[10px] text-muted-foreground block">Reserva (20%)</span>
                    <strong className="text-emerald-600">{formatCurrency(provisaoEmergencia)}</strong>
                  </div>
                  <div className="rounded-lg bg-card border border-border/70 p-2">
                    <span className="text-[10px] text-muted-foreground block">Pró-labore (50%)</span>
                    <strong className="text-primary">{formatCurrency(provisaoProLabore)}</strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Checklist de Fechamento Mensal (3 passos) */}
            <Card className="border-primary/25 bg-primary/5">
              <CardContent className="p-4 space-y-1.5 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-primary">
                  <ClipboardCheck className="h-4 w-4" />
                  <span>Checklist de Fechamento Mensal (3 Passos)</span>
                </div>
                <div className="space-y-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSubTab("pix")}
                    className="flex items-center gap-2 text-left hover:underline text-foreground"
                  >
                    <span className="font-bold text-primary">1.</span> Conferir se todas as vendas/Pix pendentes foram conciliadas na aba <strong>Entradas Pix</strong>
                  </button>
                  <div className="flex items-center gap-2 text-foreground">
                    <span className="font-bold text-primary">2.</span>
                    <span>
                      Dar baixa nas contas fixas pagas do mês{" "}
                      {hasPendingBillsInMonth ? (
                        <Badge variant="outline" className="text-[9px] text-amber-600 border-amber-500/40">
                          Há pendências
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[9px] text-emerald-600 border-emerald-500/40">
                          Tudo em dia ✓
                        </Badge>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAccountantModalOpen(true)}
                    className="flex items-center gap-2 text-left hover:underline text-foreground"
                  >
                    <span className="font-bold text-primary">3.</span> Baixar o <strong>Pacote do Contador (PDF + CSV + OFX)</strong> e o <strong>Relatório Mensal MEI</strong>
                  </button>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Contas a Pagar, Receber &amp; Despesas Fixas</CardTitle>
                  <CardDescription>
                    Toque em <strong>Dar Baixa</strong> em 1 clique quando pagar/receber — atualiza a DFC automaticamente.
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateRecurring}
                  className="gap-1.5 text-xs font-bold shrink-0"
                >
                  <Repeat className="h-3.5 w-3.5 text-primary" />
                  <span>Gerar Recorrências ({activeYearMonth.split("-").reverse().join("/")})</span>
                </Button>
              </div>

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
                {(["todos", "pendentes", "vencidos", "pagos", "saidas", "entradas"] as const).map((f) => (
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
                  <p className="text-sm font-bold text-foreground">Nenhum lançamento financeiro encontrado</p>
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
                              <span className="font-bold text-sm text-foreground flex items-center gap-1">
                                {item.recorrente && (
                                  <span title="Despesa/Receita Fixa Mensal Recorrente" className="text-primary">
                                    ↻
                                  </span>
                                )}
                                {item.descricao}
                              </span>
                              <Badge variant="secondary">{item.categoria}</Badge>
                              <Badge variant="outline" className="text-[10px]">
                                {CONTA_FINANCEIRA_LABELS[conta]}
                              </Badge>
                              {isOverdue && (
                                <Badge variant="destructive" className="gap-1">
                                  <AlertCircle className="h-3 w-3" /> Vencida
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Venc.: <strong>{item.data_vencimento.split("-").reverse().join("/")}</strong>
                              {item.data_pagamento && (
                                <>
                                  {" • "}Pago em:{" "}
                                  <strong>{item.data_pagamento.split("-").reverse().join("/")}</strong>
                                </>
                              )}
                              {" • "}Forma: <strong>{item.forma_pagamento.replace("_", " ")}</strong>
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
                                  : "bg-amber-500/20 text-amber-800 dark:text-amber-300 hover:bg-emerald-500/20 hover:text-emerald-700"
                              }`}
                            >
                              {item.status === "pago" ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Pago
                                </>
                              ) : (
                                <>
                                  <Clock className="h-3.5 w-3.5" /> Dar Baixa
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
        </div>
      )}

      {/* SUB-ABA 2: DRE EXPANSÍVEL (ACCORDION + TOOLTIPS NBC TG 1000) */}
      {subTab === "dre" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              DRE Contábil Expansível — Regime de Competência (NBC TG 1000 • {periodLabel})
            </CardTitle>
            <CardDescription>
              Clique nas linhas expansíveis para ver o detalhamento dos lançamentos e passe o mouse no ícone (?) para explicação contábil simples.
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
                  <td className="px-4 py-3 flex items-center gap-1.5">
                    <span>(+) Receita Bruta de Vendas (PDV)</span>
                    <span title="Valor total bruto vendido aos clientes pela data da venda, sem descontar taxas de cartão ou delivery.">
                      <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(dre.receitaBrutaPdv)}
                  </td>
                  <td className="px-4 py-3 text-right">{pctDre(dre.receitaBrutaPdv)}</td>
                </tr>

                {dre.outrasReceitasOperacionais > 0 && (
                  <tr>
                    <td className="px-4 py-2.5 pl-7">(+) Outras Receitas Operacionais</td>
                    <td className="px-4 py-2.5 text-right text-emerald-600">
                      {formatCurrency(dre.outrasReceitasOperacionais)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{pctDre(dre.outrasReceitasOperacionais)}</td>
                  </tr>
                )}

                <tr>
                  <td className="px-4 py-2.5 text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <span>
                      (-) Deduções da Receita Bruta{" "}
                      {isSimplesNacional(fiscalConfig.regime_tributario)
                        ? `(DAS Simples ${dre.aliquotaSimplesAplicada}% s/ Receita Bruta)`
                        : "(MEI: tributo fixo nas despesas)"}
                    </span>
                    <span title="Impostos incidem sobre a Receita Bruta (taxas de maquininha/delivery NÃO reduzem a base de cálculo).">
                      <HelpCircle className="h-3.5 w-3.5 opacity-70" />
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600 dark:text-rose-400">
                    - {formatCurrency(dre.impostosSobreVendas)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.impostosSobreVendas)}</td>
                </tr>

                <tr className="bg-secondary/35 font-bold">
                  <td className="px-4 py-2.5">(=) Receita Líquida</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(dre.receitaLiquida)}</td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.receitaLiquida)}</td>
                </tr>

                {/* Accordion CMV / CPV */}
                <tr
                  onClick={() => toggleDreExpand("cmv")}
                  className="cursor-pointer hover:bg-secondary/30 transition-colors"
                >
                  <td className="px-4 py-2.5 font-semibold flex items-center gap-1.5">
                    {expandedDreKeys.cmv ? (
                      <ChevronDown className="h-4 w-4 text-primary" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span>(-) CMV / CPV (Custo dos Produtos Vendidos)</span>
                    <span title="Soma de insumos das fichas técnicas, embalagens e custo direto de produção das unidades vendidas.">
                      <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600 font-semibold">
                    - {formatCurrency(dre.cpvTotal)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.cpvTotal)}</td>
                </tr>

                {expandedDreKeys.cmv && (
                  <>
                    <tr className="text-xs text-muted-foreground bg-secondary/10">
                      <td className="px-4 py-2 pl-10">• Insumos das Fichas Técnicas (vendas pagas)</td>
                      <td className="px-4 py-2 text-right">- {formatCurrency(dre.cmvInsumos)}</td>
                      <td className="px-4 py-2 text-right">{pctDre(dre.cmvInsumos)}</td>
                    </tr>
                    <tr className="text-xs text-muted-foreground bg-secondary/10">
                      <td className="px-4 py-2 pl-10">• Embalagens &amp; Adesivos</td>
                      <td className="px-4 py-2 text-right">- {formatCurrency(dre.custoEmbalagens)}</td>
                      <td className="px-4 py-2 text-right">{pctDre(dre.custoEmbalagens)}</td>
                    </tr>
                    <tr className="text-xs text-muted-foreground bg-secondary/10">
                      <td className="px-4 py-2 pl-10">• Custo Operacional Direto (Produção)</td>
                      <td className="px-4 py-2 text-right">- {formatCurrency(dre.custoOperacionalDireto)}</td>
                      <td className="px-4 py-2 text-right">{pctDre(dre.custoOperacionalDireto)}</td>
                    </tr>
                  </>
                )}

                <tr className="bg-secondary/35 font-bold">
                  <td className="px-4 py-3">(=) Lucro Bruto</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(dre.lucroBruto)}</td>
                  <td className="px-4 py-3 text-right">{pctDre(dre.lucroBruto)}</td>
                </tr>

                <tr>
                  <td className="px-4 py-2.5 text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <span>(-) Despesas Variáveis Comerciais (Taxas Maquininha &amp; Delivery)</span>
                    <span title="Taxas de Ton, PagBank, Stone e iFood ficam abaixo do Lucro Bruto para compor a Margem de Contribuição.">
                      <HelpCircle className="h-3.5 w-3.5 opacity-70" />
                    </span>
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

                {/* Accordion Despesas Fixas e Administrativas */}
                <tr
                  onClick={() => toggleDreExpand("despesas_fixas")}
                  className="cursor-pointer bg-amber-500/5 hover:bg-amber-500/10 font-semibold transition-colors"
                >
                  <td className="px-4 py-2.5 text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    {expandedDreKeys.despesas_fixas ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                    <span>(-) Despesas Fixas e Administrativas (Competência)</span>
                    <span title="Inclui aluguel, energia, Pró-labore, DAS-MEI, Cortesias (10+1) e Perdas. Distribuição de lucros NÃO entra aqui.">
                      <HelpCircle className="h-3.5 w-3.5 opacity-70" />
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-600">
                    - {formatCurrency(dre.despesasFixasTotal)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{pctDre(dre.despesasFixasTotal)}</td>
                </tr>

                {expandedDreKeys.despesas_fixas && (
                  <>
                    {dre.proLaboreTotal > 0 && (
                      <tr className="text-xs bg-secondary/10">
                        <td className="px-4 py-2 pl-10 font-semibold text-foreground">
                          • Pró-labore (Remuneração dos Sócios)
                        </td>
                        <td className="px-4 py-2 text-right text-rose-500">
                          - {formatCurrency(dre.proLaboreTotal)}
                        </td>
                        <td className="px-4 py-2 text-right">{pctDre(dre.proLaboreTotal)}</td>
                      </tr>
                    )}
                    {dre.dasMeiFixoTotal > 0 && (
                      <tr className="text-xs bg-secondary/10">
                        <td className="px-4 py-2 pl-10 font-semibold text-foreground">
                          • DAS-MEI (Tributo Fixo Mensal)
                        </td>
                        <td className="px-4 py-2 text-right text-rose-500">
                          - {formatCurrency(dre.dasMeiFixoTotal)}
                        </td>
                        <td className="px-4 py-2 text-right">{pctDre(dre.dasMeiFixoTotal)}</td>
                      </tr>
                    )}
                    {dre.cortesiasFidelidadeCusto > 0 && (
                      <tr className="text-xs bg-secondary/10">
                        <td className="px-4 py-2 pl-10 font-semibold text-foreground">
                          • Bonificações / Cortesias / Fidelidade (10+1)
                        </td>
                        <td className="px-4 py-2 text-right text-rose-500">
                          - {formatCurrency(dre.cortesiasFidelidadeCusto)}
                        </td>
                        <td className="px-4 py-2 text-right">{pctDre(dre.cortesiasFidelidadeCusto)}</td>
                      </tr>
                    )}
                    {dre.perdasQuebrasTotal > 0 && (
                      <tr className="text-xs bg-secondary/10">
                        <td className="px-4 py-2 pl-10 font-semibold text-foreground">
                          • Perdas / Quebras / Desperdício
                        </td>
                        <td className="px-4 py-2 text-right text-rose-500">
                          - {formatCurrency(dre.perdasQuebrasTotal)}
                        </td>
                        <td className="px-4 py-2 text-right">{pctDre(dre.perdasQuebrasTotal)}</td>
                      </tr>
                    )}
                    {dre.despesasFixasPorCategoria.map((c) => {
                      const itemsCat = lancsDrePeriodo.filter(
                        (l) => l.tipo === "saida" && l.categoria === c.categoria
                      );
                      return (
                        <React.Fragment key={c.categoria}>
                          <tr
                            onClick={() => toggleDreExpand(`cat-${c.categoria}`)}
                            className="cursor-pointer text-xs text-muted-foreground hover:bg-secondary/20"
                          >
                            <td className="px-4 py-2 pl-10 flex items-center gap-1">
                              {expandedDreKeys[`cat-${c.categoria}`] ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                              <span>
                                {c.categoria} ({itemsCat.length})
                              </span>
                            </td>
                            <td className="px-4 py-2 text-right text-rose-500">
                              - {formatCurrency(c.valor)}
                            </td>
                            <td className="px-4 py-2 text-right">{pctDre(c.valor)}</td>
                          </tr>
                          {expandedDreKeys[`cat-${c.categoria}`] &&
                            itemsCat.map((it) => (
                              <tr key={it.id} className="text-[11px] text-muted-foreground bg-background/80">
                                <td className="px-4 py-1.5 pl-16">
                                  ↳ {it.descricao} ({it.data_vencimento.split("-").reverse().join("/")} •{" "}
                                  {it.status === "pago" ? "Pago" : "Pendente"})
                                </td>
                                <td className="px-4 py-1.5 text-right">- {formatCurrency(it.valor)}</td>
                                <td className="px-4 py-1.5 text-right">—</td>
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })}
                  </>
                )}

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

      {/* SUB-ABA 3: DFC & AGENDA DE RECEBÍVEIS (CARTÕES) */}
      {subTab === "dfc" && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                DFC — Demonstração dos Fluxos de Caixa (Método Direto • {periodLabel})
              </CardTitle>
              <CardDescription>
                Regime de Caixa: considera apenas lançamentos pagos/recebidos. Distribuição de lucros entra exclusivamente no bloco 3.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-border/80 p-4 space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-emerald-600" />
                    1. Fluxo de Caixa das Atividades Operacionais
                  </span>
                  <span className={dfc.caixaOperacionalLiquido >= 0 ? "text-emerald-600" : "text-rose-600"}>
                    {formatCurrency(dfc.caixaOperacionalLiquido)}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground pl-6">
                  <div className="flex justify-between">
                    <span>(+) Recebimentos de Vendas no PDV</span>
                    <span className="font-semibold text-emerald-600">+ {formatCurrency(dfc.entradasVendasPdv)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>(+) Outras Entradas Operacionais Pagas</span>
                    <span className="font-semibold text-emerald-600">+ {formatCurrency(dfc.entradasExtrasPagas)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Taxas de Maquininha / Delivery</span>
                    <span className="font-semibold text-rose-600">- {formatCurrency(dfc.saidasTaxasPagamento)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Compras de Insumos / Notas Fiscais</span>
                    <span className="font-semibold text-rose-600">- {formatCurrency(dfc.saidasComprasNotas)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Despesas Operacionais &amp; Pró-labore Pagos</span>
                    <span className="font-semibold text-rose-600">
                      - {formatCurrency(dfc.saidasDespesasOperacionaisPagas)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border/80 p-4 space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span>2. Fluxo de Caixa de Investimentos (Freezer / Equipamentos)</span>
                  <span className={dfc.caixaInvestimentosLiquido >= 0 ? "text-emerald-600" : "text-rose-600"}>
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
                    <span className="text-rose-600">- {formatCurrency(dfc.saidasInvestimentosPagas)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border/80 p-4 space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span>3. Fluxo de Caixa de Financiamento &amp; Sócios</span>
                  <span className={dfc.caixaFinanciamentoLiquido >= 0 ? "text-emerald-600" : "text-rose-600"}>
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
                    <span className="text-rose-600">- {formatCurrency(dfc.distribuicaoLucrosPagas)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>(-) Total Retiradas &amp; Parcelas de Empréstimo</span>
                    <span className="text-rose-600">- {formatCurrency(dfc.saidasFinanciamentoPagas)}</span>
                  </div>
                </div>
              </div>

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

          {/* Agenda de Recebíveis de Cartões (D+1 / D+14 / D+30) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-violet-600" />
                Agenda de Recebíveis — Maquininhas / Cartões ({dfc.agendaRecebiveisCartao.length})
              </CardTitle>
              <CardDescription>
                Previsão de liquidação na conta bancária conforme prazo configurado (D+1 Débito / D+
                {fiscalConfig.prazo_recebimento_credito_dias} Crédito).
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {dfc.agendaRecebiveisCartao.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">
                  Nenhuma venda no cartão de crédito ou débito registrada neste período.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-y border-border bg-secondary/40 text-muted-foreground">
                      <th className="px-4 py-2.5 font-bold">Data Venda</th>
                      <th className="px-4 py-2.5 font-bold">Previsão Repasse</th>
                      <th className="px-4 py-2.5 font-bold">Cliente / Modalidade</th>
                      <th className="px-4 py-2.5 font-bold text-right">Bruto</th>
                      <th className="px-4 py-2.5 font-bold text-right">Taxa Est.</th>
                      <th className="px-4 py-2.5 font-bold text-right">Líquido</th>
                      <th className="px-4 py-2.5 font-bold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {dfc.agendaRecebiveisCartao.map((r) => (
                      <tr key={r.vendaId}>
                        <td className="px-4 py-2 font-mono">{r.dataVenda.split("-").reverse().join("/")}</td>
                        <td className="px-4 py-2 font-mono font-bold">
                          {r.dataPrevistaLiquidacao.split("-").reverse().join("/")}
                        </td>
                        <td className="px-4 py-2">
                          {r.cliente} • <span className="text-muted-foreground">{r.forma}</span>
                        </td>
                        <td className="px-4 py-2 text-right">{formatCurrency(r.valorBruto)}</td>
                        <td className="px-4 py-2 text-right text-rose-500">
                          - {formatCurrency(r.taxaEstimada)}
                        </td>
                        <td className="px-4 py-2 text-right font-bold text-emerald-600">
                          {formatCurrency(r.valorLiquido)}
                        </td>
                        <td className="px-4 py-2 text-center">
                          <Badge variant={r.liquidado ? "default" : "outline"} className="text-[10px]">
                            {r.liquidado ? "Liquidado" : "A Receber"}
                          </Badge>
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

      {/* SUB-ABA 4: RELATÓRIOS DE VENDAS (MENSAL + DETALHADO) */}
      {subTab === "vendas" && (
        <SalesReportsPanel
          empresaId={empresaId}
          empresaNome={empresaNome}
          defaultYearMonth={activeYearMonth}
          periodStartYmd={periodStartYmd}
          periodEndYmd={periodEndYmd}
          periodLabel={periodLabel}
          onToast={showToast}
        />
      )}

      {/* SUB-ABA 5: ENTRADAS PIX CAPTURADAS (PAGBANK / TON) */}
      {subTab === "pix" && <PixEntriesCard empresaId={empresaId} />}

      {/* SUB-ABA 6: MEU MEI & API OFICIAL (BLOCOS A–E) */}
      {subTab === "mei" && (
        <MeiAreaPanel
          empresaNome={empresaNome}
          responsavel={activeCompany?.responsavel || ""}
          fiscalConfig={fiscalConfig}
          meiSummary={meiSummary}
          onSaveFiscalConfig={handleSaveFiscal}
          onRegisterDasPayment={handleRegisterDasPayment}
          onUndoDasPayment={handleUndoDasPayment}
          onEditDasValue={handleEditDasValue}
          onToast={showToast}
        />
      )}

      {/* MODAL: MODO CONTADOR / EXPORTAR FECHAMENTO MENSAL */}
      {accountantModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  Fechamento Mensal do Contador
                </h3>
                <p className="text-xs text-muted-foreground">
                  Período selecionado: <strong>{periodLabel}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccountantModalOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <Button
                variant="outline"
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
                className="w-full justify-start gap-2.5 h-11 font-bold border-rose-500/40 text-rose-700 dark:text-rose-300"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>1. Baixar PDF Contábil (DRE Competência + DFC Caixa + MEI)</span>
              </Button>

              <Button
                variant="outline"
                onClick={() => {
                  downloadAccountantCsv(
                    empresaId,
                    empresaNome,
                    lancamentos,
                    effectiveDateFilter,
                    fiscalConfig
                  );
                  showToast("Planilha Excel (.csv) com 14 colunas baixada!");
                }}
                className="w-full justify-start gap-2.5 h-11 font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0" />
                <span>2. Baixar Planilha Excel (.csv — 14 colunas oficiais)</span>
              </Button>

              <Button
                variant="outline"
                onClick={() => {
                  downloadBankOfx(empresaId, empresaNome, lancamentos, effectiveDateFilter);
                  showToast("Extrato bancário (.ofx) gerado apenas para Conta Bancária!");
                }}
                className="w-full justify-start gap-2.5 h-11 font-bold border-blue-500/40 text-blue-700 dark:text-blue-300"
              >
                <FileCode className="h-4 w-4 shrink-0" />
                <span>3. Baixar Extrato Bancário (.ofx — somente Conta Bancária)</span>
              </Button>

              {fiscalConfig.regime_tributario === "MEI" && (
                <Button
                  variant="outline"
                  onClick={() => {
                    downloadMeiMonthlyReportPdf(
                      empresaNome,
                      activeCompany?.responsavel || "",
                      fiscalConfig,
                      meiSummary
                    );
                    showToast("Relatório Mensal MEI (Anexo X) baixado em PDF!");
                  }}
                  className="w-full justify-start gap-2.5 h-11 font-bold border-amber-500/40 text-amber-800 dark:text-amber-300"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>4. Baixar Relatório Mensal MEI (Anexo X CGSN 140/2018)</span>
                </Button>
              )}

              {fiscalConfig.contador_email && (
                <p className="text-[11px] text-muted-foreground pt-1">
                  📧 E-mail do contador cadastrado: <strong>{fiscalConfig.contador_email}</strong>
                </p>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-border">
              <Button size="sm" variant="outline" onClick={() => setAccountantModalOpen(false)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NOVO LANÇAMENTO FINANCEIRO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-extrabold text-foreground">Novo Lançamento Financeiro</h3>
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
                  <label className="font-bold text-muted-foreground block mb-1">Conta Financeira</label>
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
                <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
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
