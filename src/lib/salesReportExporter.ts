import jsPDF from "jspdf";
import { getLocalSnapshot } from "@/services/dataService";
import { formatCurrency, PAYMENT_METHOD_LABELS } from "@/lib/utils";
import { PaymentMethod } from "@/types/dashboard";

export interface DetailedSaleRow {
  id: string;
  codigoCurto: string;
  dataIso: string;
  dataFormatada: string;
  cliente: string;
  canal: string;
  formaPagamento: PaymentMethod;
  formaLabel: string;
  status: "concluida" | "cancelada" | "pendente";
  itensResumo: string;
  quantidadeTotal: number;
  valorTotal: number;
  custoEstimado: number;
  lucroEstimado: number;
  isCortesia: boolean;
}

export interface MonthlySalesReportData {
  yearMonth: string; // YYYY-MM
  mesLabel: string; // MM/YYYY
  totalPedidos: number;
  totalUnidades: number;
  faturamentoBruto: number;
  ticketMedio: number;
  custoTotalEstimado: number;
  lucroEstimado: number;
  margemPct: number;
  estornosQtd: number;
  estornosValor: number;
  cortesiasUnidades: number;
  porFormaPagamento: Array<{ forma: string; pedidos: number; valor: number; pct: number }>;
  porCanal: Array<{ canal: string; pedidos: number; valor: number; pct: number }>;
  rankingProdutos: Array<{ nome: string; quantidade: number; receita: number; pct: number }>;
  porDia: Array<{ dia: string; pedidos: number; unidades: number; valor: number }>;
}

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

function csvCell(val: string | number | undefined | null): string {
  return `"${String(val ?? "").replace(/"/g, '""')}"`;
}

function moneyCsv(val: number): string {
  return Number(val || 0).toFixed(2).replace(".", ",");
}

/**
 * Monta as linhas detalhadas de vendas da empresa no intervalo [startYmd, endYmd].
 */
export function buildDetailedSalesRows(
  empresaId: string,
  startYmd: string,
  endYmd: string
): DetailedSaleRow[] {
  const snap = getLocalSnapshot(empresaId);
  const prodMap = new Map(
    (snap.produtos || []).map((p) => [
      p.id,
      { nome: p.nome, custo: Number(p.custo_estimado) || 0 },
    ])
  );
  const itemsBySale = new Map<string, typeof snap.itensVenda>();
  for (const it of snap.itensVenda || []) {
    const arr = itemsBySale.get(it.venda_id) || [];
    arr.push(it);
    itemsBySale.set(it.venda_id, arr);
  }

  return (snap.vendas || [])
    .filter((v) => {
      const ymd = String(v.data_venda).split("T")[0];
      return ymd >= startYmd && ymd <= endYmd;
    })
    .map((v) => {
      const itens = itemsBySale.get(v.id) || [];
      const quantidadeTotal = itens.reduce((a, i) => a + (Number(i.quantidade) || 0), 0);
      const custoEstimado = Number(
        itens
          .reduce(
            (a, i) => a + (prodMap.get(i.produto_id)?.custo || 0) * (Number(i.quantidade) || 0),
            0
          )
          .toFixed(2)
      );
      const valorTotal = Number(v.valor_total) || 0;
      const isCortesia = itens.some((i) => Number(i.preco_unitario) === 0 && Number(i.quantidade) > 0);
      const itensResumo =
        itens
          .map((i) => `${i.quantidade}x ${prodMap.get(i.produto_id)?.nome || i.produto_id}`)
          .join(", ") || "—";

      const dt = new Date(v.data_venda);
      const dataFormatada = Number.isNaN(dt.getTime())
        ? String(v.data_venda)
        : dt.toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });

      const status: DetailedSaleRow["status"] =
        v.status === "cancelada"
          ? "cancelada"
          : v.status === "pendente"
          ? "pendente"
          : "concluida";

      return {
        id: v.id,
        codigoCurto: v.pix_txid || v.id.slice(-8).toUpperCase(),
        dataIso: String(v.data_venda),
        dataFormatada,
        cliente: v.cliente_nome || "Consumidor Balcão",
        canal: v.canal_venda || "Balcao",
        formaPagamento: v.forma_pagamento,
        formaLabel: PAYMENT_METHOD_LABELS[v.forma_pagamento] || v.forma_pagamento,
        status,
        itensResumo,
        quantidadeTotal,
        valorTotal,
        custoEstimado,
        lucroEstimado: Number((valorTotal - custoEstimado).toFixed(2)),
        isCortesia,
      };
    })
    .sort((a, b) => b.dataIso.localeCompare(a.dataIso));
}

/**
 * Consolida o Relatório Mensal de Vendas (`YYYY-MM`) com KPIs, Formas de Pagamento, Canais,
 * Ranking de Sabores e Evolução Dia a Dia.
 */
export function buildMonthlySalesReport(
  empresaId: string,
  yearMonth: string
): MonthlySalesReportData {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  const startYmd = `${y}-${String(m).padStart(2, "0")}-01`;
  const endYmd = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const allRows = buildDetailedSalesRows(empresaId, startYmd, endYmd);
  const validRows = allRows.filter((r) => r.status === "concluida");
  const canceledRows = allRows.filter((r) => r.status === "cancelada");

  const snap = getLocalSnapshot(empresaId);
  const prodNameMap = new Map((snap.produtos || []).map((p) => [p.id, p.nome]));
  const validIds = new Set(validRows.map((r) => r.id));

  const totalPedidos = validRows.length;
  const totalUnidades = validRows.reduce((a, r) => a + r.quantidadeTotal, 0);
  const faturamentoBruto = Number(validRows.reduce((a, r) => a + r.valorTotal, 0).toFixed(2));
  const custoTotalEstimado = Number(validRows.reduce((a, r) => a + r.custoEstimado, 0).toFixed(2));
  const lucroEstimado = Number((faturamentoBruto - custoTotalEstimado).toFixed(2));
  const ticketMedio = totalPedidos > 0 ? Number((faturamentoBruto / totalPedidos).toFixed(2)) : 0;
  const margemPct =
    faturamentoBruto > 0 ? Number(((lucroEstimado / faturamentoBruto) * 100).toFixed(1)) : 0;

  const estornosQtd = canceledRows.length;
  const estornosValor = Number(canceledRows.reduce((a, r) => a + r.valorTotal, 0).toFixed(2));

  // Formas de pagamento
  const payMap = new Map<string, { pedidos: number; valor: number }>();
  const canalMap = new Map<string, { pedidos: number; valor: number }>();
  const dayMap = new Map<string, { pedidos: number; unidades: number; valor: number }>();

  for (const r of validRows) {
    const pCur = payMap.get(r.formaLabel) || { pedidos: 0, valor: 0 };
    pCur.pedidos += 1;
    pCur.valor += r.valorTotal;
    payMap.set(r.formaLabel, pCur);

    const cCur = canalMap.get(r.canal) || { pedidos: 0, valor: 0 };
    cCur.pedidos += 1;
    cCur.valor += r.valorTotal;
    canalMap.set(r.canal, cCur);

    const dKey = r.dataIso.split("T")[0];
    const dCur = dayMap.get(dKey) || { pedidos: 0, unidades: 0, valor: 0 };
    dCur.pedidos += 1;
    dCur.unidades += r.quantidadeTotal;
    dCur.valor += r.valorTotal;
    dayMap.set(dKey, dCur);
  }

  // Ranking de produtos e cortesias
  const prodRankMap = new Map<string, { quantidade: number; receita: number }>();
  let cortesiasUnidades = 0;

  for (const it of snap.itensVenda || []) {
    if (!validIds.has(it.venda_id)) continue;
    const qty = Number(it.quantidade) || 0;
    const price = Number(it.preco_unitario) || 0;
    if (price === 0 && qty > 0) cortesiasUnidades += qty;

    const nome = prodNameMap.get(it.produto_id) || it.produto_id;
    const cur = prodRankMap.get(nome) || { quantidade: 0, receita: 0 };
    cur.quantidade += qty;
    cur.receita += qty * price;
    prodRankMap.set(nome, cur);
  }

  const porFormaPagamento = Array.from(payMap.entries())
    .map(([forma, v]) => ({
      forma,
      pedidos: v.pedidos,
      valor: Number(v.valor.toFixed(2)),
      pct: faturamentoBruto > 0 ? Number(((v.valor / faturamentoBruto) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.valor - a.valor);

  const porCanal = Array.from(canalMap.entries())
    .map(([canal, v]) => ({
      canal,
      pedidos: v.pedidos,
      valor: Number(v.valor.toFixed(2)),
      pct: faturamentoBruto > 0 ? Number(((v.valor / faturamentoBruto) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.valor - a.valor);

  const rankingProdutos = Array.from(prodRankMap.entries())
    .map(([nome, v]) => ({
      nome,
      quantidade: v.quantidade,
      receita: Number(v.receita.toFixed(2)),
      pct: faturamentoBruto > 0 ? Number(((v.receita / faturamentoBruto) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.quantidade - a.quantidade);

  const porDia = Array.from(dayMap.entries())
    .map(([dia, v]) => ({
      dia,
      pedidos: v.pedidos,
      unidades: v.unidades,
      valor: Number(v.valor.toFixed(2)),
    }))
    .sort((a, b) => a.dia.localeCompare(b.dia));

  return {
    yearMonth,
    mesLabel: `${String(m).padStart(2, "0")}/${y}`,
    totalPedidos,
    totalUnidades,
    faturamentoBruto,
    ticketMedio,
    custoTotalEstimado,
    lucroEstimado,
    margemPct,
    estornosQtd,
    estornosValor,
    cortesiasUnidades,
    porFormaPagamento,
    porCanal,
    rankingProdutos,
    porDia,
  };
}

export function downloadMonthlySalesReportCsv(
  empresaNome: string,
  report: MonthlySalesReportData
): void {
  const lines: string[][] = [
    ["RELATORIO MENSAL DE VENDAS", empresaNome, report.mesLabel],
    [],
    ["RESUMO EXECUTIVO"],
    ["Total Pedidos", String(report.totalPedidos)],
    ["Total Unidades", String(report.totalUnidades)],
    ["Faturamento Bruto (R$)", moneyCsv(report.faturamentoBruto)],
    ["Ticket Medio (R$)", moneyCsv(report.ticketMedio)],
    ["Custo Estimado (R$)", moneyCsv(report.custoTotalEstimado)],
    ["Lucro Estimado (R$)", moneyCsv(report.lucroEstimado)],
    ["Margem (%)", `${report.margemPct}%`],
    ["Estornos (Qtd / R$)", `${report.estornosQtd} / ${moneyCsv(report.estornosValor)}`],
    ["Cortesias Fidelidade (Un.)", String(report.cortesiasUnidades)],
    [],
    ["RANKING DE PRODUTOS", "Quantidade", "Receita (R$)", "% Faturamento"],
    ...report.rankingProdutos.map((p) => [p.nome, String(p.quantidade), moneyCsv(p.receita), `${p.pct}%`]),
    [],
    ["EVOLUCAO DIA A DIA", "Pedidos", "Unidades", "Faturamento (R$)"],
    ...report.porDia.map((d) => [
      d.dia.split("-").reverse().join("/"),
      String(d.pedidos),
      String(d.unidades),
      moneyCsv(d.valor),
    ]),
  ];

  const csv = "\uFEFF" + lines.map((r) => r.map(csvCell).join(";")).join("\r\n");
  const slug = empresaNome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  triggerBlobDownload(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    `relatorio-mensal-vendas-${slug}-${report.yearMonth}.csv`
  );
}

export function downloadMonthlySalesReportPdf(
  empresaNome: string,
  report: MonthlySalesReportData
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;

  doc.setFillColor(159, 18, 57);
  doc.rect(0, 0, pageW, 26, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`RELATORIO MENSAL DE VENDAS — ${report.mesLabel}`, 14, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`${empresaNome} | Gerado em ${new Date().toLocaleDateString("pt-BR")}`, 14, 20);

  doc.setTextColor(15, 23, 42);
  let y = 35;

  const title = (t: string) => {
    if (y > 265) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(159, 18, 57);
    doc.text(t, 14, y);
    y += 2;
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y, pageW - 14, y);
    y += 5;
    doc.setTextColor(15, 23, 42);
  };

  const row = (l: string, r: string, bold = false) => {
    if (y > 278) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(9.2);
    doc.text(l, 14, y);
    doc.text(r, pageW - 14, y, { align: "right" });
    y += 5.2;
  };

  title("1. RESUMO EXECUTIVO DO MES");
  row("Total de Pedidos Concluidos", `${report.totalPedidos} pedido(s) (${report.totalUnidades} un.)`, true);
  row("Faturamento Bruto do Mes", formatCurrency(report.faturamentoBruto), true);
  row("Ticket Medio por Pedido", formatCurrency(report.ticketMedio));
  row("Custo Estimado (CMV Fichas Tecnicas)", formatCurrency(report.custoTotalEstimado));
  row("Lucro Bruto Estimado", `${formatCurrency(report.lucroEstimado)} (${report.margemPct}%)`, true);
  row("Vendas Estornadas / Canceladas", `${report.estornosQtd} pedido(s) — ${formatCurrency(report.estornosValor)}`);
  row("Cortesias Fidelidade (10+1)", `${report.cortesiasUnidades} unidade(s)`);

  y += 3;
  title("2. VENDAS POR FORMA DE PAGAMENTO");
  for (const p of report.porFormaPagamento) {
    row(`${p.forma} (${p.pedidos} ped.)`, `${formatCurrency(p.valor)} (${p.pct}%)`);
  }

  y += 3;
  title("3. RANKING DE PRODUTOS / SABORES MAIS VENDIDOS");
  for (const p of report.rankingProdutos.slice(0, 15)) {
    row(`${p.nome} (${p.quantidade} un.)`, `${formatCurrency(p.receita)} (${p.pct}%)`);
  }

  y += 3;
  title("4. EVOLUCAO DIA A DIA");
  for (const d of report.porDia) {
    row(
      `${d.dia.split("-").reverse().join("/")} — ${d.pedidos} ped. (${d.unidades} un.)`,
      formatCurrency(d.valor)
    );
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "PereiraLabs - Divisao de Tecnologia e IA | Louzada & Pereira - Solucoes Digitais",
    pageW / 2,
    290,
    { align: "center" }
  );

  const slug = empresaNome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`relatorio-mensal-vendas-${slug}-${report.yearMonth}.pdf`);
}

export function downloadDetailedSalesReportCsv(
  empresaNome: string,
  rows: DetailedSaleRow[],
  periodLabel: string
): void {
  const header = [
    "Data_Hora",
    "Codigo_Pedido",
    "Cliente",
    "Canal",
    "Forma_Pagamento",
    "Status",
    "Itens",
    "Qtd_Total",
    "Valor_Total_R$",
    "Custo_Estimado_R$",
    "Lucro_Estimado_R$",
  ];
  const body = rows.map((r) => [
    r.dataFormatada,
    r.codigoCurto,
    r.cliente,
    r.canal,
    r.formaLabel,
    r.status,
    r.itensResumo,
    String(r.quantidadeTotal),
    moneyCsv(r.valorTotal),
    moneyCsv(r.custoEstimado),
    moneyCsv(r.lucroEstimado),
  ]);
  const csv = "\uFEFF" + [header, ...body].map((r) => r.map(csvCell).join(";")).join("\r\n");
  const slug = empresaNome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const safePeriod = periodLabel.replace(/[^0-9a-zA-Z]+/g, "-");
  triggerBlobDownload(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    `relatorio-vendas-detalhado-${slug}-${safePeriod}.csv`
  );
}

export function downloadDetailedSalesReportPdf(
  empresaNome: string,
  rows: DetailedSaleRow[],
  periodLabel: string
): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = 297;

  doc.setFillColor(159, 18, 57);
  doc.rect(0, 0, pageW, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`RELATORIO DETALHADO DE VENDAS — ${empresaNome}`, 12, 10);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const validRows = rows.filter((r) => r.status === "concluida");
  const totalVal = validRows.reduce((a, r) => a + r.valorTotal, 0);
  doc.text(
    `Periodo: ${periodLabel} | Pedidos listados: ${rows.length} | Total Concluidas: ${formatCurrency(totalVal)}`,
    12,
    17
  );

  doc.setTextColor(15, 23, 42);
  let y = 30;

  const drawHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(12, y - 4, pageW - 24, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.text("Data/Hora", 14, y);
    doc.text("Cliente", 48, y);
    doc.text("Canal", 95, y);
    doc.text("Pgto", 118, y);
    doc.text("Itens", 142, y);
    doc.text("Status", 232, y);
    doc.text("Total", pageW - 14, y, { align: "right" });
    y += 6;
  };

  drawHeader();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);

  for (const r of rows) {
    if (y > 194) {
      doc.addPage();
      y = 18;
      drawHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
    }
    doc.text(r.dataFormatada.slice(0, 16), 14, y);
    doc.text(r.cliente.slice(0, 24), 48, y);
    doc.text(r.canal.slice(0, 12), 95, y);
    doc.text(r.formaLabel.slice(0, 12), 118, y);
    doc.text(r.itensResumo.slice(0, 48), 142, y);
    doc.text(r.status, 232, y);
    doc.text(formatCurrency(r.valorTotal), pageW - 14, y, { align: "right" });
    y += 5.2;
  }

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "PereiraLabs - Divisao de Tecnologia e IA | Louzada & Pereira - Solucoes Digitais",
    pageW / 2,
    204,
    { align: "center" }
  );

  const slug = empresaNome.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`relatorio-vendas-${slug}.pdf`);
}
