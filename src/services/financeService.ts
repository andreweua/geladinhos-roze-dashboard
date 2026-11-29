import { BRAND_CONFIG } from "@/config/brand.config";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";
import { getActiveCompanyId } from "@/services/companyService";
import { loadComprasNotasFiscais } from "@/services/marketSurveyService";
import { ComputedDashboardAnalytics } from "@/lib/analytics";
import { CashShift } from "@/services/cashShiftService";
import { DateFilterRange } from "@/types/dashboard";

export type TipoLancamento = "entrada" | "saida";
export type GrupoDfc = "operacional" | "investimento" | "financiamento";
export type StatusLancamento = "pago" | "pendente";

export interface LancamentoFinanceiro {
  id: string;
  empresa_id: string;
  tipo: TipoLancamento;
  grupo_dfc: GrupoDfc;
  categoria: string;
  descricao: string;
  valor: number;
  data_vencimento: string; // YYYY-MM-DD
  data_pagamento?: string; // YYYY-MM-DD
  status: StatusLancamento;
  forma_pagamento: "Pix" | "Dinheiro" | "Cartao_Debito" | "Cartao_Credito" | "Boleto" | "Transferencia";
  recorrente?: boolean;
  observacoes?: string;
  created_at: string;
  updated_at: string;
}

export const CATEGORIAS_SAIDA_OPERACIONAL = [
  "Aluguel",
  "Energia Elétrica",
  "Água",
  "Gás de Cozinha",
  "Internet & Telefone",
  "MEI / Impostos (DAS)",
  "Salários / Ajudante",
  "Marketing / Anúncios",
  "Embalagens & Descartáveis",
  "Compra de Insumos Avulsa",
  "Taxas Bancárias / Sistemas",
  "Manutenção & Limpeza",
  "Outras Despesas Fixas",
];

export const CATEGORIAS_INVESTIMENTO = [
  "Equipamentos / Freezer / Geladeira",
  "Utensílios de Cozinha",
  "Reforma / Mobiliário",
  "Outros Investimentos",
];

export const CATEGORIAS_FINANCIAMENTO = [
  "Pró-labore / Retirada de Sócio",
  "Parcela de Empréstimo / Financiamento",
  "Aporte de Capital (Sócio)",
  "Empréstimo Recebido",
];

export const CATEGORIAS_ENTRADA_EXTRA = [
  "Encomenda / Evento",
  "Recebimento de Fiado",
  "Outras Receitas Operacionais",
];

function getFinanceStorageKey(companyId?: string): string {
  const id = companyId || getActiveCompanyId();
  return `${BRAND_CONFIG.storagePrefix}_lancamentos_financeiros_${id}_v1`;
}

export function loadLancamentosFinanceiros(companyId?: string): LancamentoFinanceiro[] {
  const currentId = companyId || getActiveCompanyId();
  try {
    const raw = localStorage.getItem(getFinanceStorageKey(currentId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (l: LancamentoFinanceiro) => !l.empresa_id || l.empresa_id === currentId
        );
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

    const map = new Map<string, LancamentoFinanceiro>();
    for (const r of data) {
      if (r.empresa_id !== currentId) continue;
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
        forma_pagamento: (r.forma_pagamento || "Pix") as LancamentoFinanceiro["forma_pagamento"],
        recorrente: Boolean(r.recorrente),
        observacoes: r.observacoes || undefined,
        created_at: String(r.created_at || new Date().toISOString()),
        updated_at: String(r.updated_at || new Date().toISOString()),
      });
    }

    const toUpload: Record<string, unknown>[] = [];
    for (const loc of local) {
      if (!map.has(loc.id)) {
        toUpload.push({
          id: loc.id,
          empresa_id: currentId,
          tipo: loc.tipo,
          grupo_dfc: loc.grupo_dfc,
          categoria: loc.categoria,
          descricao: loc.descricao,
          valor: loc.valor,
          data_vencimento: loc.data_vencimento,
          data_pagamento: loc.data_pagamento || null,
          status: loc.status,
          forma_pagamento: loc.forma_pagamento,
          recorrente: Boolean(loc.recorrente),
          observacoes: loc.observacoes || null,
          created_at: loc.created_at,
          updated_at: loc.updated_at,
        });
        map.set(loc.id, loc);
      }
    }

    if (toUpload.length > 0) {
      await supabase.from("lancamentos_financeiros").upsert(toUpload);
    }

    const merged = Array.from(map.values()).sort((a, b) =>
      b.data_vencimento.localeCompare(a.data_vencimento)
    );
    saveLancamentosFinanceiros(merged, currentId);
    return { items: merged, synced: true };
  } catch (err: any) {
    console.warn("Erro ao sincronizar lançamentos financeiros:", err);
    return { items: local, synced: false, error: err?.message };
  }
}

export interface CompleteFinancialStatements {
  dre: {
    receitaBrutaPdv: number;
    outrasReceitasOperacionais: number;
    receitaBrutaTotal: number;
    taxasPagamentoEDelivery: number;
    receitaLiquida: number;
    cmvInsumos: number;
    custoEmbalagens: number;
    custoOperacionalDireto: number;
    cpvTotal: number;
    margemContribuicao: number;
    despesasFixasPorCategoria: Array<{ categoria: string; valor: number }>;
    despesasFixasTotal: number;
    lucroLiquidoReal: number;
    margemLiquidaPct: number;
  };
  dfc: {
    // Atividades Operacionais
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

    // Atividades de Financiamento / Sócios
    entradasFinanciamentoPagas: number;
    saidasFinanciamentoPagas: number;
    caixaFinanciamentoLiquido: number;

    // Consolidação
    variacaoLiquidaCaixa: number;
    fundoTrocoCaixaAberto: number;
    saldoProjetadoCaixa: number;
    contasPagarPendentes: number;
    contasReceberPendentes: number;
  };
}

function isDateInRange(dateStr: string | undefined, range: DateFilterRange): boolean {
  if (!dateStr) return false;
  const clean = dateStr.split("T")[0];
  const start =
    range.startDate instanceof Date
      ? range.startDate.toISOString().split("T")[0]
      : String(range.startDate).split("T")[0];
  const end =
    range.endDate instanceof Date
      ? range.endDate.toISOString().split("T")[0]
      : String(range.endDate).split("T")[0];
  return clean >= start && clean <= end;
}

export function computeCompleteDreAndDfc(
  empresaId: string,
  analytics: ComputedDashboardAnalytics,
  lancamentos: LancamentoFinanceiro[],
  dateFilter: DateFilterRange,
  currentShift: CashShift | null
): CompleteFinancialStatements {
  const comprasNotas = loadComprasNotasFiscais(empresaId);

  // Lançamentos no período (por competência/vencimento para DRE, por pagamento para DFC)
  const lancsCompetencia = lancamentos.filter((l) => isDateInRange(l.data_vencimento, dateFilter));
  const lancsPagosPeriodo = lancamentos.filter(
    (l) => l.status === "pago" && isDateInRange(l.data_pagamento || l.data_vencimento, dateFilter)
  );
  const comprasPeriodo = comprasNotas.filter((c) => isDateInRange(c.data_compra, dateFilter));

  // === DRE (Regime de Competência) ===
  const receitaBrutaPdv = analytics.dreConsolidada.receita_bruta;
  const outrasReceitasOperacionais = lancsCompetencia
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "operacional")
    .reduce((acc, l) => acc + l.valor, 0);
  const receitaBrutaTotal = receitaBrutaPdv + outrasReceitasOperacionais;
  const taxasPagamentoEDelivery = analytics.dreConsolidada.taxas_pagamento;
  const receitaLiquida = Math.max(0, receitaBrutaTotal - taxasPagamentoEDelivery);

  const cmvInsumos = analytics.dreConsolidada.cmv_insumos;
  const custoEmbalagens = analytics.dreConsolidada.custo_embalagens_total;
  const custoOperacionalDireto = analytics.dreConsolidada.custo_operacional_total;
  const cpvTotal = analytics.dreConsolidada.cpv_total;
  const margemContribuicao = receitaLiquida - cpvTotal;

  const despesasFixasMap = new Map<string, number>();
  for (const l of lancsCompetencia) {
    if (l.tipo === "saida" && l.grupo_dfc === "operacional") {
      despesasFixasMap.set(l.categoria, (despesasFixasMap.get(l.categoria) || 0) + l.valor);
    }
  }
  const despesasFixasPorCategoria = Array.from(despesasFixasMap.entries())
    .map(([categoria, valor]) => ({ categoria, valor }))
    .sort((a, b) => b.valor - a.valor);
  const despesasFixasTotal = despesasFixasPorCategoria.reduce((a, c) => a + c.valor, 0);

  const lucroLiquidoReal = margemContribuicao - despesasFixasTotal;
  const margemLiquidaPct =
    receitaBrutaTotal > 0
      ? Number(((lucroLiquidoReal / receitaBrutaTotal) * 100).toFixed(1))
      : 0;

  // === DFC (Regime de Caixa — Método Direto) ===
  const entradasVendasPdv = analytics.dreConsolidada.receita_bruta;
  const saidasTaxasPagamento = analytics.dreConsolidada.taxas_pagamento;
  const entradasExtrasPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "operacional")
    .reduce((acc, l) => acc + l.valor, 0);
  const saidasComprasNotas = comprasPeriodo.reduce((acc, c) => acc + (Number(c.valor_total) || 0), 0);
  const saidasDespesasOperacionaisPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "saida" && l.grupo_dfc === "operacional")
    .reduce((acc, l) => acc + l.valor, 0);

  const caixaOperacionalLiquido =
    entradasVendasPdv +
    entradasExtrasPagas -
    saidasTaxasPagamento -
    saidasComprasNotas -
    saidasDespesasOperacionaisPagas;

  const entradasInvestimentosPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "investimento")
    .reduce((acc, l) => acc + l.valor, 0);
  const saidasInvestimentosPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "saida" && l.grupo_dfc === "investimento")
    .reduce((acc, l) => acc + l.valor, 0);
  const caixaInvestimentosLiquido = entradasInvestimentosPagas - saidasInvestimentosPagas;

  const entradasFinanciamentoPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "entrada" && l.grupo_dfc === "financiamento")
    .reduce((acc, l) => acc + l.valor, 0);
  const saidasFinanciamentoPagas = lancsPagosPeriodo
    .filter((l) => l.tipo === "saida" && l.grupo_dfc === "financiamento")
    .reduce((acc, l) => acc + l.valor, 0);
  const caixaFinanciamentoLiquido = entradasFinanciamentoPagas - saidasFinanciamentoPagas;

  const variacaoLiquidaCaixa =
    caixaOperacionalLiquido + caixaInvestimentosLiquido + caixaFinanciamentoLiquido;
  const fundoTrocoCaixaAberto = currentShift?.abertura?.totalFundoTroco || 0;
  const saldoProjetadoCaixa = fundoTrocoCaixaAberto + variacaoLiquidaCaixa;

  const contasPagarPendentes = lancamentos
    .filter((l) => l.tipo === "saida" && l.status === "pendente")
    .reduce((acc, l) => acc + l.valor, 0);
  const contasReceberPendentes = lancamentos
    .filter((l) => l.tipo === "entrada" && l.status === "pendente")
    .reduce((acc, l) => acc + l.valor, 0);

  return {
    dre: {
      receitaBrutaPdv,
      outrasReceitasOperacionais,
      receitaBrutaTotal,
      taxasPagamentoEDelivery,
      receitaLiquida,
      cmvInsumos,
      custoEmbalagens,
      custoOperacionalDireto,
      cpvTotal,
      margemContribuicao,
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
      caixaFinanciamentoLiquido,
      variacaoLiquidaCaixa,
      fundoTrocoCaixaAberto,
      saldoProjetadoCaixa,
      contasPagarPendentes,
      contasReceberPendentes,
    },
  };
}
