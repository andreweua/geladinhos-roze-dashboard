import { jsPDF } from "jspdf";
import { BRAND_CONFIG } from "@/config/brand.config";
import { getActiveCompany, getLocalCompanies } from "@/services/companyService";
import { formatCurrency, formatDateTime, PAYMENT_METHOD_LABELS } from "@/lib/utils";
import { VendaDetalhada } from "@/types/dashboard";
import { formatFiscalReceiptText, FiscalReceiptOptions, resolveReceiptTexts, getTicketNumber, getReceiptPaymentLabel } from "@/lib/receiptFormatter";
import { ESTACAO_DA_RO_HEADER_BASE64 } from "@/data/estacaoHeaderImage";

// Helper para acionar download no navegador / celular
function triggerDownload(content: BlobPart, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 1. EXPORTAÇÃO EM TEXTO (.TXT) - Cupom Térmico & Lista de Compras
 */
export function downloadReceiptTxt(
  venda: VendaDetalhada,
  options: FiscalReceiptOptions = {}
): void {
  const shortId = (venda.id.length > 8 ? venda.id.slice(-6) : venda.id).toUpperCase();
  const fiscalText = formatFiscalReceiptText(venda, options);

  // Bloco adicional: Lista de compras limpa para copiar para apps de lista/notas
  const shoppingListBlock = [
    "\n================================",
    "📝 LISTA DE ITENS (P/ CONTROLE PESSOAL)",
    "================================",
    ...venda.itens.map(
      (item) =>
        `- ${item.quantidade}x ${item.produto_nome} (${formatCurrency(
          item.preco_unitario
        )} un.) = ${formatCurrency(item.quantidade * item.preco_unitario)}`
    ),
    `Total da Compra: ${formatCurrency(venda.valor_total)}`,
    `Forma de Pagamento: ${PAYMENT_METHOD_LABELS[venda.forma_pagamento] || venda.forma_pagamento}`,
    `Data: ${formatDateTime(venda.data_venda)}`,
    "================================\n",
  ].join("\n");

  const fullText = `${fiscalText}\n${shoppingListBlock}`;
  triggerDownload(
    fullText,
    `comprovante-venda-${shortId}.txt`,
    "text/plain;charset=utf-8"
  );
}

/**
 * 2. EXPORTAÇÃO EM CSV (.CSV) - Compatível com Excel, Google Sheets, Mobills, Organizze e Apps de Despesas
 */
export function downloadReceiptCsv(venda: VendaDetalhada): void {
  const shortId = (venda.id.length > 8 ? venda.id.slice(-6) : venda.id).toUpperCase();
  const dataIso = new Date(venda.data_venda).toISOString().slice(0, 10);
  const hora = new Date(venda.data_venda).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const formaPagamento =
    PAYMENT_METHOD_LABELS[venda.forma_pagamento] || venda.forma_pagamento;
  const cliente = venda.cliente_nome ? venda.cliente_nome.trim() : "Consumidor Final";

  // Cabeçalho padrão de despesas/finanças
  const header = [
    "Data",
    "Hora",
    "Estabelecimento",
    "Categoria",
    "Item",
    "Quantidade",
    "Valor_Unitario",
    "Valor_Total_Item",
    "Valor_Total_Pedido",
    "Forma_Pagamento",
    "Cliente",
    "ID_Transacao",
    "Tipo_Lancamento",
  ].join(";");

  // Linhas para cada produto comprado
  const rows = venda.itens.map((item) => {
    return [
      dataIso,
      hora,
      `"${BRAND_CONFIG.companyName}"`,
      `"Alimentação / Sobremesas"`,
      `"${item.produto_nome.replace(/"/g, '""')}"`,
      item.quantidade,
      item.preco_unitario.toFixed(2).replace(".", ","),
      (item.quantidade * item.preco_unitario).toFixed(2).replace(".", ","),
      venda.valor_total.toFixed(2).replace(".", ","),
      `"${formaPagamento}"`,
      `"${cliente.replace(/"/g, '""')}"`,
      `"${venda.pix_txid || `PED-${shortId}`}"`,
      `"Despesa"`,
    ].join(";");
  });

  // UTF-8 BOM (\uFEFF) para abrir no Excel do Windows sem caracteres desconfigurados
  const csvContent = "\uFEFF" + [header, ...rows].join("\r\n");
  triggerDownload(
    csvContent,
    `despesa-venda-${shortId}.csv`,
    "text/csv;charset=utf-8"
  );
}

/**
 * 3. EXPORTAÇÃO EM OFX (.OFX) - Padrão Universal para Bancos e Softwares Financeiros (ContaAzul, Mobills, Organizze, QuickBooks)
 */
export function downloadReceiptOfx(venda: VendaDetalhada): void {
  const shortId = (venda.id.length > 8 ? venda.id.slice(-6) : venda.id).toUpperCase();
  const dateObj = new Date(venda.data_venda);
  const dateFormattedOfx = dateObj
    .toISOString()
    .replace(/[-:]/g, "")
    .slice(0, 14);

  const memoDescription = venda.itens
    .map((i) => `${i.quantidade}x ${i.produto_nome}`)
    .join(", ");

  const ofxContent = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252
COMPRESSION:NONE
OLDFILEVERSION:NONE
NEWFILEVERSION:NONE

<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <TRNUID>1001</TRNUID>
      <STATUS>
        <CODE>0</CODE>
        <SEVERITY>INFO</SEVERITY>
      </STATUS>
      <STMTRS>
        <CURDEF>BRL</CURDEF>
        <BANKACCTFROM>
          <BANKID>STONE</BANKID>
          <ACCTID>ROZE-GOURMET</ACCTID>
          <ACCTTYPE>CHECKING</ACCTTYPE>
        </BANKACCTFROM>
        <BANKTRANLIST>
          <DTSTART>${dateFormattedOfx}</DTSTART>
          <DTEND>${dateFormattedOfx}</DTEND>
          <STMTTRN>
            <TRNTYPE>DEBIT</TRNTYPE>
            <DTPOSTED>${dateFormattedOfx}</DTPOSTED>
            <TRNAMT>-${venda.valor_total.toFixed(2)}</TRNAMT>
            <FITID>VENDA-${shortId}</FITID>
            <CHECKNUM>${shortId}</CHECKNUM>
            <NAME>${BRAND_CONFIG.companyName}</NAME>
            <MEMO>${memoDescription}</MEMO>
          </STMTTRN>
        </BANKTRANLIST>
        <LEDGERBAL>
          <BALAMT>0.00</BALAMT>
          <DTASOF>${dateFormattedOfx}</DTASOF>
        </LEDGERBAL>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>`;

  triggerDownload(
    ofxContent,
    `lancamento-venda-${shortId}.ofx`,
    "application/x-ofx;charset=utf-8"
  );
}

/**
 * 4. EXPORTAÇÃO EM PDF (.PDF) - Cupom Não Fiscal Profissional
 */
export function downloadReceiptPdf(
  venda: VendaDetalhada,
  options: FiscalReceiptOptions = {}
): void {
  const shortId = (venda.id.length > 8 ? venda.id.slice(-6) : venda.id).toUpperCase();
  const texts = resolveReceiptTexts(venda, options);
  const ticketNumber = getTicketNumber(venda);
  const companyName = texts.companyName;
  const companyTagline = texts.companyTagline;
  const customerName = venda.cliente_nome ? venda.cliente_nome.trim() : "Passageiro(a) Gourmet";
  const dateFormatted = formatDateTime(venda.data_venda);
  const paymentMethodLabel = getReceiptPaymentLabel(venda.forma_pagamento);
  const origin = texts.origem;
  const currentStop = texts.parada;
  const nextStop = texts.proximaParada;
  const destination = texts.destino;

  // Altura dinâmica para acomodar todos os itens, cabeçalho e Passaporte da Estrada Real
  const isThematic = texts.tipoCupom !== "padrao_comercial";
  const estimatedHeight = Math.max(260, (isThematic ? 255 : 215) + venda.itens.length * 5);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [80, estimatedHeight],
  });

  const pageWidth = 80;
  let y = 6;

  // 1. Cabeçalho: Temático Ilustrado Estação da Rô ou Padrão Comercial
  if (isThematic) {
    // Ilustração Oficial do Bilhete de Embarque (Locomotiva, Brasão de Jaú e Placa Estação da Rô)
    const imgWidth = 68;
    const imgHeight = 38; // aspect ratio 1.79
    const imgX = (pageWidth - imgWidth) / 2;

    try {
      doc.addImage(ESTACAO_DA_RO_HEADER_BASE64, "JPEG", imgX, y, imgWidth, imgHeight);
      y += imgHeight + 2;
    } catch {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("======= ESTAÇÃO DA RÔ =======", pageWidth / 2, y, { align: "center" });
      y += 4.5;
    }

    doc.setFont("helvetica", "italic");
    doc.setFontSize(6.5);
    doc.text(companyTagline, pageWidth / 2, y, { align: "center" });
    y += 3.5;
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(companyName.toUpperCase(), pageWidth / 2, y, { align: "center" });
    y += 4.5;

    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.text(companyTagline, pageWidth / 2, y, { align: "center" });
    y += 4;
  }

  // Divisória dupla (trilho de trem estilizado)
  doc.setDrawColor(80, 80, 80);
  doc.setLineWidth(0.4);
  doc.line(6, y, pageWidth - 6, y);
  y += 1.2;
  doc.line(6, y, pageWidth - 6, y);
  y += 3.5;

  if (texts.tipoCupom === "padrao_comercial") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("CUPOM DE VENDA (NAO FISCAL)", pageWidth / 2, y, { align: "center" });
    y += 4;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`Cliente: ${customerName}`, 6, y);
    doc.text(`Pedido: ${ticketNumber}`, pageWidth - 6, y, { align: "right" });
    y += 3.5;

    doc.setFontSize(6.5);
    doc.text(`Atendimento: ${texts.tipoEntregaLabel}`, 6, y);
    y += 3.5;

    if (venda.tipo_entrega === "DELIVERY" && texts.proximaParada) {
      const endClean = texts.proximaParada.slice(0, 42);
      doc.text(`Endereco: ${endClean}`, 6, y);
      y += 3.5;
    }

    doc.text(`Data: ${dateFormatted}`, 6, y);
    y += 3.5;
  } else {
    // Título do Bilhete de Embarque
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("BILHETE DE EMBARQUE GOURMET", pageWidth / 2, y, { align: "center" });
    y += 4;

    // Dados de Embarque e Passageiro
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`Passageiro(a): ${customerName}`, 6, y);
    doc.text(`Bilhete: ${ticketNumber}`, pageWidth - 6, y, { align: "right" });
    y += 3.5;

    doc.setFontSize(6.5);
    doc.text(`Linha: ${texts.linha}`, 6, y);
    y += 3.5;

    doc.text(`Atendimento: ${texts.tipoEntregaLabel}`, 6, y);
    y += 3.5;

    doc.text(`Origem: ${origin}`, 6, y);
    y += 3.5;

    doc.text(`Parada: ${currentStop}`, 6, y);
    y += 3.5;

    const nextClean = texts.proximaParada.length > 38 ? texts.proximaParada.slice(0, 38) + "..." : texts.proximaParada;
    doc.text(`Proxima Parada: ${nextClean}`, 6, y);
    y += 3.5;

    doc.text(`Destino: ${destination}`, 6, y);
    y += 3.5;

    doc.text(`Embarque: ${dateFormatted}`, 6, y);
    y += 3.5;
  }

  // Linha divisória
  doc.setLineWidth(0.2);
  doc.line(6, y, pageWidth - 6, y);
  y += 3.5;

  // 2. Cabeçalho dos Itens
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("QTD", 6, y);
  doc.text("SABOR / ITEM A BORDO", 15, y);
  doc.text("UNIT", 54, y, { align: "right" });
  doc.text("TOTAL", pageWidth - 6, y, { align: "right" });
  y += 2.8;

  doc.line(6, y, pageWidth - 6, y);
  y += 3.5;

  // 3. Lista de Itens
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);

  venda.itens.forEach((item) => {
    const totalItem = item.quantidade * item.preco_unitario;

    doc.text(`${item.quantidade}x`, 6, y);

    const nomeCortado =
      item.produto_nome.length > 21
        ? item.produto_nome.slice(0, 20) + "…"
        : item.produto_nome;
    doc.text(nomeCortado, 15, y);

    doc.text(formatCurrency(item.preco_unitario), 54, y, { align: "right" });
    doc.text(formatCurrency(totalItem), pageWidth - 6, y, { align: "right" });

    y += 3.8;
  });

  y += 1;
  doc.line(6, y, pageWidth - 6, y);
  y += 4;

  // 4. Totalizador
  const totalQuantity = venda.itens.reduce((acc, i) => acc + i.quantidade, 0);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text(`Qtd. Total de Itens:`, 6, y);
  doc.text(`${totalQuantity} un.`, pageWidth - 6, y, { align: "right" });
  y += 4;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("TOTAL DA PASSAGEM:", 6, y);
  doc.text(formatCurrency(venda.valor_total), pageWidth - 6, y, { align: "right" });
  y += 4.5;

  doc.line(6, y, pageWidth - 6, y);
  y += 3.5;

  // 5. Dados do Pagamento
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("FORMA DE PAGAMENTO:", 6, y);
  doc.text(paymentMethodLabel, pageWidth - 6, y, { align: "right" });
  y += 3.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);

  if (venda.forma_pagamento === "Pix") {
    doc.text("PIX Stone OpenBank Confirmado [OK]", 6, y);
    y += 3;
    if (venda.pix_txid) {
      doc.text(`ID: ${venda.pix_txid}`, 6, y);
      y += 3;
    }
  } else if (
    venda.forma_pagamento === "Cartao_Credito" ||
    venda.forma_pagamento === "Cartao_Debito"
  ) {
    doc.text(`Autorizado Stone / Ton [OK] • AUT-${shortId}`, 6, y);
    y += 3;
  } else if (venda.forma_pagamento === "Dinheiro") {
    doc.text("Recebido em Especie no Caixa [OK]", 6, y);
    y += 3;
  }

  y += 1.5;
  doc.setLineWidth(0.3);
  doc.line(6, y, pageWidth - 6, y);
  y += 3.5;

  // 6. SEÇÃO PASSAPORTE DA ESTRADA REAL (Apenas se for Bilhete Temático)
  if (texts.tipoCupom !== "padrao_comercial") {
    let stamps = options.selosAtuais;
    if (stamps === undefined && venda.selos_fidelidade !== undefined) {
      stamps = venda.selos_fidelidade;
    }
    if (stamps === undefined) {
      stamps = totalQuantity % 10 === 0 && totalQuantity > 0 ? 10 : totalQuantity % 10;
    }

    const isFreeTrip = Boolean(
      options.viagemGratisDisponivel ||
      (venda.recompensas_fidelidade && venda.recompensas_fidelidade > 0) ||
      stamps === 10
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text("PASSAPORTE DA ESTRADA REAL", pageWidth / 2, y, { align: "center" });
    y += 3.5;

    // Renderizar 10 quadradinhos gráficos centralizados
    const boxSize = 4.8;
    const boxGap = 1.4;
    const totalGridWidth = 10 * boxSize + 9 * boxGap;
    let startX = (pageWidth - totalGridWidth) / 2;

    for (let i = 0; i < 10; i++) {
      const isStamped = i < stamps;
      const curX = startX + i * (boxSize + boxGap);

      if (isStamped) {
        // Quadrado com carimbo preenchido
        doc.setFillColor(240, 240, 240);
        doc.rect(curX, y, boxSize, boxSize, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.text("X", curX + boxSize / 2, y + 3.6, { align: "center" });
      } else {
        // Quadrado vazio
        doc.rect(curX, y, boxSize, boxSize, "D");
      }
    }
    y += boxSize + 3;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.text(`Progresso: ${stamps}/10 paradas carimbadas`, pageWidth / 2, y, { align: "center" });
    y += 3.5;

    if (isFreeTrip) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.text("⭐ VIAGEM DOCE GRATIS DISPONIVEL! ⭐", pageWidth / 2, y, { align: "center" });
      y += 3.5;
    }

    doc.line(6, y, pageWidth - 6, y);
    y += 3.5;

    // 7. Rodapé Temático
    doc.setFont("helvetica", "italic");
    doc.setFontSize(6.5);
    doc.text("A cada 10 paradas, ganhe 1 viagem doce! Guarde este bilhete.", pageWidth / 2, y, {
      align: "center",
    });
    y += 3;
  } else {
    // Rodapé Comercial Padrão
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.text("Agradecemos a sua preferencia! Volte sempre!", pageWidth / 2, y, {
      align: "center",
    });
    y += 3.5;
    doc.line(6, y, pageWidth - 6, y);
    y += 3.5;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  const saleComp = getLocalCompanies().find((c) => c.id === venda.empresaId) || getActiveCompany();
  const rawZapDigits = String(saleComp?.whatsapp || "").replace(/\D/g, "").replace(/^55/, "");
  const formattedZap =
    rawZapDigits.length === 11
      ? `(${rawZapDigits.slice(0, 2)}) ${rawZapDigits.slice(2, 7)}-${rawZapDigits.slice(7)}`
      : rawZapDigits.length === 10
        ? `(${rawZapDigits.slice(0, 2)}) ${rawZapDigits.slice(2, 6)}-${rawZapDigits.slice(6)}`
        : saleComp?.whatsapp || "";
  const zap = options.empresaTelefone || formattedZap || "(14) 99815-3792";
  const zapDigitsClean = zap.replace(/\D/g, "");
  const zapUrl = zapDigitsClean
    ? `https://wa.me/${zapDigitsClean.startsWith("55") ? zapDigitsClean : `55${zapDigitsClean}`}`
    : "https://wa.me/5514998153792";
  const insta = (options.instagram || "@estacaodaro.gourmet").trim();
  const instaUrl = `https://instagram.com/${insta.replace(/^@/, "")}`;
  const siteUrl = "https://www.estacaodaro.com.br";

  // Links clicáveis no PDF (Site, WhatsApp e Instagram)
  doc.setTextColor(29, 78, 216);
  const siteLabel = `Peça online: ${siteUrl}`;
  const siteW = doc.getTextWidth(siteLabel);
  doc.textWithLink(siteLabel, (pageWidth - siteW) / 2, y, { url: siteUrl });
  y += 3.2;

  const zapLabel = `WhatsApp: ${zap}`;
  const zapW = doc.getTextWidth(zapLabel);
  doc.textWithLink(zapLabel, (pageWidth - zapW) / 2, y, { url: zapUrl });
  y += 3.2;

  const instaLabel = `Instagram: ${insta}`;
  const instaW = doc.getTextWidth(instaLabel);
  doc.textWithLink(instaLabel, (pageWidth - instaW) / 2, y, { url: instaUrl });
  doc.setTextColor(0, 0, 0);
  y += 3.6;

  doc.setFontSize(5);
  doc.text("Desenvolvido por: PereiraLabs - Divisao de Tecnologia e IA", pageWidth / 2, y, { align: "center" });

  // Salva o PDF no dispositivo
  doc.save(`bilhete-embarque-${ticketNumber}.pdf`);
}

/**
 * 4B. IMPRESSÃO DIRETA DO CUPOM (Térmica 80mm ou Impressora A4)
 */
export function printReceipt(
  venda: VendaDetalhada,
  options: FiscalReceiptOptions = {}
): void {
  const receiptText = formatFiscalReceiptText(venda, options);
  const ticketNumber = getTicketNumber(venda);
  const escaped = receiptText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(
      /(https?:\/\/[^\s]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer" style="color:#1d4ed8;text-decoration:underline;">$1</a>'
    );

  const printWin = window.open("", "_blank", "width=420,height=720");
  if (!printWin) {
    window.print();
    return;
  }

  printWin.document.open();
  printWin.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Cupom ${ticketNumber}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body {
      font-family: "Courier New", Courier, monospace;
      font-size: 11px;
      line-height: 1.45;
      color: #111827;
      margin: 0 auto;
      max-width: 76mm;
      padding: 8px;
      background: #fff;
    }
    pre {
      white-space: pre-wrap;
      word-break: break-word;
      margin: 0;
      font-family: inherit;
    }
    @media print {
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <pre>${escaped}</pre>
  <div class="no-print" style="margin-top:14px;text-align:center;">
    <button onclick="window.print()" style="padding:8px 16px;font-weight:bold;cursor:pointer;">Imprimir Agora</button>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
  printWin.document.close();
}

/**
 * 5. GERAÇÃO DE LINK PERMANENTE DO CUPOM
 * Sem custo de armazenamento de arquivos em servidor:
 * Os dados do pedido são codificados no próprio link (URL) em Base64 compactado,
 * permitindo que o cliente abra, visualize e baixe seu comprovante em PDF/CSV a qualquer momento
 * mesmo meses ou anos depois, em qualquer celular, sem gerar custos de nuvem ou storage!
 */
export function generatePermanentReceiptUrl(venda: VendaDetalhada): string {
  const payload = {
    i: venda.id,
    e: venda.empresaId,
    te: venda.tipo_entrega,
    pd: venda.plataforma_delivery,
    ee: venda.endereco_entrega,
    // Snapshot dos textos do cupom: o link abre corretamente em qualquer aparelho
    r: resolveReceiptTexts(venda),
    d: venda.data_venda,
    c: venda.cliente_nome || "",
    t: venda.cliente_telefone || "",
    p: venda.forma_pagamento,
    v: venda.valor_total,
    x: venda.pix_txid || "",
    it: venda.itens.map((item) => [
      item.produto_id,
      item.produto_nome,
      item.quantidade,
      item.preco_unitario,
      item.custo_unitario,
    ]),
  };

  try {
    const json = JSON.stringify(payload);
    const encoded = btoa(unescape(encodeURIComponent(json)));
    const baseUrl = window.location.origin + window.location.pathname;
    const shortId = (venda.id.length > 8 ? venda.id.slice(-6) : venda.id).toUpperCase();
    return `${baseUrl}?recibo_d=${encoded}&id=${shortId}`;
  } catch (err) {
    console.warn("Erro ao gerar link de cupom codificado:", err);
    const baseUrl = window.location.origin + window.location.pathname;
    return `${baseUrl}?recibo=${venda.id}`;
  }
}

/**
 * Reconstrói a venda detalhada a partir do link codificado na URL
 */
export function parsePermanentReceiptFromUrl(): VendaDetalhada | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawData = params.get("recibo_d");
    if (!rawData) return null;

    const json = decodeURIComponent(escape(atob(rawData)));
    const p = JSON.parse(json);

    const venda: VendaDetalhada = {
      id: p.i || `PED-${Date.now().toString().slice(-6)}`,
      empresaId: p.e || "emp-roze-gourmet",
      data_venda: p.d || new Date().toISOString(),
      cliente_nome: p.c || undefined,
      cliente_telefone: p.t || undefined,
      forma_pagamento: p.p || "Dinheiro",
      valor_total: Number(p.v) || 0,
      status: "concluida",
      pix_txid: p.x || undefined,
      tipo_entrega: p.te || undefined,
      plataforma_delivery: p.pd || undefined,
      endereco_entrega: p.ee || undefined,
      cupom_textos: p.r && typeof p.r === "object" ? p.r : undefined,
      itens: Array.isArray(p.it)
        ? p.it.map((item: [string, string, number, number, number], idx: number) => ({
            id: `item-${idx}`,
            produto_id: item[0],
            produto_nome: item[1],
            quantidade: Number(item[2]) || 1,
            preco_unitario: Number(item[3]) || 0,
            custo_unitario: Number(item[4]) || 0,
          }))
        : [],
    };

    return venda;
  } catch (err) {
    console.warn("Erro ao parsear dados do cupom na URL:", err);
    return null;
  }
}
