import { BRAND_CONFIG } from "@/config/brand.config";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";
import { getActiveCompanyId } from "@/services/companyService";
import { loadComprasNotasFiscais } from "@/services/marketSurveyService";
import { getLocalSnapshot } from "@/services/dataService";
import { ComputedDashboardAnalytics } from "@/lib/analytics";
import { CashShift } from "@/services/cashShiftService";
import { DateFilterRange, Venda } from "@/types/dashboard";
import { RegimeTributario } from "@/types/multiTenant";

export type TipoLancamento = "entrada" | "saida";
export type GrupoDfc = "operacional" | "investimento" | "financiamento";
export type StatusLancamento = "pago" | "pendente";
export type ContaFinanceiraTipo = "CAIXA_FISICO" | "CONTA_BANCARIA" | "ADQUIRENTE";

export const CONTA_FINANCEIRA_LABELS: Record<ContaFinanceiraTipo, string> = {
  CAIXA_FISICO: "Caixa Físico (Gaveta)",
  CONTA_BANCARIA: "Conta Bancária (Pix / Banco)",
  ADQUIRENTE: "Adquirente (A Receber Cartões)",
};

export interface LancamentoFinanceiro {
  id: string;
  empresa_id: string;
  tipo: TipoLancamento;
  grupo_dfc: GrupoDfc;
  categoria: string;
  descricao: string;
  valor: number;
  data_vencimento: string; // YYYY-MM-DD (Data de Competência / Vencimento -> DRE)
  data_pagamento?: string; // YYYY-MM-DD (Data de Liquidação -> DFC)
  status: StatusLancamento;
  forma_pagamento: "Pix" | "Dinheiro" | "Cartao_Debito" | "Cartao_Credito" | "Boleto" | "Transferencia";
  conta_financeira?: ContaFinanceiraTipo;
  cpf_cnpj?: string;
  possui_nota_fiscal?: boolean;
  recorrente?: boolean;
  observacoes?: string;
  created_at: string;
  updated_at: string;
}

export interface CompanyFiscalConfig {
  regime_tributario: RegimeTributario;
  cnpj: string;
  aliquota_simples_pct: number;
  data_abertura_mei: string; // YYYY-MM-DD (opcional; vazio = ano inteiro)
  valor_das_mei: number;
  prazo_recebimento_credito_dias: number; // ex: 1, 14 ou 30
}

export const DEFAULT_FISCAL_CONFIG: CompanyFiscalConfig = {
  regime_tributario: "MEI",
  cnpj: "",
  aliquota_simples_pct: 4.5,
  data_abertura_mei: "",
  valor_das_mei: 76.9,
  prazo_recebimento_credito_dias: 1,
};

export const CATEGORIAS_SAIDA_OPERACIONAL = [
  "Aluguel",
  "Energia Elétrica",
  "Água",
  "Gás de Cozinha",
  "Internet & Telefone",
  "Pró-labore (Remuneração Sócio)",
  "MEI / Impostos (DAS)",
  "Salários / Ajudante",
  "Marketing / Anúncios",
  "Embalagens & Descartáveis",
  "Compra de Insumos Avulsa",
  "Taxas Bancárias / Sistemas",
  "Manutenção & Limpeza",
  "Perdas / Quebras / Desperdício",
  "Bonificações / Cortesias / Fidelidade",
  "Outras Despesas Fixas",
];

export const CATEGORIAS_INVESTIMENTO = [
  "Equipamentos / Freezer / Geladeira",
  "Utensílios de Cozinha",
  "Reforma / Mobiliário",
  "Outros Investimentos",
];

export const CATEGORIAS_FINANCIAMENTO = [
  "Distribuição de Lucros (Sócios)",
  "Parcela de Empréstimo / Financiamento",
  "Aporte de Capital (Sócio)",
  "Empréstimo Recebido",
];

export const CATEGORIAS_ENTRADA_EXTRA = [
  "Encomenda / Evento",
  "Recebimento de Fiado",
  "Prestação de Serviços",
  "Outras Receitas Operacionais",
];

export function inferContaFinanceira(
  forma: LancamentoFinanceiro["forma_pagamento"] | string
): ContaFinanceiraTipo {
  if (forma === "Dinheiro") return "CAIXA_FISICO";
  if (forma === "Cartao_Credito" || forma === "Cartao_Debito") return "ADQUIRENTE";
  return "CONTA_BANCARIA";
}

function getFinanceStorageKey(companyId?: string): string {
  const id = companyId || getActiveCompanyId();
  return `${BRAND_CONFIG.storagePrefix}_lancamentos_financeiros_${id}_v1`;
}

function getFiscalConfigStorageKey(companyId?: string): string {
  const id = companyId || getActiveCompanyId();
  return `${BRAND_CONFIG.storagePrefix}_fiscal_config_${id}_v1`;
}

export function loadCompanyFiscalConfig(companyId?: string): CompanyFiscalConfig {
  const currentId = companyId || getActiveCompanyId();
  try {
    const raw = localStorage.getItem(getFiscalConfigStorageKey(currentId));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_FISCAL_CONFIG,
        ...parsed,
        aliquota_simples_pct: Number(parsed?.aliquota_simples_pct ?? DEFAULT_FISCAL_CONFIG.aliquota_simples_pct),
        valor_das_mei: Number(parsed?.valor_das_mei ?? DEFAULT_FISCAL_CONFIG.valor_das_mei),
        prazo_recebimento_credito_dias: Number(
          parsed?.prazo_recebimento_credito_dias ?? DEFAULT_FISCAL_CONFIG.prazo_recebimento_credito_dias
        ),
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_FISCAL_CONFIG };
}

export function saveCompanyFiscalConfig(
  cfg: CompanyFiscalConfig,
  companyId?: string
): CompanyFiscalConfig {
  const currentId = companyId || getActiveCompanyId();
  const normalized: CompanyFiscalConfig = {
    regime_tributario: cfg.regime_tributario || "MEI",
    cnpj: (cfg.cnpj || "").trim(),
    aliquota_simples_pct: Math.max(0, Number(cfg.aliquota_simples_pct) || 0),
    data_abertura_mei: (cfg.data_abertura_mei || "").trim(),
    valor_das_mei: Math.max(0, Number(cfg.valor_das_mei) || 0),
    prazo_recebimento_credito_dias: Math.max(0, Number(cfg.prazo_recebimento_credito_dias) || 0),
  };
  try {
    localStorage.setItem(getFiscalConfigStorageKey(currentId), JSON.stringify(normalized));
  } catch {
    // ignore
  }
  return normalized;
}

export function loadLancamentosFinanceiros(companyId?: string): LancamentoFinanceiro[] {
  const currentId = companyId || getActiveCompanyId();
  try {
    const raw = localStorage.getItem(getFinanceStorageKey(currentId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((l: LancamentoFinanceiro) => !l.empresa_id || l.empresa_id === currentId)
          .map((l: LancamentoFinanceiro) => ({
            ...l,
            conta_financeira: l.conta_financeira || inferContaFinanceira(l.forma_pagamento),
          }));
      }
    }
  } catch (err) {
    console.warn("Erro ao ler lançamentos financeiros locais:", err);
  }
  return [];
}

export function saveLancamentosFinanceiros(
  items: LancamentoFinanceiro[],
  companyId?: string
): void {
  const currentId = companyId || getActiveCompanyId();
  try {
    localStorage.setItem(getFinanceStorageKey(currentId), JSON.stringify(items));
  } catch (err) {
    console.warn("Erro ao salvar lançamentos financeiros locais:", err);
  }
}

function pushLancamentoToCloud(item: LancamentoFinanceiro): void {
  if (!checkIsSupabaseConfigured() || !supabase) return;
  const client = supabase;
  Promise.resolve(
    client.from("lancamentos_financeiros").upsert({
      id: item.id,
      empresa_id: item.empresa_id,
      tipo: item.tipo,
      grupo_dfc: item.grupo_dfc,
      categoria: item.categoria,
      descricao: item.descricao,
      valor: item.valor,
      data_vencimento: item.data_vencimento,
      data_pagamento: item.data_pagamento || null,
      status: item.status,
      forma_pagamento: item.forma_pagamento,
      recorrente: Boolean(item.recorrente),
      observacoes: item.observacoes || null,
      created_at: item.created_at,
      updated_at: item.updated_at,
    })
  )
    .then((res: any) => {
      if (res?.error) {
        console.warn("Aviso ao sincronizar lançamento financeiro no Supabase:", res.error.message);
      }
    })
    .catch((err) => {
      console.warn("Falha ao enviar lançamento financeiro:", err);
    });
}

export function addOrUpdateLancamento(
  payload: Omit<LancamentoFinanceiro, "id" | "empresa_id" | "created_at" | "updated_at"> & {
    id?: string;
  },
  companyId?: string
): LancamentoFinanceiro {
  const currentId = companyId || getActiveCompanyId();
  const list = loadLancamentosFinanceiros(currentId);
  const now = new Date().toISOString();

  const existingIdx = payload.id ? list.findIndex((i) => i.id === payload.id) : -1;
  const item: LancamentoFinanceiro = {
    ...payload,
    id: payload.id || `fin-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    empresa_id: currentId,
    valor: Math.max(0, Number(payload.valor) || 0),
    conta_financeira: payload.conta_financeira || inferContaFinanceira(payload.forma_pagamento),
    data_pagamento:
      payload.status === "pago"
        ? payload.data_pagamento || payload.data_vencimento || now.split("T")[0]
        : undefined,
    created_at: existingIdx >= 0 ? list[existingIdx].created_at : now,
    updated_at: now,
  };

  if (existingIdx >= 0) {
    list[existingIdx] = item;
  } else {
    list.unshift(item);
  }

  saveLancamentosFinanceiros(list, currentId);
  pushLancamentoToCloud(item);
  return item;
}

/**
 * Gera automaticamente no mês alvo (`YYYY-MM`) todos os lançamentos marcados como `recorrente: true`
 * que ainda não existem naquele mês (evitando duplicidade).
 */
export function generateRecurringEntriesForMonth(
  targetYearMonth: string, // "YYYY-MM"
  companyId?: string
): { created: number; items: LancamentoFinanceiro[] } {
  const currentId = companyId || getActiveCompanyId();
  const list = loadLancamentosFinanceiros(currentId);
  const [yStr, mStr] = targetYearMonth.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return { created: 0, items: list };

  const daysInMonth = new Date(year, month, 0).getDate();
  const recurringTemplates = new Map<string, LancamentoFinanceiro>();
  for (const l of list) {
    if (!l.recorrente) continue;
    const key = `${l.tipo}|${l.categoria}|${l.descricao.trim().toLowerCase()}`;
    if (!recurringTemplates.has(key)) {
      recurringTemplates.set(key, l);
    }
  }

  let created = 0;
  for (const [key, tpl] of recurringTemplates.entries()) {
    const alreadyExists = list.some(
      (l) =>
        l.data_vencimento.startsWith(targetYearMonth) &&
        `${l.tipo}|${l.categoria}|${l.descricao.trim().toLowerCase()}` === key
    );
    if (alreadyExists) continue;

    const origDay = Number(tpl.data_vencimento.split("-")[2]) || 10;
    const safeDay = String(Math.min(origDay, daysInMonth)).padStart(2, "0");
    const newDueDate = `${targetYearMonth}-${safeDay}`;

    addOrUpdateLancamento(
      {
        tipo: tpl.tipo,
        grupo_dfc: tpl.grupo_dfc,
        categoria: tpl.categoria,
        descricao: tpl.descricao,
        valor: tpl.valor,
        data_vencimento: newDueDate,
        status: "pendente",
        forma_pagamento: tpl.forma_pagamento,
        conta_financeira: tpl.conta_financeira || inferContaFinanceira(tpl.forma_pagamento),
        cpf_cnpj: tpl.cpf_cnpj,
        recorrente: true,
        observacoes: tpl.observacoes || "Gerado automaticamente (recorrência mensal)",
      },
      currentId
    );
    created++;
  }

  return { created, items: loadLancamentosFinanceiros(currentId) };
}

export function toggleLancamentoPago(id: string, companyId?: string): LancamentoFinanceiro[] {
  const currentId = companyId || getActiveCompanyId();
  const list = loadLancamentosFinanceiros(currentId);
  const idx = list.findIndex((i) => i.id === id);
  if (idx === -1) return list;

  const target = list[idx];
  const nextStatus: StatusLancamento = target.status === "pago" ? "pendente" : "pago";
  const updatedItem: LancamentoFinanceiro = {
    ...target,
    status: nextStatus,
    data_pagamento: nextStatus === "pago" ? new Date().toISOString().split("T")[0] : undefined,
    updated_at: new Date().toISOString(),
  };

  list[idx] = updatedItem;
  saveLancamentosFinanceiros(list, currentId);
  pushLancamentoToCloud(updatedItem);
  return [...list];
}

export function deleteLancamentoFinanceiro(id: string, companyId?: string): LancamentoFinanceiro[] {
  const currentId = companyId || getActiveCompanyId();
  const updated = loadLancamentosFinanceiros(currentId).filter((i) => i.id !== id);
  saveLancamentosFinanceiros(updated, currentId);

  if (checkIsSupabaseConfigured() && supabase) {
    const client = supabase;
    Promise.resolve(
      client.from("lancamentos_financeiros").delete().eq("id", id).eq("empresa_id", currentId)
    ).catch((err) => console.warn("Erro ao excluir lançamento no Supabase:", err));
  }

  return updated;
}

export async function syncLancamentosWithSupabase(
  companyId?: string
): Promise<{ items: LancamentoFinanceiro[]; synced: boolean; error?: string }> {
  const currentId = companyId || getActiveCompanyId();
  const local = loadLancamentosFinanceiros(currentId);

  if (!checkIsSupabaseConfigured() || !supabase) {
    return { items: local, synced: false };
  }

  try {
    const { data, error } = await supabase
      .from("lancamentos_financeiros")
      .select("*")
      .eq("empresa_id", currentId)
      .order("data_vencimento", { ascending: false });

    if (error || !Array.isArray(data)) {
      return { items: local, synced: false, error: error?.message };
    }

    const localById = new Map(local.map((l) => [l.id, l]));
    const map = new Map<string, LancamentoFinanceiro>();
    for (const r of data) {
      if (r.empresa_id !== currentId) continue;
      const prev = localById.get(String(r.id));
      const forma = (r.forma_pagamento || "Pix") as LancamentoFinanceiro["forma_pagamento"];
      map.set(String(r.id), {
        id: String(r.id),
        empresa_id: String(r.empresa_id),
        tipo: r.tipo === "entrada" ? "entrada" : "saida",
        grupo_dfc:
          r.grupo_dfc === "investimento" || r.grupo_dfc === "financiamento"
            ? r.grupo_dfc
            : "operacional",
        categoria: String(r.categoria || "Outras Despesas Fixas"),
        descricao: String(r.descricao || ""),
        valor: Number(r.valor) || 0,
        data_vencimento: String(r.data_vencimento || new Date().toISOString().split("T")[0]).split("T")[0],
        data_pagamento: r.data_pagamento ? String(r.data_pagamento).split("T")[0] : undefined,
        status: r.status === "pago" ? "pago" : "pendente",
        forma_pagamento: forma,
        conta_financeira: prev?.conta_financeira || inferContaFinanceira(forma),
        cpf_cnpj: prev?.cpf_cnpj,
        possui_nota_fiscal: prev?.possui_nota_fiscal,
        recorrente: Boolean(r.recorrente),
        observacoes: r.observacoes || undefined,
        created_at: String(r.created_at || new Date().toISOString()),
        updated_at: String(r.updated_at || new Date().toISOString()),
      });
    }

    const authoritative = Array.from(map.values()).sort((a, b) =>
      b.data_vencimento.localeCompare(a.data_vencimento)
    );
    saveLancamentosFinanceiros(authoritative, currentId);
    return { items: authoritative, synced: true };
  } catch (err: any) {
    console.warn("Erro ao sincronizar lançamentos financeiros:", err);
    return { items: local, synced: false, error: err?.message };
  }
}

export interface CompleteFinancialStatements {
  regimeTributario: RegimeTributario;
  dre: {
    // 1. Receita Bruta (Competência)
    receitaBrutaPdv: number;
    outrasReceitasOperacionais: number;
    receitaBrutaTotal: number;
    estornosInformativo: number;

    // 2. Deduções da Receita Bruta (NUNCA inclui taxas de maquininha/delivery!)
    impostosSobreVendas: number; // Simples Nacional (% sobre Receita Bruta)
    aliquotaSimplesAplicada: number;
    deducoesTotal: number;

    // 3. Receita Líquida
    receitaLiquida: number;

    // 4. CMV / CPV (apenas vendas regulares; cortesias separadas!)
    cmvInsumos: number;
    custoEmbalagens: number;
    custoOperacionalDireto: number;
    cpvTotal: number;

    // 5. Lucro Bruto
    lucroBruto: number;

    // 6. Despesas Variáveis de Venda (Comerciais)
    taxasPagamentoEDelivery: number;

    // 7. Margem de Contribuição
    margemContribuicao: number;

    // 8. Despesas Fixas e Administrativas (Competência: inclui Pró-labore, DAS-MEI, Perdas e Cortesias!)
    proLaboreTotal: number;
    dasMeiFixoTotal: number;
    cortesiasFidelidadeCusto: number;
    perdasQuebrasTotal: number;
    despesasFixasPorCategoria: Array<{ categoria: string; valor: number }>;
    despesasFixasTotal: number;

    // 9. Lucro Líquido do Exercício
    lucroLiquidoReal: number;
    margemLiquidaPct: number;
  };
  dfc: {
    // Atividades Operacionais (Regime de Caixa — apenas pago/recebido)
    entradasVendasPdv: number;
    entradasExtrasPagas: number;
    saidasComprasNotas: number;
    saidasDespesasOperacionaisPagas: number;
    saidasTaxasPagamento: number;
    caixaOperacionalLiquido: number;

    // Atividades de Investimento
    saidasInvestimentosPagas: number;
    entradasInvestimentosPagas: number;
    caixaInvestimentosLiquido: number;

    // Atividades de Financiamento / Sócios (Distribuição de Lucros fica AQUI, nunca na DRE!)
    entradasFinanciamentoPagas: number;
    saidasFinanciamentoPagas: number;
    distribuicaoLucrosPagas: number;
    caixaFinanciamentoLiquido: number;

    // Consolidação & Separação por Conta Financeira
    variacaoLiquidaCaixa: number;
    fundoTrocoCaixaAberto: number;
    saldoCaixaFisico: number;
    saldoContaBancaria: number;
    saldoAdquirenteAReceber: number;
    saldoProjetadoCaixa: number;
    contasPagarPendentes: number;
    contasReceberPendentes: number;
  };
}

export interface MeiAnnualSummary {
  ano: number;
  tetoAnual: number;
  mesesAtivos: number;
  receitaBrutaAnual: number;
  percentualTeto: number;
  nivelAlerta: "normal" | "aviso_70" | "atencao_85" | "limite_100" | "critico_120";
  margemRestante: number;
  mesReferencia: string; // YYYY-MM
  relatorioMensal: {
    comercioComNf: number;
    comercioSemNf: number;
    servicosComNf: number;
    servicosSemNf: number;
    totalMes: number;
  };
  dasMesAtual: {
    competencia: string;
    vencimento: string;
    valorPrevisto: number;
    status: "pago" | "pendente" | "nao_lancado";
    lancamentoId?: string;
  };
}

function toLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isDateInRange(dateStr: string | undefined, range: DateFilterRange): boolean {
  if (!dateStr) return false;
  const clean = dateStr.split("T")[0];
  const start =
    range.startDate instanceof Date
      ? toLocalYmd(range.startDate)
      : String(range.startDate).split("T")[0];
  const end =
    range.endDate instanceof Date
      ? toLocalYmd(range.endDate)
      : String(range.endDate).split("T")[0];
  return clean >= start && clean <= end;
}

function isVendaValida(v: Pick<Venda, "status">): boolean {
  return v.status !== "cancelada" && v.status !== "pendente";
}

function isProLaboreCategory(cat: string): boolean {
  const norm = cat.toLowerCase();
  return norm.includes("pró-labore") || norm.includes("pro-labore") || norm.includes("prolabore");
}

function isDistribuicaoLucrosCategory(cat: string): boolean {
  const norm = cat.toLowerCase();
  return norm.includes("distribuição de lucros") || norm.includes("distribuicao de lucros") || norm.includes("retirada de sócio");
}

export function computeCompleteDreAndDfc(
  empresaId: string,
  analytics: ComputedDashboardAnalytics,
  lancamentos: LancamentoFinanceiro[],
  dateFilter: DateFilterRange,
  currentShift: CashShift | null,
  fiscalConfig?: CompanyFiscalConfig
): CompleteFinancialStatements {
  const cfg = fiscalConfig || loadCompanyFiscalConfig(empresaId);
  const comprasNotas = loadComprasNotasFiscais(empresaId);
  const snapshot = getLocalSnapshot(empresaId);

  // Vendas reais no período (permite seletor de período próprio dentro do Financeiro!)
  const allVendas = snapshot.vendas || [];
  const vendasPeriodoValidas = allVendas.filter(
    (v) => isVendaValida(v) && isDateInRange(v.data_venda, dateFilter)
  );
  const estornosInformativo = allVendas
    .filter((v) => v.status === "cancelada" && isDateInRange(v.data_venda, dateFilter))
    .reduce((acc, v) => acc + (Number(v.valor_total) || 0), 0);

  // Lançamentos no período:
  // DRE = Regime de Competência (data_vencimento, mesmo pendentes!)
  // DFC = Regime de Caixa (status === "pago" e data_pagamento)
  const lancsCompetencia = lancamentos.filter((l) => isDateInRange(l.data_vencimento, dateFilter));
  const lancsPagosPeriodo = lancamentos.filter(
    (l) => l.status === "pago" && isDateInRange(l.data_pagamento || l.data_vencimento, dateFilter)
  );
  const comprasPeriodo = comprasNotas.filter((c) => isDateInRange(c.data_compra, dateFilter));

  // === 1. RECEITA BRUTA (Competência) ===
  // Se o período coincide com o filtro global, usa os valores detalhados; caso contrário, recalcula pelas vendas do período
  const receitaBrutaPdvFromSales = vendasPeriodoValidas.reduce(
    (acc, v) => acc + (Number(v.valor_total) || 0),
    0
  );
  const receitaBrutaPdv =
    vendasPeriodoValidas.length > 0 || analytics.dreConsolidada.receita_bruta === 0
      ? Number(receitaBrutaPdvFromSales.toFixed(2))
      : analytics.dreConsolidada.receita_bruta;

  const outrasReceitasOperacionais = lancsCompetencia
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "operacional")
    .reduce((acc, l) => acc + l.valor, 0);
  const receitaBrutaTotal = Number((receitaBrutaPdv + outrasReceitasOperacionais).toFixed(2));

  // === 2. DEDUÇÕES DA RECEITA BRUTA (Base = Receita Bruta, NUNCA desconta taxa de maquininha/delivery) ===
  const aliquotaSimplesAplicada =
    cfg.regime_tributario === "SIMPLES_NACIONAL" ? cfg.aliquota_simples_pct : 0;
  const impostosSobreVendas =
    cfg.regime_tributario === "SIMPLES_NACIONAL"
      ? Number((receitaBrutaTotal * (aliquotaSimplesAplicada / 100)).toFixed(2))
      : 0;
  const deducoesTotal = impostosSobreVendas;

  // === 3. RECEITA LÍQUIDA ===
  const receitaLiquida = Math.max(0, Number((receitaBrutaTotal - deducoesTotal).toFixed(2)));

  // === 4. CMV / CPV (separando custo das Cortesias/Fidelidade 10+1 do CMV padrão!) ===
  let cortesiasFromPdvCost = 0;
  let cmvFromPeriodSales = 0;
  const productCostMap = new Map(
    (snapshot.produtos || []).map((p) => [p.id, Number(p.custo_estimado) || 0])
  );

  const validSaleIds = new Set(vendasPeriodoValidas.map((v) => v.id));
  for (const it of snapshot.itensVenda || []) {
    if (!validSaleIds.has(it.venda_id)) continue;
    const unitCost = productCostMap.get(it.produto_id) || 0;
    const lineCost = unitCost * (Number(it.quantidade) || 0);
    if (Number(it.preco_unitario) === 0 && (Number(it.quantidade) || 0) > 0) {
      cortesiasFromPdvCost += lineCost;
    } else {
      cmvFromPeriodSales += lineCost;
    }
  }

  const ratioScale =
    analytics.dreConsolidada.receita_bruta > 0
      ? receitaBrutaPdv / analytics.dreConsolidada.receita_bruta
      : 0;

  const cmvInsumos = Number(
    (vendasPeriodoValidas.length > 0
      ? cmvFromPeriodSales
      : Math.max(0, analytics.dreConsolidada.cmv_insumos - cortesiasFromPdvCost)
    ).toFixed(2)
  );
  const custoEmbalagens = Number((analytics.dreConsolidada.custo_embalagens_total * (ratioScale || 0)).toFixed(2));
  const custoOperacionalDireto = Number(
    (analytics.dreConsolidada.custo_operacional_total * (ratioScale || 0)).toFixed(2)
  );
  const cpvTotal = Number((cmvInsumos + custoEmbalagens + custoOperacionalDireto).toFixed(2));

  // === 5. LUCRO BRUTO ===
  const lucroBruto = Number((receitaLiquida - cpvTotal).toFixed(2));

  // === 6. DESPESAS VARIÁVEIS DE VENDA (COMERCIAIS): Taxas de Maquininha & Delivery ===
  const taxasPagamentoEDelivery = Number(
    (analytics.dreConsolidada.taxas_pagamento * (ratioScale || 0)).toFixed(2)
  );

  // === 7. MARGEM DE CONTRIBUIÇÃO ===
  const margemContribuicao = Number((lucroBruto - taxasPagamentoEDelivery).toFixed(2));

  // === 8. DESPESAS FIXAS E ADMINISTRATIVAS (Competência) ===
  // REGRA CRÍTICA:
  // - Pró-labore SEMPRE entra na DRE como Despesa Operacional/Fixa (mesmo se cadastrado legado em financiamento!)
  // - Distribuição de Lucros NUNCA entra na DRE (apenas DFC Financiamento & Sócios)
  // - DAS-MEI entra como Despesa Fixa quando regime = MEI
  // - Cortesias/Fidelidade e Perdas/Quebras ficam em linhas próprias separadas do CMV
  const despesasFixasMap = new Map<string, number>();
  let proLaboreTotal = 0;
  let dasMeiFixoTotal = 0;
  let cortesiasManuais = 0;
  let perdasQuebrasTotal = 0;

  for (const l of lancsCompetencia) {
    if (l.tipo !== "saida") continue;
    // Distribuição de lucros NÃO entra na DRE
    if (l.grupo_dfc === "financiamento" && isDistribuicaoLucrosCategory(l.categoria)) {
      continue;
    }
    // Investimentos NÃO entram na DRE
    if (l.grupo_dfc === "investimento") {
      continue;
    }
    // Pró-labore (operacional ou legado) entra na DRE em linha destacada
    if (isProLaboreCategory(l.categoria)) {
      proLaboreTotal += l.valor;
      continue;
    }
    if (l.grupo_dfc !== "operacional") continue;

    const catLower = l.categoria.toLowerCase();
    if (catLower.includes("mei") || catLower.includes("das")) {
      if (cfg.regime_tributario === "MEI") {
        dasMeiFixoTotal += l.valor;
      } else {
        despesasFixasMap.set(l.categoria, (despesasFixasMap.get(l.categoria) || 0) + l.valor);
      }
      continue;
    }
    if (catLower.includes("perda") || catLower.includes("quebra") || catLower.includes("desperd")) {
      perdasQuebrasTotal += l.valor;
      continue;
    }
    if (catLower.includes("cortesia") || catLower.includes("bonifica") || catLower.includes("fidelidade")) {
      cortesiasManuais += l.valor;
      continue;
    }

    despesasFixasMap.set(l.categoria, (despesasFixasMap.get(l.categoria) || 0) + l.valor);
  }

  const cortesiasFidelidadeCusto = Number((cortesiasFromPdvCost + cortesiasManuais).toFixed(2));
  const despesasFixasPorCategoria = Array.from(despesasFixasMap.entries())
    .map(([categoria, valor]) => ({ categoria, valor: Number(valor.toFixed(2)) }))
    .sort((a, b) => b.valor - a.valor);

  const outrasDespesasFixas = despesasFixasPorCategoria.reduce((a, c) => a + c.valor, 0);
  const despesasFixasTotal = Number(
    (
      outrasDespesasFixas +
      proLaboreTotal +
      dasMeiFixoTotal +
      cortesiasFidelidadeCusto +
      perdasQuebrasTotal
    ).toFixed(2)
  );

  // === 9. LUCRO LÍQUIDO DO EXERCÍCIO ===
  const lucroLiquidoReal = Number((margemContribuicao - despesasFixasTotal).toFixed(2));
  const margemLiquidaPct =
    receitaBrutaTotal > 0
      ? Number(((lucroLiquidoReal / receitaBrutaTotal) * 100).toFixed(1))
      : 0;

  // === DFC (REGIME DE CAIXA — MÉTODO DIRETO + SEPARAÇÃO POR CONTA FINANCEIRA) ===
  const entradasVendasPdv = receitaBrutaPdv;
  const saidasTaxasPagamento = taxasPagamentoEDelivery;

  const vendasDinheiro = vendasPeriodoValidas
    .filter((v) => v.forma_pagamento === "Dinheiro")
    .reduce((a, v) => a + (Number(v.valor_total) || 0), 0);
  const vendasPix = vendasPeriodoValidas
    .filter((v) => v.forma_pagamento === "Pix")
    .reduce((a, v) => a + (Number(v.valor_total) || 0), 0);
  const vendasCartao = vendasPeriodoValidas
    .filter((v) => v.forma_pagamento === "Cartao_Credito" || v.forma_pagamento === "Cartao_Debito")
    .reduce((a, v) => a + (Number(v.valor_total) || 0), 0);

  const entradasExtrasPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "operacional")
    .reduce((acc, l) => acc + l.valor, 0);
  const saidasComprasNotas = comprasPeriodo.reduce((acc, c) => acc + (Number(c.valor_total) || 0), 0);
  const saidasDespesasOperacionaisPagas = lancsPagosPeriodo
    .filter(
      (l) =>
        l.tipo === "saida" &&
        (l.grupo_dfc === "operacional" || isProLaboreCategory(l.categoria))
    )
    .reduce((acc, l) => acc + l.valor, 0);

  const caixaOperacionalLiquido = Number(
    (
      entradasVendasPdv +
      entradasExtrasPagas -
      saidasTaxasPagamento -
      saidasComprasNotas -
      saidasDespesasOperacionaisPagas
    ).toFixed(2)
  );

  const entradasInvestimentosPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "investimento")
    .reduce((acc, l) => acc + l.valor, 0);
  const saidasInvestimentosPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "saida" && l.grupo_dfc === "investimento")
    .reduce((acc, l) => acc + l.valor, 0);
  const caixaInvestimentosLiquido = Number(
    (entradasInvestimentosPagas - saidasInvestimentosPagas).toFixed(2)
  );

  const entradasFinanciamentoPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "financiamento")
    .reduce((acc, l) => acc + l.valor, 0);
  const distribuicaoLucrosPagas = lancsPagosPeriodo
    .filter(
      (l) =>
        l.tipo === "saida" &&
        l.grupo_dfc === "financiamento" &&
        isDistribuicaoLucrosCategory(l.categoria)
    )
    .reduce((acc, l) => acc + l.valor, 0);
  const saidasFinanciamentoPagas = lancsPagosPeriodo
    .filter(
      (l) =>
        l.tipo === "saida" &&
        l.grupo_dfc === "financiamento" &&
        !isProLaboreCategory(l.categoria)
    )
    .reduce((acc, l) => acc + l.valor, 0);
  const caixaFinanciamentoLiquido = Number(
    (entradasFinanciamentoPagas - saidasFinanciamentoPagas).toFixed(2)
  );

  const variacaoLiquidaCaixa = Number(
    (caixaOperacionalLiquido + caixaInvestimentosLiquido + caixaFinanciamentoLiquido).toFixed(2)
  );
  const fundoTrocoCaixaAberto = currentShift?.abertura?.totalFundoTroco || 0;

  // Saldos discriminados por Conta Financeira (Caixa Físico vs. Banco vs. Adquirente)
  const netByAccount = (conta: ContaFinanceiraTipo) =>
    lancsPagosPeriodo
      .filter((l) => (l.conta_financeira || inferContaFinanceira(l.forma_pagamento)) === conta)
      .reduce((acc, l) => acc + (l.tipo === "entrada" ? l.valor : -l.valor), 0);

  const saldoCaixaFisico = Number(
    (fundoTrocoCaixaAberto + vendasDinheiro + netByAccount("CAIXA_FISICO")).toFixed(2)
  );
  const saldoContaBancaria = Number(
    (vendasPix - saidasComprasNotas + netByAccount("CONTA_BANCARIA")).toFixed(2)
  );
  const saldoAdquirenteAReceber = Number(
    (vendasCartao - saidasTaxasPagamento + netByAccount("ADQUIRENTE")).toFixed(2)
  );
  const saldoProjetadoCaixa = Number(
    (saldoCaixaFisico + saldoContaBancaria + saldoAdquirenteAReceber).toFixed(2)
  );

  const contasPagarPendentes = lancamentos
    .filter((l) => l.tipo === "saida" && l.status === "pendente")
    .reduce((acc, l) => acc + l.valor, 0);
  const contasReceberPendentes = lancamentos
    .filter((l) => l.tipo === "entrada" && l.status === "pendente")
    .reduce((acc, l) => acc + l.valor, 0);

  return {
    regimeTributario: cfg.regime_tributario,
    dre: {
      receitaBrutaPdv,
      outrasReceitasOperacionais,
      receitaBrutaTotal,
      estornosInformativo,
      impostosSobreVendas,
      aliquotaSimplesAplicada,
      deducoesTotal,
      receitaLiquida,
      cmvInsumos,
      custoEmbalagens,
      custoOperacionalDireto,
      cpvTotal,
      lucroBruto,
      taxasPagamentoEDelivery,
      margemContribuicao,
      proLaboreTotal,
      dasMeiFixoTotal,
      cortesiasFidelidadeCusto,
      perdasQuebrasTotal,
      despesasFixasPorCategoria,
      despesasFixasTotal,
      lucroLiquidoReal,
      margemLiquidaPct,
    },
    dfc: {
      entradasVendasPdv,
      entradasExtrasPagas,
      saidasComprasNotas,
      saidasDespesasOperacionaisPagas,
      saidasTaxasPagamento,
      caixaOperacionalLiquido,
      saidasInvestimentosPagas,
      entradasInvestimentosPagas,
      caixaInvestimentosLiquido,
      entradasFinanciamentoPagas,
      saidasFinanciamentoPagas,
      distribuicaoLucrosPagas,
      caixaFinanciamentoLiquido,
      variacaoLiquidaCaixa,
      fundoTrocoCaixaAberto,
      saldoCaixaFisico,
      saldoContaBancaria,
      saldoAdquirenteAReceber,
      saldoProjetadoCaixa,
      contasPagarPendentes,
      contasReceberPendentes,
    },
  };
}

/**
 * Calcula todos os indicadores da Área MEI (Teto R$ 81.000/ano ou proporcional,
 * Relatório Mensal de Receitas Brutas Anexo X CGSN 140/2018 e status do DAS dia 20).
 */
export function computeMeiSummary(
  empresaId: string,
  lancamentos: LancamentoFinanceiro[],
  yearMonth: string, // "YYYY-MM"
  fiscalConfig?: CompanyFiscalConfig
): MeiAnnualSummary {
  const cfg = fiscalConfig || loadCompanyFiscalConfig(empresaId);
  const [yStr, mStr] = yearMonth.split("-");
  const ano = Number(yStr) || new Date().getFullYear();
  const mes = Number(mStr) || new Date().getMonth() + 1;

  // Teto anual proporcional caso a abertura seja no mesmo ano
  let mesesAtivos = 12;
  if (cfg.data_abertura_mei) {
    const [abY, abM] = cfg.data_abertura_mei.split("-").map(Number);
    if (abY === ano && abM >= 1 && abM <= 12) {
      mesesAtivos = 13 - abM;
    }
  }
  const tetoAnual = Number((6750 * mesesAtivos).toFixed(2));

  const snapshot = getLocalSnapshot(empresaId);
  const allVendas = (snapshot.vendas || []).filter(isVendaValida);

  const vendasAno = allVendas.filter((v) => String(v.data_venda).startsWith(`${ano}-`));
  const extrasAno = lancamentos.filter(
    (l) =>
      l.tipo === "entrada" &&
      l.grupo_dfc === "operacional" &&
      l.data_vencimento.startsWith(`${ano}-`)
  );

  const receitaBrutaAnual = Number(
    (
      vendasAno.reduce((a, v) => a + (Number(v.valor_total) || 0), 0) +
      extrasAno.reduce((a, l) => a + (Number(l.valor) || 0), 0)
    ).toFixed(2)
  );

  const percentualTeto =
    tetoAnual > 0 ? Number(((receitaBrutaAnual / tetoAnual) * 100).toFixed(1)) : 0;

  let nivelAlerta: MeiAnnualSummary["nivelAlerta"] = "normal";
  if (percentualTeto >= 120) nivelAlerta = "critico_120";
  else if (percentualTeto >= 100) nivelAlerta = "limite_100";
  else if (percentualTeto >= 85) nivelAlerta = "atencao_85";
  else if (percentualTeto >= 70) nivelAlerta = "aviso_70";

  // Relatório Mensal de Receitas Brutas (Anexo X CGSN 140/2018)
  const mesPrefix = `${ano}-${String(mes).padStart(2, "0")}`;
  const vendasMes = vendasAno.filter((v) => String(v.data_venda).startsWith(mesPrefix));
  const extrasMes = extrasAno.filter((l) => l.data_vencimento.startsWith(mesPrefix));

  let comercioComNf = 0;
  let comercioSemNf = vendasMes.reduce((a, v) => a + (Number(v.valor_total) || 0), 0);
  let servicosComNf = 0;
  let servicosSemNf = 0;

  for (const e of extrasMes) {
    const isServico = e.categoria.toLowerCase().includes("servi");
    if (isServico) {
      if (e.possui_nota_fiscal) servicosComNf += e.valor;
      else servicosSemNf += e.valor;
    } else {
      if (e.possui_nota_fiscal) comercioComNf += e.valor;
      else comercioSemNf += e.valor;
    }
  }

  const totalMes = Number(
    (comercioComNf + comercioSemNf + servicosComNf + servicosSemNf).toFixed(2)
  );

  // DAS-MEI do mês (vencimento dia 20)
  const dasLanc = lancamentos.find(
    (l) =>
      l.tipo === "saida" &&
      l.data_vencimento.startsWith(mesPrefix) &&
      (l.categoria.toLowerCase().includes("mei") ||
        l.categoria.toLowerCase().includes("das") ||
        l.descricao.toLowerCase().includes("das"))
  );

  return {
    ano,
    tetoAnual,
    mesesAtivos,
    receitaBrutaAnual,
    percentualTeto,
    nivelAlerta,
    margemRestante: Math.max(0, Number((tetoAnual - receitaBrutaAnual).toFixed(2))),
    mesReferencia: mesPrefix,
    relatorioMensal: {
      comercioComNf: Number(comercioComNf.toFixed(2)),
      comercioSemNf: Number(comercioSemNf.toFixed(2)),
      servicosComNf: Number(servicosComNf.toFixed(2)),
      servicosSemNf: Number(servicosSemNf.toFixed(2)),
      totalMes,
    },
    dasMesAtual: {
      competencia: mesPrefix,
      vencimento: `${mesPrefix}-20`,
      valorPrevisto: dasLanc ? dasLanc.valor : cfg.valor_das_mei,
      status: dasLanc ? dasLanc.status : "nao_lancado",
      lancamentoId: dasLanc?.id,
    },
  };
}
