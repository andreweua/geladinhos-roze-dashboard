import jsPDF from "jspdf";
import {
  CompanyFiscalConfig,
  CompleteFinancialStatements,
  CONTA_FINANCEIRA_LABELS,
  inferContaFinanceira,
  LancamentoFinanceiro,
  MeiAnnualSummary,
} from "@/services/financeService";
import { getLocalSnapshot } from "@/services/dataService";
import { getCustomBrandConfig } from "@/config/brand.config";
import { DateFilterRange } from "@/types/dashboard";
import { formatCurrency } from "@/lib/utils";

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

function fmtMoneyPlain(val: number): string {
  return Number(val || 0).toFixed(2).replace(".", ",");
}

function toCleanSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * 1. PLANILHA EXCEL / CSV DO CONTADOR (14 colunas oficiais)
 * Colunas: Data, Data_Competencia, Data_Pagamento, Tipo, Classificacao_DRE, Categoria,
 *          Descricao, Valor_Bruto, Taxas, Valor_Liquido, Forma_Pagamento, Conta_Financeira,
 *          Status, CPF_CNPJ
 */
export function downloadAccountantCsv(
  empresaId: string,
  empresaNome: string,
  lancamentos: LancamentoFinanceiro[],
  dateFilter: DateFilterRange,
  fiscalConfig: CompanyFiscalConfig
): void {
  const startYmd = toYmd(dateFilter.startDate);
  const endYmd = toYmd(dateFilter.endDate);
  const snapshot = getLocalSnapshot(empresaId);

  const header = [
    "Data",
    "Data_Competencia",
    "Data_Pagamento",
    "Tipo",
    "Classificacao_DRE",
    "Categoria",
    "Descricao",
    "Valor_Bruto",
    "Taxas",
    "Valor_Liquido",
    "Forma_Pagamento",
    "Conta_Financeira",
    "Status",
    "CPF_CNPJ",
  ];

  const rows: string[][] = [];

  // Vendas confirmadas do PDV no período
  const vendas = (snapshot.vendas || []).filter(
    (v) =>
      v.status !== "cancelada" &&
      v.status !== "pendente" &&
      String(v.data_venda).split("T")[0] >= startYmd &&
      String(v.data_venda).split("T")[0] <= endYmd
  );

  const tonRates = getCustomBrandConfig().tonConfig?.rates || {
    Pix: 0,
    Dinheiro: 0,
    Cartao_Debito: 1.39,
    Cartao_Credito: 3.2,
  };

  for (const v of vendas) {
    const dt = String(v.data_venda).split("T")[0];
    const bruto = Number(v.valor_total) || 0;
    const rate = Number(tonRates[v.forma_pagamento] || 0);
    const taxa = Number((bruto * (rate / 100)).toFixed(2));
    const liquido = Number((bruto - taxa).toFixed(2));
    const conta = inferContaFinanceira(v.forma_pagamento);
    rows.push([
      dt,
      dt,
      dt,
      "Entrada",
      "Receita Bruta de Vendas (PDV)",
      `Venda PDV (${v.canal_venda || "Balcao"})`,
      `Pedido ${v.id.slice(-8)} - ${v.cliente_nome || "Consumidor"}`,
      fmtMoneyPlain(bruto),
      fmtMoneyPlain(taxa),
      fmtMoneyPlain(liquido),
      v.forma_pagamento,
      CONTA_FINANCEIRA_LABELS[conta],
      "Pago",
      fiscalConfig.cnpj || "",
    ]);
  }

  // Lançamentos financeiros (por competência ou pagamento no período)
  const lancs = lancamentos.filter((l) => {
    const compIn = l.data_vencimento >= startYmd && l.data_vencimento <= endYmd;
    const pagIn = Boolean(
      l.data_pagamento && l.data_pagamento >= startYmd && l.data_pagamento <= endYmd
    );
    return compIn || pagIn;
  });

  for (const l of lancs) {
    const conta = l.conta_financeira || inferContaFinanceira(l.forma_pagamento);
    const classif =
      l.grupo_dfc === "investimento"
        ? "Investimento (DFC)"
        : l.grupo_dfc === "financiamento"
        ? "Financiamento / Socios (DFC)"
        : l.tipo === "entrada"
        ? "Outras Receitas Operacionais (DRE)"
        : "Despesa Fixa / Operacional (DRE)";

    rows.push([
      l.data_vencimento,
      l.data_vencimento,
      l.status === "pago" ? l.data_pagamento || l.data_vencimento : "",
      l.tipo === "entrada" ? "Entrada" : "Saida",
      classif,
      l.categoria,
      l.descricao,
      fmtMoneyPlain(l.valor),
      "0,00",
      fmtMoneyPlain(l.valor),
      l.forma_pagamento,
      CONTA_FINANCEIRA_LABELS[conta],
      l.status === "pago" ? "Pago" : "Pendente",
      l.cpf_cnpj || fiscalConfig.cnpj || "",
    ]);
  }

  rows.sort((a, b) => a[0].localeCompare(b[0]));

  const csvContent =
    "\uFEFF" +
    [header, ...rows].map((r) => r.map(escapeCsvCell).join(";")).join("\r\n");

  const slug = toCleanSlug(empresaNome);
  triggerBlobDownload(
    new Blob([csvContent], { type: "text/csv;charset=utf-8;" }),
    `fechamento-contador-${slug}-${startYmd}_a_${endYmd}.csv`
  );
}

/**
 * 2. ARQUIVO BANCÁRIO .OFX (EXCLUSIVO PARA MOVIMENTAÇÕES PAGAS NA CONTA_BANCARIA)
 */
export function downloadBankOfx(
  empresaId: string,
  empresaNome: string,
  lancamentos: LancamentoFinanceiro[],
  dateFilter: DateFilterRange
): void {
  const startYmd = toYmd(dateFilter.startDate);
  const endYmd = toYmd(dateFilter.endDate);
  const snapshot = getLocalSnapshot(empresaId);

  const txns: Array<{
    id: string;
    date: string;
    amount: number;
    type: "CREDIT" | "DEBIT";
    memo: string;
  }> = [];

  // Vendas Pix liquidadas na conta bancária
  const vendasPix = (snapshot.vendas || []).filter(
    (v) =>
      v.status !== "cancelada" &&
      v.status !== "pendente" &&
      v.forma_pagamento === "Pix" &&
      String(v.data_venda).split("T")[0] >= startYmd &&
      String(v.data_venda).split("T")[0] <= endYmd
  );
  for (const v of vendasPix) {
    const dt = String(v.data_venda).split("T")[0].replace(/-/g, "");
    txns.push({
      id: `PIX-${v.id}`,
      date: dt,
      amount: Number(v.valor_total) || 0,
      type: "CREDIT",
      memo: `PIX PDV ${v.cliente_nome || "Cliente"}`,
    });
  }

  // Lançamentos PAGOS na CONTA_BANCARIA
  const bankLancs = lancamentos.filter((l) => {
    if (l.status !== "pago") return false;
    const conta = l.conta_financeira || inferContaFinanceira(l.forma_pagamento);
    if (conta !== "CONTA_BANCARIA") return false;
    const dt = (l.data_pagamento || l.data_vencimento).split("T")[0];
    return dt >= startYmd && dt <= endYmd;
  });

  for (const l of bankLancs) {
    const dt = (l.data_pagamento || l.data_vencimento).split("T")[0].replace(/-/g, "");
    txns.push({
      id: l.id,
      date: dt,
      amount: l.tipo === "entrada" ? l.valor : -l.valor,
      type: l.tipo === "entrada" ? "CREDIT" : "DEBIT",
      memo: `${l.categoria} - ${l.descricao}`.slice(0, 60),
    });
  }

  const nowOfx = toYmd(new Date()).replace(/-/g, "") + "120000";
  const dtStart = startYmd.replace(/-/g, "") + "000000";
  const dtEnd = endYmd.replace(/-/g, "") + "235959";

  const stmtrns = txns
    .map(
      (t) => `<STMTTRN>
<TRNTYPE>${t.type}
<DTPOSTED>${t.date}120000
<TRNAMT>${t.amount.toFixed(2)}
<FITID>${t.id}
<MEMO>${t.memo.replace(/[<>&]/g, "")}
</STMTTRN>`
    )
    .join("\n");

  const ofx = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:UTF-8
CHARSET:NONE
COMPRESSION:NONE
OLDFILEUID:NONE
NEWFILEUID:NONE

<OFX>
<SIGNONMSGSRSV1>
<SONRS>
<STATUS><CODE>0<SEVERITY>INFO</STATUS>
<DTSERVER>${nowOfx}
<LANGUAGE>POR
</SONRS>
</SIGNONMSGSRSV1>
<BANKMSGSRSV1>
<STMTTRNRS>
<TRNUID>1
<STATUS><CODE>0<SEVERITY>INFO</STATUS>
<STMTRS>
<CURDEF>BRL
<BANKACCTFROM>
<BANKID>000
<ACCTID>${empresaId}
<ACCTTYPE>CHECKING
</BANKACCTFROM>
<BANKTRANLIST>
<DTSTART>${dtStart}
<DTEND>${dtEnd}
${stmtrns}
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;

  const slug = toCleanSlug(empresaNome);
  triggerBlobDownload(
    new Blob([ofx], { type: "application/x-ofx;charset=utf-8;" }),
    `extrato-bancario-${slug}-${startYmd}_a_${endYmd}.ofx`
  );
}

/**
 * 3. RELATÓRIO PDF CONSOLIDADO DO CONTADOR (DRE Competência + DFC Caixa + Anexo X MEI)
 */
export function downloadAccountantPdf(
  empresaNome: string,
  statements: CompleteFinancialStatements,
  dateFilter: DateFilterRange,
  fiscalConfig: CompanyFiscalConfig,
  meiSummary?: MeiAnnualSummary
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  let y = 16;

  const periodStr = `${dateFilter.startDate.toLocaleDateString("pt-BR")} a ${dateFilter.endDate.toLocaleDateString("pt-BR")}`;

  // Cabeçalho
  doc.setFillColor(159, 18, 57);
  doc.rect(0, 0, pageW, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("FECHAMENTO MENSAL CONTABIL (DRE & DFC)", 14, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    `${empresaNome}${fiscalConfig.cnpj ? ` | CNPJ: ${fiscalConfig.cnpj}` : ""} | Regime: ${fiscalConfig.regime_tributario}`,
    14,
    18.5
  );
  doc.text(`Periodo: ${periodStr} | Gerado em: ${new Date().toLocaleDateString("pt-BR")}`, 14, 24);

  doc.setTextColor(15, 23, 42);
  y = 36;

  const addSectionTitle = (title: string) => {
    if (y > 265) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(159, 18, 57);
    doc.text(title, 14, y);
    y += 2;
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y, pageW - 14, y);
    y += 5;
    doc.setTextColor(15, 23, 42);
  };

  const addRow = (label: string, val: number, bold = false, pctBase?: number) => {
    if (y > 278) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(9.2);
    doc.text(label, 14, y);
    const valStr = formatCurrency(val);
    doc.text(valStr, pageW - 36, y, { align: "right" });
    if (pctBase !== undefined) {
      const pct = pctBase > 0 ? `${((val / pctBase) * 100).toFixed(1)}%` : "0,0%";
      doc.text(pct, pageW - 14, y, { align: "right" });
    }
    y += 5.3;
  };

  const { dre, dfc } = statements;

  addSectionTitle("1. DRE — DEMONSTRATIVO DE RESULTADO (REGIME DE COMPETENCIA - NBC TG 1000)");
  addRow("(+) Receita Bruta de Vendas (PDV)", dre.receitaBrutaPdv, true, dre.receitaBrutaTotal);
  if (dre.outrasReceitasOperacionais > 0) {
    addRow("(+) Outras Receitas Operacionais", dre.outrasReceitasOperacionais, false, dre.receitaBrutaTotal);
  }
  if (dre.impostosSobreVendas > 0) {
    addRow(
      `(-) Deducoes: Impostos s/ Vendas (Simples ${dre.aliquotaSimplesAplicada}%)`,
      -dre.impostosSobreVendas,
      false,
      dre.receitaBrutaTotal
    );
  }
  addRow("(=) RECEITA LIQUIDA", dre.receitaLiquida, true, dre.receitaBrutaTotal);
  addRow("(-) CMV — Insumos das Fichas Tecnicas", -dre.cmvInsumos, false, dre.receitaBrutaTotal);
  addRow("(-) Embalagens & Adesivos", -dre.custoEmbalagens, false, dre.receitaBrutaTotal);
  addRow("(-) Custo Operacional Direto (Producao)", -dre.custoOperacionalDireto, false, dre.receitaBrutaTotal);
  addRow("(=) LUCRO BRUTO", dre.lucroBruto, true, dre.receitaBrutaTotal);
  addRow(
    "(-) Despesas Variaveis Comerciais (Taxas Maquininha / Delivery)",
    -dre.taxasPagamentoEDelivery,
    false,
    dre.receitaBrutaTotal
  );
  addRow("(=) MARGEM DE CONTRIBUICAO", dre.margemContribuicao, true, dre.receitaBrutaTotal);
  if (dre.proLaboreTotal > 0) {
    addRow("(-) Pro-labore (Remuneracao Socio)", -dre.proLaboreTotal, false, dre.receitaBrutaTotal);
  }
  if (dre.dasMeiFixoTotal > 0) {
    addRow("(-) DAS-MEI (Tributo Fixo Mensal)", -dre.dasMeiFixoTotal, false, dre.receitaBrutaTotal);
  }
  if (dre.cortesiasFidelidadeCusto > 0) {
    addRow(
      "(-) Bonificacoes / Cortesias / Fidelidade (10+1)",
      -dre.cortesiasFidelidadeCusto,
      false,
      dre.receitaBrutaTotal
    );
  }
  if (dre.perdasQuebrasTotal > 0) {
    addRow("(-) Perdas / Quebras / Desperdicio", -dre.perdasQuebrasTotal, false, dre.receitaBrutaTotal);
  }
  for (const cat of dre.despesasFixasPorCategoria) {
    addRow(`(-) Despesa Fixa: ${cat.categoria}`, -cat.valor, false, dre.receitaBrutaTotal);
  }
  addRow("(=) LUCRO LIQUIDO DO EXERCICIO", dre.lucroLiquidoReal, true, dre.receitaBrutaTotal);

  y += 4;
  addSectionTitle("2. DFC — FLUXO DE CAIXA (METODO DIRETO / REGIME DE CAIXA)");
  addRow("1. Caixa Liquido das Atividades Operacionais", dfc.caixaOperacionalLiquido, true);
  addRow("2. Caixa Liquido das Atividades de Investimento", dfc.caixaInvestimentosLiquido, true);
  addRow(
    "3. Caixa Liquido de Financiamento & Socios (incl. Distribuicao de Lucros)",
    dfc.caixaFinanciamentoLiquido,
    true
  );
  addRow("(=) Variacao Liquida de Caixa no Periodo (1 + 2 + 3)", dfc.variacaoLiquidaCaixa, true);
  y += 2;
  addRow("  Saldo — Caixa Fisico (Gaveta + Fundo de Troco)", dfc.saldoCaixaFisico, false);
  addRow("  Saldo — Conta Bancaria (Pix / Transferencias / Boletos)", dfc.saldoContaBancaria, false);
  addRow("  Saldo — Adquirente (A Receber Cartoes)", dfc.saldoAdquirenteAReceber, false);
  addRow("(=) SALDO TOTAL CONSOLIDADO", dfc.saldoProjetadoCaixa, true);

  if (fiscalConfig.regime_tributario === "MEI" && meiSummary) {
    y += 4;
    addSectionTitle(
      `3. AREA MEI — RELATORIO MENSAL RECEITAS BRUTAS (ANEXO X CGSN 140/2018 • ${meiSummary.mesReferencia})`
    );
    addRow("Comercio / Industria — Com Emissao de NF", meiSummary.relatorioMensal.comercioComNf);
    addRow("Comercio / Industria — Sem Emissao de NF", meiSummary.relatorioMensal.comercioSemNf);
    addRow("Prestacao de Servicos — Com Emissao de NF", meiSummary.relatorioMensal.servicosComNf);
    addRow("Prestacao de Servicos — Sem Emissao de NF", meiSummary.relatorioMensal.servicosSemNf);
    addRow("(=) TOTAL DE RECEITAS BRUTAS NO MES", meiSummary.relatorioMensal.totalMes, true);
    addRow(
      `Acumulado Anual MEI (${meiSummary.ano}) — ${meiSummary.percentualTeto}% do teto de ${formatCurrency(meiSummary.tetoAnual)}`,
      meiSummary.receitaBrutaAnual,
      true
    );
  }

  // Rodapé institucional
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "PereiraLabs - Divisao de Tecnologia e IA | Louzada & Pereira - Solucoes Digitais",
    pageW / 2,
    290,
    { align: "center" }
  );

  const slug = toCleanSlug(empresaNome);
  doc.save(`fechamento-contabil-${slug}-${toYmd(dateFilter.startDate)}.pdf`);
}

/**
 * 4. RELATÓRIO MENSAL DAS RECEITAS BRUTAS MEI (Anexo X da Resolução CGSN nº 140/2018)
 */
export function downloadMeiMonthlyReportPdf(
  empresaNome: string,
  responsavel: string,
  fiscalConfig: CompanyFiscalConfig,
  mei: MeiAnnualSummary
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("RELATORIO MENSAL DAS RECEITAS BRUTAS — MEI", pageW / 2, 18, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("(Modelo conforme Anexo X da Resolucao CGSN n. 140/2018 — Arquivar por 5 anos)", pageW / 2, 24, {
    align: "center",
  });

  doc.setDrawColor(148, 163, 184);
  doc.rect(14, 29, pageW - 28, 44);
  doc.setFontSize(9);
  const razao = fiscalConfig.razao_social || empresaNome;
  const fantasia = fiscalConfig.nome_fantasia ? ` (${fiscalConfig.nome_fantasia})` : "";
  const titular = fiscalConfig.titular_nome || responsavel || "Titular MEI";
  doc.text(`CNPJ: ${fiscalConfig.cnpj || "Nao informado"}   |   IE: ${fiscalConfig.inscricao_estadual || "Isento/N.I."}   |   IM: ${fiscalConfig.inscricao_municipal || "N.I."}`, 18, 35.5);
  doc.text(`Empreendedor / Razao Social: ${razao}${fantasia}`.slice(0, 92), 18, 42);
  doc.text(`Titular: ${titular}${fiscalConfig.titular_cpf ? `   |   CPF: ${fiscalConfig.titular_cpf}` : ""}`, 18, 48.5);
  doc.text(`CNAE Principal: ${(fiscalConfig.cnae_principal || "Nao informado").slice(0, 76)}`, 18, 55);
  doc.text(`Endereco: ${(fiscalConfig.endereco_completo || "Nao informado").slice(0, 82)}`, 18, 61.5);
  doc.text(`Periodo de Apuracao (Mes/Ano): ${mei.mesReferencia.split("-").reverse().join("/")}`, 18, 68);

  let y = 80;
  const drawBlock = (title: string, items: Array<[string, number]>) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y, pageW - 28, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(title, 18, y + 5.5);
    y += 12;

    doc.setFont("helvetica", "normal");
    for (const [lbl, val] of items) {
      doc.text(lbl, 18, y);
      doc.text(formatCurrency(val), pageW - 18, y, { align: "right" });
      y += 6.5;
    }
    y += 4;
  };

  drawBlock("I — RECEITA BRUTA MENSAL — REVENDA DE MERCADORIAS / COMERCIO / INDUSTRIA", [
    ["Com dispensa de emissao de documento fiscal (Sem NF)", mei.relatorioMensal.comercioSemNf],
    ["Com documento fiscal emitido (Com NF)", mei.relatorioMensal.comercioComNf],
    [
      "Total das receitas de Comercio / Industria (I)",
      mei.relatorioMensal.comercioSemNf + mei.relatorioMensal.comercioComNf,
    ],
  ]);

  drawBlock("II — RECEITA BRUTA MENSAL — PRESTACAO DE SERVICOS", [
    ["Com dispensa de emissao de documento fiscal (Sem NF)", mei.relatorioMensal.servicosSemNf],
    ["Com documento fiscal emitido (Com NF)", mei.relatorioMensal.servicosComNf],
    [
      "Total das receitas de Servicos (II)",
      mei.relatorioMensal.servicosSemNf + mei.relatorioMensal.servicosComNf,
    ],
  ]);

  doc.setFillColor(254, 242, 242);
  doc.rect(14, y, pageW - 28, 12, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("III — TOTAL GERAL DAS RECEITAS BRUTAS NO MES (I + II):", 18, y + 7.5);
  doc.text(formatCurrency(mei.relatorioMensal.totalMes), pageW - 18, y + 7.5, { align: "right" });

  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    `Faturamento Acumulado no Ano (${mei.ano}): ${formatCurrency(mei.receitaBrutaAnual)} (${mei.percentualTeto}% do teto anual de ${formatCurrency(mei.tetoAnual)}).`,
    14,
    y
  );

  y += 24;
  doc.text(`Local e Data: ____________________________, ____/____/${mei.ano}`, 14, y);
  y += 18;
  doc.line(55, y, 155, y);
  doc.text("Assinatura do Empresario Individual (MEI)", pageW / 2, y + 5, { align: "center" });

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "PereiraLabs - Divisao de Tecnologia e IA | Louzada & Pereira - Solucoes Digitais",
    pageW / 2,
    290,
    { align: "center" }
  );

  doc.save(`relatorio-mensal-mei-${mei.mesReferencia}.pdf`);
}
