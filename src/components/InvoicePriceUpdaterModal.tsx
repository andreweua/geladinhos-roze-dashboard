import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  FileText,
  QrCode,
  Upload,
  Camera,
  CheckCircle2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Store,
  Calendar,
  AlertCircle,
  Sparkles,
  Trash2,
  Edit2,
} from "lucide-react";
import { CotacaoInsumo, FichaTecnicaProduto } from "@/types/dashboard";
import {
  applyImportedPricesToFichas,
  ImportedReceiptItem,
  loadCurrentQuotations,
  parseNfceKeyOrQr,
  parseNFeXml,
  parseReceiptTextOrCsv,
  ReceiptParsedResult,
  saveQuotations,
} from "@/services/quotationService";
import { formatCurrency } from "@/lib/utils";
import { LocaleCurrencyInput, LocaleNumberInput } from "@/components/ui/LocaleInputs";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { addCompraNotaFiscal, loadEstabelecimentos } from "@/services/marketSurveyService";
import {
  parseReceiptPhotoWithGemini,
  resolveGeminiApiKey,
  saveLocalGeminiApiKey,
} from "@/services/receiptOcrService";

interface InvoicePriceUpdaterModalProps {
  isOpen: boolean;
  onClose: () => void;
  fichasTecnicas: FichaTecnicaProduto[];
  onSaveBatchFichas: (updatedFichas: FichaTecnicaProduto[]) => Promise<void>;
  onQuotationsUpdated?: (updatedQuotations: CotacaoInsumo[]) => void;
}

export const InvoicePriceUpdaterModal: React.FC<InvoicePriceUpdaterModalProps> = ({
  isOpen,
  onClose,
  fichasTecnicas,
  onSaveBatchFichas,
  onQuotationsUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<
    "nfce_key" | "upload_xml" | "photo_cupom" | "paste_csv"
  >("photo_cupom");

  // Gemini Vision OCR state
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>(
    () => resolveGeminiApiKey().apiKey
  );
  const [showKeyConfig, setShowKeyConfig] = useState<boolean>(
    () => !resolveGeminiApiKey().apiKey
  );
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [ocrModelUsed, setOcrModelUsed] = useState<string | null>(null);

  // Catalog loaded from storage + ingredientes das Fichas Técnicas da empresa ativa
  const [catalog, setCatalog] = useState<CotacaoInsumo[]>(() =>
    loadCurrentQuotations()
  );

  useEffect(() => {
    if (!isOpen) return;
    const saved = loadCurrentQuotations();
    const existingNames = new Set(saved.map((c) => c.produto.toLowerCase().trim()));
    const fromFichas: CotacaoInsumo[] = [];

    for (const f of fichasTecnicas || []) {
      for (const ing of f.ingredientes || []) {
        const nome = (ing.nome || "").trim();
        if (!nome) continue;
        const key = nome.toLowerCase();
        if (existingNames.has(key)) continue;
        existingNames.add(key);
        const custoStr = `R$ ${(Number(ing.custo_receita) || 0).toFixed(2).replace(".", ",")}`;
        fromFichas.push({
          id: `ficha-ing-${ing.id || key.replace(/[^a-z0-9]/g, "")}`,
          categoria: "Frutas & Mercearia",
          produto: nome,
          preco_varejo: custoStr,
          preco_atacado: custoStr,
          preco_por_grama: custoStr,
        });
      }
    }

    setCatalog([...saved, ...fromFichas]);
  }, [isOpen, fichasTecnicas]);

  // Estabelecimentos locais
  const estabelecimentos = useMemo(() => loadEstabelecimentos(), []);

  // Input states
  const [keyInput, setKeyInput] = useState<string>("");
  const [csvInput, setCsvInput] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState<boolean>(false);

  // Parsed result
  const [parsedReceipt, setParsedReceipt] =
    useState<ReceiptParsedResult | null>(null);
  const [selectedItems, setSelectedItems] = useState<ImportedReceiptItem[]>([]);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Current price map for comparison
  const catalogPriceMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of catalog) {
      // Parse "R$ 6,89" -> 6.89
      const num = parseFloat(
        c.preco_atacado.replace("R$", "").replace(/\./g, "").replace(",", ".").trim()
      );
      if (!Number.isNaN(num)) map.set(c.id, num);
    }
    return map;
  }, [catalog]);

  const selectedOnlyItems = useMemo(
    () => selectedItems.filter((item) => item.selected),
    [selectedItems]
  );

  const selectedTotalValue = useMemo(
    () =>
      Number(
        selectedOnlyItems
          .reduce((acc, item) => acc + (Number(item.totalPrice) || 0), 0)
          .toFixed(2)
      ),
    [selectedOnlyItems]
  );

  if (!isOpen) return null;

  const handleProcessNfceKey = () => {
    setErrorMessage(null);
    setSuccessNotice(null);
    setIsProcessing(true);
    try {
      const res = parseNfceKeyOrQr(keyInput, catalog);
      setParsedReceipt(res);
      setSelectedItems(res.items);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao consultar chave da NFC-e."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadSampleNfce = () => {
    setKeyInput("31260401234567000189650010001234561001234567");
    const res = parseNfceKeyOrQr("31260401234567000189650010001234561001234567", catalog);
    setParsedReceipt(res);
    setSelectedItems(res.items);
  };

  const handleXmlFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setSuccessNotice(null);
    setIsProcessing(true);

    try {
      const text = await file.text();
      const res = parseNFeXml(text, catalog);
      setParsedReceipt(res);
      setSelectedItems(res.items);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Erro ao ler o arquivo XML da Nota Fiscal."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleProcessCsv = () => {
    if (!csvInput.trim()) {
      setErrorMessage("Por favor, cole o texto ou linhas da nota antes de processar.");
      return;
    }
    setErrorMessage(null);
    setSuccessNotice(null);
    setIsProcessing(true);
    try {
      const res = parseReceiptTextOrCsv(csvInput, catalog);
      setParsedReceipt(res);
      setSelectedItems(res.items);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao processar texto colado."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadSampleCsv = () => {
    const sample = `LEITE CONDENSADO MOCA 395G\t6.89\t6
CREME DE LEITE ITALAC LEVE 200G\t2.49\t10
CREME DE AVELA NUTELLA 650G\t39.90\t2
DOCE DE LEITE TRADICIONAL ITAMBE 350G\t9.98\t3
LEITE EM PO NINHO LATA 380G\t16.90\t2
CHOCOLATE EM PO 50% CACAU 1KG\t34.50\t1
MORANGO CONGELADO 1.02KG\t21.90\t2
ACUCAR REFINADO UNIAO 1KG\t4.89\t4
LEITE INTEGRAL UHT ITAMBE 1L\t4.49\t12`;
    setCsvInput(sample);
  };

  const handleSaveGeminiKey = () => {
    saveLocalGeminiApiKey(geminiKeyInput);
    if (geminiKeyInput.trim()) {
      setShowKeyConfig(false);
      setErrorMessage(null);
      setSuccessNotice("Chave Gemini API salva com segurança neste aparelho!");
      setTimeout(() => setSuccessNotice(null), 3000);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setSuccessNotice(null);
    setOcrModelUsed(null);
    setIsProcessing(true);

    try {
      const { result, previewDataUrl, modelUsed } = await parseReceiptPhotoWithGemini(
        file,
        catalog,
        geminiKeyInput
      );
      setPhotoPreviewUrl(previewDataUrl);
      setOcrModelUsed(modelUsed);
      setParsedReceipt(result);
      setSelectedItems(result.items);
      setSuccessNotice(
        `✓ Cupom lido com sucesso via Gemini Vision (${modelUsed})! ${result.items.length} item(ns) extraído(s). Revise e clique em Aplicar.`
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Erro ao ler foto do cupom fiscal com Gemini Vision."
      );
      if (!resolveGeminiApiKey(geminiKeyInput).apiKey) {
        setShowKeyConfig(true);
      }
    } finally {
      setIsProcessing(false);
      e.target.value = "";
    }
  };

  const handleToggleSelectItem = (id: string) => {
    setSelectedItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const handleSelectAll = (select: boolean) => {
    setSelectedItems((prev) => prev.map((item) => ({ ...item, selected: select })));
  };

  const handleDeleteItem = (id: string) => {
    setSelectedItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handlePriceChange = (id: string, newPrice: number) => {
    setSelectedItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              unitPrice: Math.max(0, newPrice),
              totalPrice: Number((Math.max(0, newPrice) * item.quantity).toFixed(2)),
            }
          : item
      )
    );
  };

  const handleQuantityChange = (id: string, newQty: number) => {
    setSelectedItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              quantity: Math.max(0, newQty),
              totalPrice: Number((item.unitPrice * Math.max(0, newQty)).toFixed(2)),
            }
          : item
      )
    );
  };

  const handleStoreNameChange = (name: string) => {
    if (!parsedReceipt) return;
    setParsedReceipt({
      ...parsedReceipt,
      storeName: name,
    });
  };

  const handleChangeMatch = (itemId: string, newQuotationId: string) => {
    const targetCat = catalog.find((c) => c.id === newQuotationId);
    setSelectedItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? {
              ...item,
              matchedQuotationId: newQuotationId || null,
              matchedIngredientName: targetCat ? targetCat.produto : null,
              selected: Boolean(newQuotationId),
            }
          : item
      )
    );
  };

  const handleApplyUpdates = async () => {
    const selectedOnly = selectedItems.filter((item) => item.selected);

    if (selectedOnly.length === 0) {
      setErrorMessage("Marque pelo menos um item da nota para salvar no aplicativo.");
      return;
    }

    const mappedToApply = selectedOnly.filter((item) => item.matchedQuotationId);

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      // 1. Atualiza cotações existentes e cadastra novos insumos da nota no catálogo da empresa
      const updatedCatalog = [...catalog];
      for (const item of selectedOnly) {
        const newPriceStr = `R$ ${item.unitPrice.toFixed(2).replace(".", ",")}`;
        if (item.matchedQuotationId) {
          const catIdx = updatedCatalog.findIndex(
            (c) => c.id === item.matchedQuotationId
          );
          if (catIdx !== -1) {
            const old = updatedCatalog[catIdx];
            updatedCatalog[catIdx] = {
              ...old,
              preco_atacado: newPriceStr,
              preco_varejo: newPriceStr,
            };
          }
        } else {
          const existsByName = updatedCatalog.findIndex(
            (c) => c.produto.toLowerCase().trim() === item.rawDescription.toLowerCase().trim()
          );
          if (existsByName !== -1) {
            updatedCatalog[existsByName] = {
              ...updatedCatalog[existsByName],
              preco_atacado: newPriceStr,
              preco_varejo: newPriceStr,
            };
          } else {
            updatedCatalog.unshift({
              id: `cot-nf-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
              categoria: "Frutas & Mercearia",
              produto: item.rawDescription,
              preco_varejo: newPriceStr,
              preco_atacado: newPriceStr,
              preco_por_grama: newPriceStr,
            });
          }
        }
      }

      saveQuotations(updatedCatalog);
      setCatalog(updatedCatalog);
      if (onQuotationsUpdated) {
        onQuotationsUpdated(updatedCatalog);
      }

      // 2. Recalcula Fichas Técnicas quando houver itens mapeados
      if (mappedToApply.length > 0 && fichasTecnicas.length > 0) {
        const updatedFichas = applyImportedPricesToFichas(
          fichasTecnicas,
          updatedCatalog,
          mappedToApply
        );
        await onSaveBatchFichas(updatedFichas);
      }

      // 3. Salva no Histórico de Compras Reais (DFC) usando SOMENTE o valor dos itens selecionados
      const totalSelecionado = Number(
        selectedOnly
          .reduce((acc, i) => acc + (Number(i.totalPrice) || 0), 0)
          .toFixed(2)
      );
      try {
        addCompraNotaFiscal({
          estabelecimento_nome: parsedReceipt?.storeName || "Supermercado / Atacado",
          data_compra: parsedReceipt?.issueDate || new Date().toISOString().split("T")[0],
          numero_cupom_ou_nfe: parsedReceipt?.accessKey
            ? `NFC-e ${parsedReceipt.accessKey.slice(-6)}`
            : "Cupom Fiscal Importado",
          chave_acesso: parsedReceipt?.accessKey,
          valor_total: totalSelecionado,
          origem:
            activeTab === "nfce_key"
              ? "nfc_chave"
              : activeTab === "upload_xml"
                ? "xml"
                : "cupom_foto",
          itens: selectedOnly.map((it) => ({
            id: `item-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
            descricao: it.rawDescription,
            insumo_correspondente: it.matchedIngredientName || it.rawDescription,
            quantidade: it.quantity,
            unidade: it.unit,
            preco_unitario_pago: it.unitPrice,
            preco_total: it.totalPrice,
            aplicado_ficha_tecnica: Boolean(it.matchedQuotationId),
          })),
        });
      } catch {
        // non-blocking
      }

      setSuccessNotice(
        `✓ ${selectedOnly.length} item(ns) salvos com sucesso (Total: ${formatCurrency(totalSelecionado)})! Compra lançada na DFC e catálogo atualizado.`
      );
      setTimeout(() => {
        onClose();
      }, 2200);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Erro ao salvar atualização de preços."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl text-foreground">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <RefreshCw className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Importador & Atualizador de Preços de Insumos
              </h3>
              <p className="text-xs text-muted-foreground">
                Atualize o custo do supermercado por Nota Fiscal (NFC-e), Cupom ou Planilha
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border/60 bg-secondary/30 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab("nfce_key")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              activeTab === "nfce_key"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            Chave / QR Code da NFC-e
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("upload_xml")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              activeTab === "upload_xml"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload de XML da NF-e
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("photo_cupom")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              activeTab === "photo_cupom"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Foto do Cupom Fiscal
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("paste_csv")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              activeTab === "paste_csv"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Copiar & Colar / CSV
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successNotice}</span>
            </div>
          )}

          {/* TAB 1: NFC-e Key or QR Code */}
          {activeTab === "nfce_key" && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
              <label className="block text-xs font-bold text-foreground">
                Chave de Acesso da NFC-e (44 dígitos) ou Link do QR Code impresso no cupom:
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Ex: 3126 0401 2345 6700 0189 6500 1000 1234 5610 0123 4567"
                  className="flex-1 rounded-xl border border-input bg-background px-3 py-2 text-xs font-mono focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setIsQrScannerOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                  title="Ler QR Code ou Código de Barras da NFC-e com Google ML Kit"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Ler QR / Código (ML Kit)</span>
                </button>
                <button
                  type="button"
                  onClick={handleProcessNfceKey}
                  disabled={isProcessing}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
                >
                  Consultar Nota
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                <span>
                  💡 Disponível em qualquer cupom fiscal de supermercado (NFC-e SEFAZ).
                </span>
                <button
                  type="button"
                  onClick={handleLoadSampleNfce}
                  className="text-primary font-bold hover:underline"
                >
                  Carregar Nota Exemplo (Atacadão / BH)
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Upload XML */}
          {activeTab === "upload_xml" && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
              <label className="block text-xs font-bold text-foreground">
                Selecione o arquivo `.xml` da NF-e / NFC-e emitida pelo fornecedor:
              </label>
              <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-6 text-center hover:border-primary/60 transition-colors">
                <Upload className="h-8 w-8 text-primary mb-2" />
                <p className="text-xs font-semibold text-foreground">
                  Clique para selecionar ou arraste o arquivo XML aqui
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Formatos aceitos: NFe SEFAZ 4.00 (.xml)
                </p>
                <input
                  type="file"
                  accept=".xml"
                  onChange={handleXmlFileUpload}
                  className="mt-3 text-xs text-muted-foreground file:mr-2 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-primary-foreground"
                />
              </div>
            </div>
          )}

          {/* TAB 3: Photo / Receipt image (Gemini Vision Real OCR) */}
          {activeTab === "photo_cupom" && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
              {/* Status / Configuração da Chave Gemini */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary shrink-0" />
                  <span className="font-bold text-foreground">
                    Leitura Automática por Foto (Gemini Vision IA)
                  </span>
                </div>
                {resolveGeminiApiKey(geminiKeyInput).apiKey && !showKeyConfig ? (
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ API Conectada {ocrModelUsed ? `(${ocrModelUsed})` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowKeyConfig(true)}
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Alterar chave
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    Chave API necessária
                  </span>
                )}
              </div>

              {showKeyConfig && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2 text-xs">
                  <p className="font-bold text-foreground">
                    Cole sua chave gratuita da API do Google Gemini (salva apenas na sua empresa/aparelho):
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      value={geminiKeyInput}
                      onChange={(e) => setGeminiKeyInput(e.target.value)}
                      placeholder="AIzaSy..."
                      className="flex-1 rounded-xl border border-input bg-background px-3 py-2 text-xs font-mono focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveGeminiKey}
                      className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                    >
                      Salvar Chave
                    </button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Não tem chave ainda? Crie gratuitamente em{" "}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary font-bold underline"
                    >
                      aistudio.google.com/apikey
                    </a>
                    . A chave não fica no código público; fica guardada só na sua conta/aparelho.
                  </p>
                </div>
              )}

              <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-primary/40 bg-card/50 p-6 text-center hover:border-primary transition-colors">
                {isProcessing ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <RefreshCw className="h-8 w-8 text-primary animate-spin" />
                    <p className="text-xs font-bold text-foreground">
                      Lendo itens, quantidades e preços do cupom com Gemini Vision IA...
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Isso leva cerca de 3 a 6 segundos.
                    </p>
                  </div>
                ) : (
                  <>
                    <Camera className="h-8 w-8 text-primary mb-2" />
                    <p className="text-xs font-bold text-foreground">
                      Fotografe o Cupom Fiscal ou escolha uma foto da galeria
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1 max-w-md">
                      A IA extrai automaticamente o nome do supermercado, data, todos os produtos, quantidades e preços pagos — depois você marca apenas os ingredientes que deseja lançar!
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      <label className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 cursor-pointer">
                        <Camera className="h-4 w-4" />
                        <span>Tirar Foto (Câmera)</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-xs font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer">
                        <Upload className="h-4 w-4" />
                        <span>Escolher da Galeria</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>

              {photoPreviewUrl && (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-2.5">
                  <img
                    src={photoPreviewUrl}
                    alt="Prévia do cupom fiscal"
                    className="h-16 w-16 rounded-lg object-cover border border-border shrink-0"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-foreground">Foto do cupom carregada</p>
                    <p className="text-[11px] text-muted-foreground">
                      Confira os itens extraídos abaixo. Você pode editar qualquer preço ou quantidade antes de aplicar.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Paste CSV / Spreadsheet text */}
          {activeTab === "paste_csv" && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-foreground">
                  Cole as linhas da nota fiscal, planilha ou mensagem:
                </label>
                <button
                  type="button"
                  onClick={handleLoadSampleCsv}
                  className="text-[11px] font-bold text-primary hover:underline"
                >
                  Preencher Exemplo
                </button>
              </div>
              <textarea
                rows={5}
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                placeholder="Exemplo (Produto; Preço; Quantidade):&#10;LEITE CONDENSADO MOÇA 395G; 6.89; 6&#10;CREME DE LEITE ITALAC 200G; 2.49; 10&#10;NUTELLA 650G; 39.90; 2"
                className="w-full rounded-xl border border-input bg-background p-3 text-xs font-mono focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={handleProcessCsv}
                disabled={isProcessing}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
              >
                Processar Texto Colado
              </button>
            </div>
          )}

          {/* PARSED RECEIPT CONCILIATION TABLE */}
          {parsedReceipt && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary/40 p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-foreground">
                    <Store className="h-4 w-4 text-primary shrink-0" />
                    Onde comprou:
                  </span>
                  <input
                    type="text"
                    value={parsedReceipt.storeName}
                    onChange={(e) => handleStoreNameChange(e.target.value)}
                    placeholder="Nome do Supermercado..."
                    className="rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-semibold text-foreground focus:border-primary focus:outline-none w-44 sm:w-56"
                    title="Edite o nome do estabelecimento onde comprou"
                  />
                  {estabelecimentos.length > 0 && (
                    <select
                      onChange={(e) => {
                        if (e.target.value) handleStoreNameChange(e.target.value);
                      }}
                      defaultValue=""
                      className="rounded-lg border border-input bg-background px-2 py-1 text-xs text-muted-foreground focus:border-primary focus:outline-none"
                      title="Escolha um dos mercados cadastrados"
                    >
                      <option value="" disabled>
                        Ou selecione cadastrado...
                      </option>
                      {estabelecimentos.map((e) => {
                        const cityLabel = e.cidade ? ` (${e.cidade.split(" - ")[0]})` : "";
                        return (
                          <option
                            key={e.id}
                            value={`${e.nome}${cityLabel}`}
                          >
                            {e.nome}{cityLabel}
                          </option>
                        );
                      })}
                    </select>
                  )}
                  {parsedReceipt.issueDate && (
                    <span className="flex items-center gap-1 text-muted-foreground ml-2">
                      <Calendar className="h-3.5 w-3.5" />
                      {new Date(parsedReceipt.issueDate).toLocaleDateString(
                        "pt-BR"
                      )}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    Total Selecionado:{" "}
                    <strong className="text-primary text-sm">
                      {formatCurrency(selectedTotalValue)}
                    </strong>
                    {parsedReceipt.totalValue > 0 &&
                      Math.abs(parsedReceipt.totalValue - selectedTotalValue) > 0.01 && (
                        <span className="ml-1.5 text-[11px] text-muted-foreground">
                          (Cupom completo: {formatCurrency(parsedReceipt.totalValue)})
                        </span>
                      )}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSelectAll(true)}
                      className="text-[11px] font-bold text-primary hover:underline"
                    >
                      Marcar Todos
                    </button>
                    <span className="text-muted-foreground">|</span>
                    <button
                      type="button"
                      onClick={() => handleSelectAll(false)}
                      className="text-[11px] font-bold text-muted-foreground hover:underline"
                    >
                      Desmarcar
                    </button>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-secondary/50 font-bold text-foreground">
                    <tr>
                      <th className="py-2.5 px-3 w-8"></th>
                      <th className="py-2.5 px-3">Item da Nota / Cupom</th>
                      <th className="py-2.5 px-3">Qtd</th>
                      <th className="py-2.5 px-3">Preço Unit. Pago</th>
                      <th className="py-2.5 px-3">Vincular ao Insumo do Cardápio</th>
                      <th className="py-2.5 px-3 text-right">Comparativo (Δ)</th>
                      <th className="py-2.5 px-2 text-center w-10">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedItems.map((item) => {
                      const oldPrice = item.matchedQuotationId
                        ? catalogPriceMap.get(item.matchedQuotationId)
                        : null;
                      const hasDelta = oldPrice !== undefined && oldPrice !== null && oldPrice > 0;
                      const deltaVal = hasDelta ? item.unitPrice - oldPrice : 0;
                      const deltaPct = hasDelta
                        ? Number(((deltaVal / oldPrice) * 100).toFixed(1))
                        : 0;

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-secondary/30 transition-colors ${
                            item.selected ? "bg-primary/5" : ""
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={() => handleToggleSelectItem(item.id)}
                              className="accent-primary h-4 w-4 rounded cursor-pointer"
                              title={item.selected ? "Desmarcar para não importar" : "Marcar para importar"}
                            />
                          </td>
                          <td className="py-2.5 px-3 font-medium text-foreground">
                            {item.rawDescription}
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <LocaleNumberInput
                                maxDecimals={3}
                                fallbackOnBlur={1}
                                value={item.quantity}
                                onValueChange={(val) =>
                                  handleQuantityChange(item.id, val ?? 0)
                                }
                                className="w-14 rounded-md border border-input bg-background px-1.5 py-1 text-center text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                                title="Edite ou apague a quantidade se necessário"
                              />
                              <span>{item.unit}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1">
                              <span className="text-muted-foreground text-[11px] font-mono">R$</span>
                              <LocaleCurrencyInput
                                value={item.unitPrice}
                                onValueChange={(val) =>
                                  handlePriceChange(item.id, val ?? 0)
                                }
                                className="w-20 rounded-md border border-input bg-background px-1.5 py-1 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                                title="Edite ou apague o preço unitário com o separador da moeda"
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={item.matchedQuotationId || ""}
                              onChange={(e) =>
                                handleChangeMatch(item.id, e.target.value)
                              }
                              className="w-full max-w-xs rounded-lg border border-input bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
                            >
                              <option value="">✨ Cadastrar como novo insumo (não vincular)</option>
                              {catalog.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.produto} ({cat.preco_atacado})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium">
                            {hasDelta ? (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  deltaVal < 0
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : deltaVal > 0
                                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                      : "bg-secondary text-muted-foreground"
                                }`}
                              >
                                {deltaVal < 0 ? (
                                  <TrendingDown className="h-3 w-3" />
                                ) : deltaVal > 0 ? (
                                  <TrendingUp className="h-3 w-3" />
                                ) : null}
                                {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-[11px]">
                                Novo item
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              className="rounded p-1 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                              title="Excluir este item da importação"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Action Button */}
              <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  <strong>{selectedOnlyItems.length}</strong> item(ns) selecionado(s) • Total a lançar:{" "}
                  <strong className="text-foreground">{formatCurrency(selectedTotalValue)}</strong>
                </p>
                <button
                  type="button"
                  onClick={handleApplyUpdates}
                  disabled={isProcessing || selectedOnlyItems.length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  Salvar {selectedOnlyItems.length} Item(ns) no App ({formatCurrency(selectedTotalValue)})
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border px-5 py-3 text-right bg-secondary/20">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            Fechar
          </button>
        </div>
      </div>

      <BarcodeScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        allowRawQrValue
        title="Ler QR Code ou Código de Barras da NFC-e"
        onScanSuccess={(scannedValue) => {
          setKeyInput(scannedValue);
          setIsQrScannerOpen(false);
          try {
            const res = parseNfceKeyOrQr(scannedValue, catalog);
            setParsedReceipt(res);
            setSelectedItems(res.items);
          } catch {
            // mantém preenchido no campo para revisão e edição manual pelo teclado
          }
        }}
      />
    </div>
  );
};
