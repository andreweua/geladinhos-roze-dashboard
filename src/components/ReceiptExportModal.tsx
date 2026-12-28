import React, { useState } from "react";
import {
  X,
  FileText,
  Download,
  Copy,
  CheckCircle2,
  Receipt,
  FileSpreadsheet,
  FileCode,
  MessageCircle,
  Printer,
  Check,
} from "lucide-react";
import { Button, Badge } from "@/components/ui/primitives";
import { VendaDetalhada } from "@/types/dashboard";
import { formatFiscalReceiptText, getTicketNumber, getReceiptPaymentLabel } from "@/lib/receiptFormatter";
import {
  downloadReceiptPdf,
  downloadReceiptTxt,
  downloadReceiptCsv,
  downloadReceiptOfx,
  printReceipt,
} from "@/lib/receiptExporter";
import { formatCurrency } from "@/lib/utils";

type ExportFormat = "pdf" | "txt" | "csv" | "ofx";

interface ReceiptExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  venda: VendaDetalhada | null;
}

const FORMAT_OPTIONS: Array<{
  id: ExportFormat;
  title: string;
  ext: string;
  description: string;
  accent: string;
  iconBg: string;
  badgeClass: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: "pdf",
    title: "Cupom em PDF",
    ext: ".pdf",
    description: "Formatado para impressoras térmicas (80mm) ou leitura no celular com links clicáveis.",
    accent: "border-rose-500/50 bg-rose-500/10 ring-1 ring-rose-500/30",
    iconBg: "bg-rose-600 text-white",
    badgeClass: "text-rose-600 border-rose-500/40",
    icon: FileText,
  },
  {
    id: "txt",
    title: "Texto / Lista",
    ext: ".txt",
    description: "Abre no Bloco de Notas e inclui lista limpa para controle pessoal.",
    accent: "border-primary/50 bg-primary/10 ring-1 ring-primary/30",
    iconBg: "bg-secondary text-foreground",
    badgeClass: "",
    icon: Download,
  },
  {
    id: "csv",
    title: "Controle Financeiro / Despesas",
    ext: ".csv",
    description: "Compatível com Excel, Google Sheets, Mobills, Organizze e Notion.",
    accent: "border-emerald-500/50 bg-emerald-500/10 ring-1 ring-emerald-500/30",
    iconBg: "bg-emerald-600 text-white",
    badgeClass: "text-emerald-600 border-emerald-500/40",
    icon: FileSpreadsheet,
  },
  {
    id: "ofx",
    title: "Extrato Bancário / ERP",
    ext: ".ofx",
    description: "Padrão universal aceito por softwares de contabilidade e gestão.",
    accent: "border-blue-500/50 bg-blue-500/10 ring-1 ring-blue-500/30",
    iconBg: "bg-blue-600 text-white",
    badgeClass: "text-blue-600 border-blue-500/40",
    icon: FileCode,
  },
];

export const ReceiptExportModal: React.FC<ReceiptExportModalProps> = ({
  isOpen,
  onClose,
  venda,
}) => {
  const [selectedFormats, setSelectedFormats] = useState<ExportFormat[]>(["pdf"]);
  const [copied, setCopied] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  if (!isOpen || !venda) return null;

  const shortId = getTicketNumber(venda);
  const rawReceiptText = formatFiscalReceiptText(venda);

  const toggleFormat = (fmt: ExportFormat) => {
    setSelectedFormats((prev) =>
      prev.includes(fmt) ? prev.filter((item) => item !== fmt) : [...prev, fmt]
    );
  };

  const handleToggleAllFormats = () => {
    if (selectedFormats.length === FORMAT_OPTIONS.length) {
      setSelectedFormats(["pdf"]);
    } else {
      setSelectedFormats(FORMAT_OPTIONS.map((f) => f.id));
    }
  };

  const notifySuccess = (label: string) => {
    setActionFeedback(label);
    setTimeout(() => setActionFeedback(null), 3500);
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(rawReceiptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const triggerDownloads = (formats: ExportFormat[]) => {
    formats.forEach((fmt, idx) => {
      const run = () => {
        if (fmt === "pdf") downloadReceiptPdf(venda);
        if (fmt === "txt") downloadReceiptTxt(venda);
        if (fmt === "csv") downloadReceiptCsv(venda);
        if (fmt === "ofx") downloadReceiptOfx(venda);
      };
      // Pequeno espaçamento para o navegador não bloquear múltiplos downloads simultâneos
      if (idx === 0) run();
      else setTimeout(run, idx * 250);
    });
  };

  const handleDownloadSelected = () => {
    if (selectedFormats.length === 0) {
      notifySuccess("Selecione ao menos 1 formato acima para fazer download.");
      return;
    }
    triggerDownloads(selectedFormats);
    const labels = selectedFormats.map((f) => `.${f}`).join(", ");
    notifySuccess(
      selectedFormats.length === 1
        ? `Arquivo ${labels} baixado com sucesso!`
        : `${selectedFormats.length} arquivos (${labels}) baixados com sucesso!`
    );
  };

  const handlePrintSelected = () => {
    printReceipt(venda);
    notifySuccess("Janela de impressão do cupom aberta!");
  };

  const handleSendWhatsApp = () => {
    const cleanPhone = venda.cliente_telefone ? venda.cliente_telefone.replace(/\D/g, "") : "";
    const targetUrl = cleanPhone
      ? `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(rawReceiptText)}`
      : `https://wa.me/?text=${encodeURIComponent(rawReceiptText)}`;

    // Abre o WhatsApp imediatamente com o cupom formatado (com links clicáveis)
    window.open(targetUrl, "_blank");

    // Se houver formatos selecionados (ex: PDF/CSV/OFX), também baixa para anexar se desejar
    const fileFormats = selectedFormats.filter((f) => f !== "txt");
    if (fileFormats.length > 0) {
      triggerDownloads(fileFormats);
      notifySuccess(
        `WhatsApp aberto com o cupom e arquivo(s) ${fileFormats.map((f) => `.${f}`).join(", ")} baixado(s) para anexar!`
      );
    } else {
      notifySuccess("WhatsApp aberto com o cupom pronto para envio!");
    }
  };

  // Renderiza o texto da pré-visualização tornando URLs clicáveis
  const renderPreviewWithLinks = (text: string) => {
    const parts = text.split(/(https?:\/\/[^\s]+)/g);
    return parts.map((part, idx) =>
      /^https?:\/\//.test(part) ? (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline hover:opacity-80"
        >
          {part}
        </a>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl text-foreground">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-6 py-4 bg-secondary/30">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25 shadow-sm">
              <Receipt className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">
                  Comprovante & Cupom do Pedido
                </h3>
                <Badge variant="outline" className="text-[10px] font-mono font-bold">
                  {shortId}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Selecione um ou mais formatos e escolha: Download, Imprimir ou WhatsApp
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Feedback Alert */}
        {actionFeedback && (
          <div className="m-4 mb-0 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400 animate-in slide-in-from-top-1">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Step 1: Multi-select Formats */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                1. Escolha o Formato de Exportação (pode marcar mais de 1):
              </p>
              <button
                type="button"
                onClick={handleToggleAllFormats}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                {selectedFormats.length === FORMAT_OPTIONS.length
                  ? "Deixar só PDF"
                  : "Selecionar todos"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FORMAT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isSelected = selectedFormats.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleFormat(opt.id)}
                    aria-pressed={isSelected}
                    className={`relative flex items-start gap-3 p-3.5 rounded-2xl border transition-all text-left group ${
                      isSelected
                        ? opt.accent
                        : "border-border bg-card hover:bg-secondary/40"
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm transition-transform group-hover:scale-105 ${opt.iconBg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0 pr-5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-foreground">
                          {opt.title}
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-[9px] px-1.5 py-0 ${opt.badgeClass}`}
                        >
                          {opt.ext}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                        {opt.description}
                      </p>
                    </div>
                    <span
                      className={`absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-md border text-white transition-colors ${
                        isSelected
                          ? "border-primary bg-primary"
                          : "border-border bg-background"
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Action Choice (Download, Imprimir, WhatsApp) */}
          <div className="rounded-2xl border border-border/80 bg-secondary/25 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                2. Escolha a Ação:
              </p>
              <span className="text-[11px] font-semibold text-primary">
                {selectedFormats.length === 0
                  ? "Nenhum formato marcado"
                  : `${selectedFormats.length} selecionado(s): ${selectedFormats
                      .map((f) => `.${f}`)
                      .join(", ")}`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadSelected}
                disabled={selectedFormats.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                <Download className="h-4 w-4" />
                <span>Fazer Download ({selectedFormats.length})</span>
              </button>

              <button
                type="button"
                onClick={handlePrintSelected}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-bold text-foreground shadow-sm hover:bg-secondary transition-colors"
              >
                <Printer className="h-4 w-4 text-primary" />
                <span>Imprimir Cupom</span>
              </button>

              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Enviar por WhatsApp</span>
              </button>
            </div>

            <p className="text-[11px] text-muted-foreground">
              {venda.cliente_telefone
                ? `WhatsApp cadastrado do cliente: ${venda.cliente_telefone}. `
                : "No WhatsApp você escolhe a conversa ou grupo. "}
              Ao clicar em <strong>Enviar por WhatsApp</strong> com PDF/CSV/OFX marcados, o arquivo também é baixado para você anexar se quiser.
            </p>
          </div>

          {/* Visual Receipt Preview Box */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Pré-visualização do Cupom (links clicáveis):
              </span>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
              >
                {copied ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="text-emerald-600">Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar Texto</span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-2xl border border-border bg-secondary/30 p-4 font-mono text-[11px] text-foreground leading-relaxed overflow-x-auto whitespace-pre-wrap max-h-56 select-all shadow-inner">
              {renderPreviewWithLinks(rawReceiptText)}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-border px-6 py-3.5 bg-secondary/20 flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">
            Total do Pedido: <strong className="text-foreground">{formatCurrency(venda.valor_total)}</strong> • {getReceiptPaymentLabel(venda.forma_pagamento)}
          </span>
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
};
