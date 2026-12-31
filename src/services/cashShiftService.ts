import { BRAND_CONFIG } from "@/config/brand.config";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { VendaDetalhada } from "@/types/dashboard";
import { getActiveCompanyId } from "@/services/companyService";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";

function pushShiftToCloud(shift: CashShift): void {
  if (!checkIsSupabaseConfigured() || !supabase) return;
  const client = supabase;
  Promise.resolve(
    client.from("turnos_caixa").upsert({
      id: shift.id,
      empresa_id: shift.empresaId,
      operador_nome: shift.operadorNome,
      data_abertura: shift.dataAbertura,
      data_fechamento: shift.dataFechamento || null,
      status: shift.status,
      abertura: shift.abertura,
      fechamento: shift.fechamento || null,
      updated_at: new Date().toISOString(),
    })
  )
    .then((res: any) => {
      if (res?.error) {
        console.warn("Aviso ao sincronizar turno de caixa no Supabase:", res.error.message);
      }
    })
    .catch((err) => {
      console.warn("Falha ao sincronizar turno de caixa:", err);
    });
}

export function getCurrentShiftStorageKey(empresaId?: string): string {
  const compId = empresaId || getActiveCompanyId();
  return `${BRAND_CONFIG.storagePrefix}_current_cash_shift_${compId}_v2`;
}

export function getShiftHistoryStorageKey(empresaId?: string): string {
  const compId = empresaId || getActiveCompanyId();
  return `${BRAND_CONFIG.storagePrefix}_cash_shift_history_${compId}_v2`;
}

export interface CashShiftAbertura {
  dinheiroCedulas: number;
  moedas: number;
  maquininhaCartaoInicial: number;
  totalFundoTroco: number;
  observacoes?: string;
}

export interface CashShiftFechamento {
  dataFechamento: string;
  dinheiroCedulasInformado: number;
  moedasInformado: number;
  totalDinheiroInformado: number;
  maquininhaCartaoInformado: number;
  totalGeralInformado: number;

  // Vendas acumuladas durante o turno
  totalPedidosTurno: number;
  vendasDinheiro: number;
  vendasPix: number;
  vendasCartaoCredito: number;
  vendasCartaoDebito: number;
  totalVendidoTurno: number;

  // Balanço / Diferenças
  saldoEsperadoDinheiro: number;
  diferencaDinheiro: number; // sobra (+) ou falta (-)
  saldoEsperadoMaquininha: number;
  diferencaMaquininha: number;
  observacoesFechamento?: string;
}

export interface CashShift {
  id: string;
  empresaId: string; // Isolamento estrito multi-tenant obrigatório
  operadorNome: string;
  dataAbertura: string;
  dataFechamento?: string;
  status: "aberto" | "fechado";
  abertura: CashShiftAbertura;
  fechamento?: CashShiftFechamento;
}

export const RECOMMENDED_CASH_SHIFT_HOURS = 8;
export const MAX_CASH_SHIFT_HOURS = 24;

export interface ShiftDurationStatus {
  hoursElapsed: number;
  minutesElapsed: number;
  elapsedLabel: string;
  remainingHours: number;
  isOverRecommended8h: boolean;
  isExpired24h: boolean;
  expiresAtIso: string;
}

/**
 * Calcula o tempo decorrido do turno de caixa aberto.
 * Regra operacional: turno médio de 8h, com limite máximo obrigatório de 24h.
 */
export function getShiftDurationStatus(shift: CashShift | null | undefined): ShiftDurationStatus | null {
  if (!shift || shift.status !== "aberto") return null;
  const startMs = new Date(shift.dataAbertura).getTime();
  if (Number.isNaN(startMs)) return null;

  const diffMs = Math.max(0, Date.now() - startMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  const hoursElapsed = Math.floor(totalMinutes / 60);
  const minutesElapsed = totalMinutes % 60;
  const remainingHours = Math.max(0, Number(((MAX_CASH_SHIFT_HOURS * 60 - totalMinutes) / 60).toFixed(1)));
  const expiresAtIso = new Date(startMs + MAX_CASH_SHIFT_HOURS * 3600 * 1000).toISOString();

  return {
    hoursElapsed,
    minutesElapsed,
    elapsedLabel: `${hoursElapsed}h ${String(minutesElapsed).padStart(2, "0")}min`,
    remainingHours,
    isOverRecommended8h: totalMinutes >= RECOMMENDED_CASH_SHIFT_HOURS * 60,
    isExpired24h: totalMinutes >= MAX_CASH_SHIFT_HOURS * 60,
    expiresAtIso,
  };
}

// Obter turno de caixa atualmente aberto (estritamente isolado por empresa)
export function getCurrentShift(empresaId?: string): CashShift | null {
  const compId = empresaId || getActiveCompanyId();
  try {
    const key = getCurrentShiftStorageKey(compId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: CashShift = JSON.parse(raw);
    return parsed.status === "aberto" && parsed.empresaId === compId ? parsed : null;
  } catch {
    return null;
  }
}

// Obter histórico de fechamentos da empresa
export function getShiftHistory(empresaId?: string): CashShift[] {
  const compId = empresaId || getActiveCompanyId();
  try {
    const key = getShiftHistoryStorageKey(compId);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Abrir novo caixa / turno na empresa especificada
export function openCashShift(params: {
  empresaId?: string;
  operadorNome: string;
  dinheiroCedulas: number;
  moedas: number;
  maquininhaCartaoInicial: number;
  observacoes?: string;
}): CashShift {
  const compId = params.empresaId || getActiveCompanyId();
  const cedulas = Math.max(0, Number(params.dinheiroCedulas) || 0);
  const moedas = Math.max(0, Number(params.moedas) || 0);
  const maquininha = Math.max(0, Number(params.maquininhaCartaoInicial) || 0);
  const totalFundo = cedulas + moedas;

  const newShift: CashShift = {
    id: `shift-${Date.now()}`,
    empresaId: compId,
    operadorNome: params.operadorNome || "Operador de Caixa",
    dataAbertura: new Date().toISOString(),
    status: "aberto",
    abertura: {
      dinheiroCedulas: cedulas,
      moedas,
      maquininhaCartaoInicial: maquininha,
      totalFundoTroco: totalFundo,
      observacoes: params.observacoes,
    },
  };

  try {
    const key = getCurrentShiftStorageKey(compId);
    localStorage.setItem(key, JSON.stringify(newShift));
  } catch {
    // ignore
  }

  pushShiftToCloud(newShift);
  return newShift;
}

// Fechar caixa / turno e calcular balanço na empresa especificada
export function closeCashShift(params: {
  empresaId?: string;
  shiftId: string;
  dinheiroCedulas: number;
  moedas: number;
  maquininhaCartao: number;
  observacoes?: string;
  vendasDoTurno: VendaDetalhada[];
}): CashShift {
  const compId = params.empresaId || getActiveCompanyId();
  const current = getCurrentShift(compId);
  const shift = current && current.id === params.shiftId ? current : null;

  const cedulasInformado = Math.max(0, Number(params.dinheiroCedulas) || 0);
  const moedasInformado = Math.max(0, Number(params.moedas) || 0);
  const totalDinheiroInformado = cedulasInformado + moedasInformado;
  const maquininhaInformado = Math.max(0, Number(params.maquininhaCartao) || 0);
  const totalGeralInformado = totalDinheiroInformado + maquininhaInformado;

  // Filtrar vendas ocorridas desde a abertura deste turno E pertencentes a esta empresa
  const shiftStartTime = shift ? new Date(shift.dataAbertura).getTime() : 0;
  const vendasTurno = params.vendasDoTurno.filter(
    (v) =>
      v.status === "concluida" &&
      (!v.empresaId || v.empresaId === compId) &&
      new Date(v.data_venda).getTime() >= shiftStartTime
  );

  let vendasDinheiro = 0;
  let vendasPix = 0;
  let vendasCartaoCredito = 0;
  let vendasCartaoDebito = 0;

  vendasTurno.forEach((v) => {
    if (v.forma_pagamento === "Dinheiro") vendasDinheiro += v.valor_total;
    else if (v.forma_pagamento === "Pix") vendasPix += v.valor_total;
    else if (v.forma_pagamento === "Cartao_Credito") vendasCartaoCredito += v.valor_total;
    else if (v.forma_pagamento === "Cartao_Debito") vendasCartaoDebito += v.valor_total;
  });

  const totalVendidoTurno =
    vendasDinheiro + vendasPix + vendasCartaoCredito + vendasCartaoDebito;

  const fundoDinheiro = shift
    ? shift.abertura.dinheiroCedulas + shift.abertura.moedas
    : 0;
  const saldoEsperadoDinheiro = fundoDinheiro + vendasDinheiro;
  const diferencaDinheiro = totalDinheiroInformado - saldoEsperadoDinheiro;

  const maquininhaInicial = shift ? shift.abertura.maquininhaCartaoInicial : 0;
  const saldoEsperadoMaquininha =
    maquininhaInicial + vendasCartaoCredito + vendasCartaoDebito;
  const diferencaMaquininha = maquininhaInformado - saldoEsperadoMaquininha;

  const fechamentoData: CashShiftFechamento = {
    dataFechamento: new Date().toISOString(),
    dinheiroCedulasInformado: cedulasInformado,
    moedasInformado,
    totalDinheiroInformado,
    maquininhaCartaoInformado: maquininhaInformado,
    totalGeralInformado,
    totalPedidosTurno: vendasTurno.length,
    vendasDinheiro,
    vendasPix,
    vendasCartaoCredito,
    vendasCartaoDebito,
    totalVendidoTurno,
    saldoEsperadoDinheiro,
    diferencaDinheiro,
    saldoEsperadoMaquininha,
    diferencaMaquininha,
    observacoesFechamento: params.observacoes,
  };

  const closedShift: CashShift = {
    ...(shift || {
      id: params.shiftId,
      empresaId: compId,
      operadorNome: "Operador de Caixa",
      dataAbertura: new Date().toISOString(),
      abertura: {
        dinheiroCedulas: 0,
        moedas: 0,
        maquininhaCartaoInicial: 0,
        totalFundoTroco: 0,
      },
    }),
    dataFechamento: fechamentoData.dataFechamento,
    status: "fechado",
    fechamento: fechamentoData,
  };

  try {
    // Limpar caixa aberto atual da empresa
    const key = getCurrentShiftStorageKey(compId);
    localStorage.removeItem(key);

    // Salvar no histórico da empresa
    const history = getShiftHistory(compId);
    history.unshift(closedShift);
    const histKey = getShiftHistoryStorageKey(compId);
    localStorage.setItem(
      histKey,
      JSON.stringify(history.slice(0, 50))
    );
  } catch {
    // ignore
  }

  pushShiftToCloud(closedShift);
  return closedShift;
}

/**
 * Sincronização Bidirecional da tabela `turnos_caixa` com o Supabase (estritamente isolada por empresa_id).
 * Garante que caixas abertos/fechados no celular apareçam no notebook e vice-versa.
 */
export async function syncCashShiftsWithSupabase(empresaId?: string): Promise<{
  currentShift: CashShift | null;
  history: CashShift[];
  synced: boolean;
}> {
  const compId = empresaId || getActiveCompanyId();
  const localCurrent = getCurrentShift(compId);
  const localHistory = getShiftHistory(compId);

  if (!checkIsSupabaseConfigured() || !supabase) {
    return { currentShift: localCurrent, history: localHistory, synced: false };
  }

  try {
    const { data, error } = await supabase
      .from("turnos_caixa")
      .select("*")
      .eq("empresa_id", compId)
      .order("data_abertura", { ascending: false })
      .limit(60);

    if (error || !Array.isArray(data)) {
      return { currentShift: localCurrent, history: localHistory, synced: false };
    }

    const remoteMap = new Map<string, CashShift>();
    for (const r of data) {
      if (r.empresa_id !== compId) continue;
      remoteMap.set(r.id, {
        id: String(r.id),
        empresaId: String(r.empresa_id),
        operadorNome: String(r.operador_nome || "Operador de Caixa"),
        dataAbertura: String(r.data_abertura || new Date().toISOString()),
        dataFechamento: r.data_fechamento ? String(r.data_fechamento) : undefined,
        status: r.status === "aberto" ? "aberto" : "fechado",
        abertura: (r.abertura || {
          dinheiroCedulas: 0,
          moedas: 0,
          maquininhaCartaoInicial: 0,
          totalFundoTroco: 0,
        }) as CashShiftAbertura,
        fechamento: (r.fechamento || undefined) as CashShiftFechamento | undefined,
      });
    }

    // Fonte Única de Verdade (Cloud-First): espelha exatamente os turnos oficiais do Supabase
    // (abertura e fechamento já gravam diretamente na nuvem)
    const merged = Array.from(remoteMap.values()).sort(
      (a, b) => new Date(b.dataAbertura).getTime() - new Date(a.dataAbertura).getTime()
    );

    const openShift = merged.find((s) => s.status === "aberto") || null;
    const closedHistory = merged.filter((s) => s.status === "fechado").slice(0, 50);

    try {
      const curKey = getCurrentShiftStorageKey(compId);
      if (openShift) {
        localStorage.setItem(curKey, JSON.stringify(openShift));
      } else {
        localStorage.removeItem(curKey);
      }
      localStorage.setItem(
        getShiftHistoryStorageKey(compId),
        JSON.stringify(closedHistory)
      );
    } catch {
      // ignore
    }

    return { currentShift: openShift, history: closedHistory, synced: true };
  } catch (err) {
    console.warn("Erro ao sincronizar turnos de caixa com Supabase:", err);
    return { currentShift: localCurrent, history: localHistory, synced: false };
  }
}

// Formatar relatório de fechamento de caixa para WhatsApp / Impressão estilo Cupom Fiscal
export function formatShiftClosingReport(shift: CashShift): string {
  if (!shift.fechamento) return "";

  const f = shift.fechamento;
  const a = shift.abertura;
  const dataAberturaFmt = formatDateTime(shift.dataAbertura);
  const dataFechamentoFmt = formatDateTime(f.dataFechamento);
  const shortId = (shift.id.length > 8 ? shift.id.slice(-6) : shift.id).toUpperCase();

  const diffDinheiroLabel =
    f.diferencaDinheiro === 0
      ? "✅ CONFERÊNCIA EXATA (R$ 0,00)"
      : f.diferencaDinheiro > 0
      ? `🟢 SOBRA DE CAIXA: +${formatCurrency(f.diferencaDinheiro)}`
      : `🔴 FALTA DE CAIXA: ${formatCurrency(f.diferencaDinheiro)}`;

  const diffMaqLabel =
    f.diferencaMaquininha === 0
      ? "✅ CONFERÊNCIA EXATA (R$ 0,00)"
      : f.diferencaMaquininha > 0
      ? `🟢 SOBRA NA MAQUININHA: +${formatCurrency(f.diferencaMaquininha)}`
      : `🔴 FALTA NA MAQUININHA: ${formatCurrency(f.diferencaMaquininha)}`;

  return `🧾 *${BRAND_CONFIG.companyName.toUpperCase()}*
_${BRAND_CONFIG.tagline}_
================================
*FECHAMENTO DE CAIXA — NÃO FISCAL*
*Turno ID:* #${shortId}
*Operador:* ${shift.operadorNome}
*Abertura:* ${dataAberturaFmt}
*Fechamento:* ${dataFechamentoFmt}
--------------------------------
*1. FUNDO DE TROCO INICIAL:*
  • Cédulas em Dinheiro: ${formatCurrency(a.dinheiroCedulas)}
  • Moedas em Gaveta: ${formatCurrency(a.moedas)}
  • Total Fundo Inicial: *${formatCurrency(a.totalFundoTroco)}*
  • Saldo Maquininha Inicial: ${formatCurrency(a.maquininhaCartaoInicial)}
--------------------------------
*2. VENDAS DO TURNO (${f.totalPedidosTurno} pedidos):*
  • 💵 Dinheiro Físico: ${formatCurrency(f.vendasDinheiro)}
  • ⚡ Pix Stone OpenBank: ${formatCurrency(f.vendasPix)}
  • 💳 Cartão de Crédito: ${formatCurrency(f.vendasCartaoCredito)}
  • 💳 Cartão de Débito: ${formatCurrency(f.vendasCartaoDebito)}
  *TOTAL VENDIDO NO TURNO:* *${formatCurrency(f.totalVendidoTurno)}*
--------------------------------
*3. CONFERÊNCIA FÍSICA (GAVETA):*
  • Cédulas Contadas: ${formatCurrency(f.dinheiroCedulasInformado)}
  • Moedas Contadas: ${formatCurrency(f.moedasInformado)}
  • Total Dinheiro Apurado: *${formatCurrency(f.totalDinheiroInformado)}*
  • Saldo Teórico Esperado: ${formatCurrency(f.saldoEsperadoDinheiro)}
  👉 *BALANÇO DINHEIRO:* *${diffDinheiroLabel}*
--------------------------------
*4. CONFERÊNCIA MAQUININHA STONE/TON:*
  • Total Informado da Maquininha: *${formatCurrency(f.maquininhaCartaoInformado)}*
  • Saldo Teórico Esperado: ${formatCurrency(f.saldoEsperadoMaquininha)}
  👉 *BALANÇO MAQUININHA:* *${diffMaqLabel}*
================================
${f.observacoesFechamento ? `📝 *Observações:* ${f.observacoesFechamento}\n================================\n` : ""}✨ *Conferência de Caixa registrada no sistema.*
Conferido por: *${shift.operadorNome}*
--------------------------------
_Desenvolvido por:_
*PereiraLabs*
_Divisão de Tecnologia e IA_
_Louzada & Pereira - Soluções Digitais_`.trim();
}
