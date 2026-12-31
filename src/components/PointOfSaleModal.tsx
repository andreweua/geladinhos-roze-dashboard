import React, { useCallback, useMemo, useState, useEffect } from "react";
import {
  X,
  Plus,
  Minus,
  Trash2,
  QrCode,
  Copy,
  Check,
  Send,
  CreditCard,
  Banknote,
  Sparkles,
  Smartphone,
  User,
  ShoppingBag,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  Percent,
  Radio,
  Loader2,
  CheckCircle2,
  Zap,
  Building2,
  AlertCircle,
  FileText,
  Receipt,
  Lock,
  Camera,
  Barcode,
  Search,
  Printer,
  Train,
  Award,
  Truck,
  MapPin,
  Store,
  Eye,
  EyeOff,
  RefreshCw,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { BRAND_CONFIG, getCustomBrandConfig } from "@/config/brand.config";
import { formatCurrency, formatNumber, PAYMENT_METHOD_LABELS, parseLocaleNumber } from "@/lib/utils";
import { LocaleCurrencyInput } from "@/components/ui/LocaleInputs";
import { buildDailySaleCode, buildPixOrderDescription, generatePixPayload } from "@/lib/pix";
import {
  buildCouponFooter,
  buildCouponHeader,
  COUPON_DIVIDER,
  DEFAULT_STOREFRONT_URL,
} from "@/lib/whatsappTemplates";
import { EstoquePorProduto, PaymentMethod, CanalVenda } from "@/types/dashboard";
import { getLocalSnapshot, NewSalePayload } from "@/services/dataService";
import { CashShift, getShiftDurationStatus, MAX_CASH_SHIFT_HOURS } from "@/services/cashShiftService";
import {
  searchCustomers,
  buscarCliente,
  formatPhoneBr,
  ClienteRecorrente,
  getCustomerLoyaltySummary,
  getPassaporteGrid,
} from "@/services/customerService";
import { getActiveCompany, getActiveCompanyId } from "@/services/companyService";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  createStonePixCharge,
  subscribeToPixSettlement,
  simulateStoneWebhookPayment,
  StonePixResult,
} from "@/services/stonePixService";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { consultarProdutoPorGtin } from "@/services/gtinService";
import { getCurrentUser } from "@/services/authService";
import { Button } from "@/components/ui/primitives";

interface PointOfSaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventoryByFlavor: EstoquePorProduto[];
  onSubmitSale: (payload: NewSalePayload) => Promise<void>;
  currentShift?: CashShift | null;
  onOpenCashShift?: () => void;
  empresaId?: string;
  permitirEstoqueNegativo?: boolean;
  onOpenCreateProduct?: () => void;
  onRefreshCatalog?: () => void;
  isRefreshingCatalog?: boolean;
}

export const PointOfSaleModal: React.FC<PointOfSaleModalProps> = ({
  isOpen,
  onClose,
  inventoryByFlavor,
  onSubmitSale,
  currentShift,
  onOpenCashShift,
  empresaId,
  permitirEstoqueNegativo,
  onOpenCreateProduct,
  onRefreshCatalog,
  isRefreshingCatalog = false,
}) => {
  // Contexto multi-tenant estrito da empresa ativa
  const activeCompany = useMemo(() => getActiveCompany(), [isOpen, empresaId]);
  const activeEmpresaId = empresaId || activeCompany.id;
  const allowNegativeStock =
    permitirEstoqueNegativo ?? activeCompany.permitirEstoqueNegativo ?? false;

  // Permissões: Administrador Master ou da Empresa vs Operador de Caixa / Vendedor (PIN)
  const currentUser = useMemo(() => getCurrentUser(), [isOpen]);
  const isAdmin = currentUser?.role === "admin";

  // Controle de visibilidade da margem de lucro (sempre oculta por padrão por segurança contra visão de clientes)
  const [showProfit, setShowProfit] = useState<boolean>(() => {
    try {
      return localStorage.getItem("pdv_admin_show_profit") === "true";
    } catch {
      return false;
    }
  });

  const toggleShowProfit = () => {
    setShowProfit((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("pdv_admin_show_profit", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Step 1: Items selection & Customer details | Step 2: Payment & Pix confirmation
  const [step, setStep] = useState<"cart" | "payment">("cart");

  // Cart Quantities: produto_id -> quantity
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  // Customer details & CRM & LGPD
  const [identificarCliente, setIdentificarCliente] = useState<boolean>(true);
  const [clienteNome, setClienteNome] = useState<string>("");
  const [clienteTelefone, setClienteTelefone] = useState<string>("");
  const [saleDateTime, setSaleDateTime] = useState<string>(""); // Vazio = Agora (tempo real); preenchido = Venda retroativa
  const [selectedCustomer, setSelectedCustomer] = useState<ClienteRecorrente | null>(null);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);

  // Delivery Mode & Address (Requisitos Na Estação vs Delivery)
  const [tipoEntrega, setTipoEntrega] = useState<"NA_ESTACAO" | "DELIVERY">("NA_ESTACAO");
  const [plataformaDelivery, setPlataformaDelivery] = useState<string>("Delivery Próprio");
  const [enderecoEntrega, setEnderecoEntrega] = useState<string>("");

  // Plataformas de delivery aceitas pela empresa
  const plataformasDisponiveis = useMemo(() => {
    if (activeCompany?.plataformasDelivery && activeCompany.plataformasDelivery.length > 0) {
      return activeCompany.plataformasDelivery;
    }
    return ["Delivery Próprio", "iFood", "AiQFome", "WhatsApp Delivery"];
  }, [activeCompany?.plataformasDelivery]);

  // Rota do Bilhete (Linha Matriz x Cidade PDV)
  const rotaLinha = useMemo(() => {
    const matriz = activeCompany?.cupomConfig?.linhaOrigemMatriz?.trim() || "Conselheiro Lafaiete - MG";
    const cidadeAtual = activeCompany?.cidade?.trim() || "Jaú - SP";
    return `${matriz} x ${cidadeAtual}`;
  }, [activeCompany]);

  // Sales Channel (Origem da Venda)
  const [canalVenda, setCanalVenda] = useState<CanalVenda>("Balcao");

  // Payment method
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Pix");

  // Cash change calculator state
  const [valorPagoDinheiro, setValorPagoDinheiro] = useState<string>("");

  // Interaction feedback states
  const [copiedPix, setCopiedPix] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");

  // Barcode Scanner & Duplicate Detection states
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    product: EstoquePorProduto;
    currentQty: number;
    barcode: string;
  } | null>(null);

  // Stone OpenBank Dynamic Pix states
  const [stonePixData, setStonePixData] = useState<StonePixResult | null>(null);
  const [isGeneratingPix, setIsGeneratingPix] = useState<boolean>(false);
  const [paymentStatus, setPaymentStatus] = useState<"idle" | "waiting" | "paid">("idle");
  const [isSimulatingWebhook, setIsSimulatingWebhook] = useState<boolean>(false);
  const [successAnimation, setSuccessAnimation] = useState<boolean>(false);
  const [applyFreeTripRedemption, setApplyFreeTripRedemption] = useState<boolean>(false);
  const [autoPixMonitorReceipt, setAutoPixMonitorReceipt] = useState<{
    origem: string;
    valor: number;
    pagador?: string;
    at: string;
  } | null>(null);

  // Merchant Ton Config (dinâmico com overrides do painel de configurações)
  const ton = useMemo(() => getCustomBrandConfig().tonConfig, [isOpen]);

  // Clientes sugeridos para autocomplete CRM estritamente isolado pelo tenant ativo
  const matchingCustomers = useMemo(() => {
    const query = clienteTelefone.trim() || clienteNome.trim();
    if (!query) return [];
    return searchCustomers(query, activeEmpresaId);
  }, [clienteTelefone, clienteNome, activeEmpresaId]);

  // Selected items calculation
  const selectedItems = useMemo(() => {
    return inventoryByFlavor
      .map((prod) => ({
        ...prod,
        qtdSelecionada: quantities[prod.produto_id] || 0,
      }))
      .filter((i) => i.qtdSelecionada > 0);
  }, [inventoryByFlavor, quantities]);

  // Itens selecionados sem estoque suficiente
  const produtosSemEstoque = useMemo(() => {
    return selectedItems.filter(
      (item) => item.quantidade_disponivel <= 0 || item.qtdSelecionada > item.quantidade_disponivel
    );
  }, [selectedItems]);

  const totalUnidades = useMemo(() => {
    return selectedItems.reduce((acc, item) => acc + item.qtdSelecionada, 0);
  }, [selectedItems]);

  // Resumo de Fidelidade do Passaporte da Estrada Real do Cliente
  const customerLoyalty = useMemo(() => {
    const unidadesPagas = applyFreeTripRedemption ? Math.max(0, totalUnidades - 1) : totalUnidades;
    return getCustomerLoyaltySummary(selectedCustomer, unidadesPagas);
  }, [selectedCustomer, totalUnidades, applyFreeTripRedemption]);

  // Proteção de Margem: ao resgatar 1 geladinho grátis, aplica automaticamente no sabor de MENOR valor do carrinho
  const freeTripDiscountItem = useMemo(() => {
    if (!applyFreeTripRedemption || !customerLoyalty.hasFreeTrip || selectedItems.length === 0) {
      return null;
    }
    return [...selectedItems].sort((a, b) => a.preco_venda - b.preco_venda)[0];
  }, [applyFreeTripRedemption, customerLoyalty.hasFreeTrip, selectedItems]);

  const freeTripDiscountAmount = freeTripDiscountItem ? freeTripDiscountItem.preco_venda : 0;

  const subtotalBrutoVenda = useMemo(() => {
    return selectedItems.reduce(
      (acc, item) => acc + item.qtdSelecionada * item.preco_venda,
      0
    );
  }, [selectedItems]);

  const totalVenda = useMemo(() => {
    return Math.max(0, Number((subtotalBrutoVenda - freeTripDiscountAmount).toFixed(2)));
  }, [subtotalBrutoVenda, freeTripDiscountAmount]);

  // Monta os itens da venda separando a 1 unidade cortesia a R$ 0,00 (baixa estoque + CMV na DRE + R$ 0 no caixa/DFC)
  const buildSaleItemsPayload = useCallback(() => {
    const result: Array<{ produto_id: string; quantidade: number; preco_unitario?: number }> = [];
    for (const item of selectedItems) {
      if (freeTripDiscountItem && item.produto_id === freeTripDiscountItem.produto_id) {
        if (item.qtdSelecionada > 1) {
          result.push({
            produto_id: item.produto_id,
            quantidade: item.qtdSelecionada - 1,
            preco_unitario: item.preco_venda,
          });
        }
        result.push({
          produto_id: item.produto_id,
          quantidade: 1,
          preco_unitario: 0,
        });
      } else {
        result.push({
          produto_id: item.produto_id,
          quantidade: item.qtdSelecionada,
          preco_unitario: item.preco_venda,
        });
      }
    }
    return result;
  }, [selectedItems, freeTripDiscountItem]);

  useEffect(() => {
    if (!customerLoyalty.hasFreeTrip && applyFreeTripRedemption) {
      setApplyFreeTripRedemption(false);
    }
  }, [customerLoyalty.hasFreeTrip, applyFreeTripRedemption]);

  // Trava de segurança no carrinho (permite totalVenda === 0 quando é resgate integral de 1 geladinho cortesia)
  const isCartEmpty =
    selectedItems.length === 0 ||
    totalUnidades === 0 ||
    (!freeTripDiscountItem && totalVenda <= 0);
  const hasStockViolation = !allowNegativeStock && produtosSemEstoque.length > 0;
  // Se "Identificar Passageiro / Cliente" estiver marcado, obriga informar Nome e WhatsApp (desmarque para venda rápida anônima)
  const isCustomerDataMissing =
    identificarCliente &&
    (!clienteNome.trim() || clienteTelefone.replace(/\D/g, "").length < 8);
  const resolvedSaleDateIso = saleDateTime ? new Date(saleDateTime).toISOString() : undefined;

  const custoTotalVenda = useMemo(() => {
    return selectedItems.reduce(
      (acc, item) => acc + item.qtdSelecionada * item.custo_estimado,
      0
    );
  }, [selectedItems]);

  const lucroEstimadoVenda = useMemo(() => {
    return Math.max(0, totalVenda - custoTotalVenda);
  }, [totalVenda, custoTotalVenda]);

  // Ton fee calculations
  const tonFeeRate = ton.rates[paymentMethod] || 0;
  const tonFeeAmount = Number((totalVenda * (tonFeeRate / 100)).toFixed(2));
  const repasseLiquidoTon = Number((totalVenda - tonFeeAmount).toFixed(2));

  // Dados reais de Pix da empresa ativa (Multi-Tenant: sempre prioriza o cadastro da empresa no Supabase)
  const effectivePixKey = (activeCompany.chavePix || ton.pixKey || "").trim();
  const effectiveMerchantName = (activeCompany.nome || ton.merchantName || "Estacao da Ro").trim();
  const effectiveMerchantCity = (
    (activeCompany.cidade || "").split("-")[0].trim() ||
    ton.merchantCity ||
    "JAU"
  ).trim();

  // Código sequencial diário no padrão oficial #AAAAMMDD-local-SEQ (pa = PDV Adm, pv = PDV Vendedor)
  const dailyOrderCodeInfo = useMemo(() => {
    const user = getCurrentUser();
    const origin: "pa" | "pv" = user?.role === "admin" ? "pa" : "pv";
    const refDate = saleDateTime ? new Date(saleDateTime) : new Date();
    const refYmd = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, "0")}-${String(refDate.getDate()).padStart(2, "0")}`;
    const snap = getLocalSnapshot(activeEmpresaId);
    const sameDayCount = (snap.vendas || []).filter((v) => {
      const vd = new Date(v.data_venda);
      const vYmd = `${vd.getFullYear()}-${String(vd.getMonth() + 1).padStart(2, "0")}-${String(vd.getDate()).padStart(2, "0")}`;
      return vYmd === refYmd;
    }).length;
    return buildDailySaleCode(origin, sameDayCount + 1, refDate);
  }, [isOpen, activeEmpresaId, saleDateTime, step]);

  // Descrição do Pix (campo 26-02) com código + resumo dos sabores vendidos
  const pixItemsDescription = useMemo(() => {
    return buildPixOrderDescription(
      dailyOrderCodeInfo.orderCode,
      selectedItems.map((i) => ({ nome: i.nome, quantidade: i.qtdSelecionada }))
    );
  }, [dailyOrderCodeInfo.orderCode, selectedItems]);

  // Dynamic Pix BR Code Payload fallback
  const pixData = useMemo(() => {
    if (totalVenda <= 0) return { payload: "", txId: dailyOrderCodeInfo.txId, cleanKey: effectivePixKey };
    return generatePixPayload({
      pixKey: effectivePixKey,
      merchantName: effectiveMerchantName,
      merchantCity: effectiveMerchantCity,
      amount: totalVenda,
      txId: dailyOrderCodeInfo.txId,
      description: pixItemsDescription,
    });
  }, [totalVenda, effectivePixKey, effectiveMerchantName, effectiveMerchantCity, dailyOrderCodeInfo, pixItemsDescription]);

  // Efeito para gerar cobrança dinâmica Pix assim que entra no passo de pagamento
  useEffect(() => {
    if (step === "payment" && paymentMethod === "Pix" && totalVenda > 0) {
      let isCancelled = false;
      setIsGeneratingPix(true);
      createStonePixCharge({
        amount: totalVenda,
        description: pixItemsDescription,
        txId: dailyOrderCodeInfo.txId,
        cliente_nome: clienteNome.trim() || undefined,
        cliente_telefone: clienteTelefone.trim() || undefined,
        pixKey: effectivePixKey,
        merchantName: effectiveMerchantName,
        merchantCity: effectiveMerchantCity,
        itens: selectedItems.map((i) => ({
          produto_id: i.produto_id,
          quantidade: i.qtdSelecionada,
          preco_unitario: i.preco_venda,
        })),
      })
        .then((res) => {
          if (!isCancelled) {
            setStonePixData(res);
            setPaymentStatus("waiting");
          }
        })
        .catch((err) => {
          console.warn("Falha ao gerar Pix Stone:", err);
        })
        .finally(() => {
          if (!isCancelled) setIsGeneratingPix(false);
        });

      return () => {
        isCancelled = true;
      };
    }
  }, [step, paymentMethod, totalVenda, totalUnidades]);

  // Escuta em Tempo Real o Mini-App PereiraLabs Pix Monitor (PagBank / Ton) também para vendas no PDV!
  useEffect(() => {
    if (step !== "payment" || paymentMethod !== "Pix" || totalVenda <= 0) {
      setAutoPixMonitorReceipt(null);
      return;
    }
    if (!checkIsSupabaseConfigured() || !supabase) return;

    const ch = supabase
      .channel(`pdv-pix-monitor-${activeEmpresaId}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "pix_notificacoes",
          filter: `empresa_id=eq.${activeEmpresaId}`,
        },
        (payload: any) => {
          const row = payload?.new;
          if (!row) return;
          const val = Number(row.valor) || 0;
          if (Math.abs(val - totalVenda) <= 0.02) {
            setPaymentStatus("paid");
            setAutoPixMonitorReceipt({
              origem: String(row.origem || "pagbank_notif"),
              valor: val,
              pagador: row.pagador_nome ? String(row.pagador_nome) : undefined,
              at: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(ch);
    };
  }, [step, paymentMethod, totalVenda, activeEmpresaId]);

  // Escuta WebSocket em Tempo Real (Supabase Realtime) para liquidação automática via Webhook
  useEffect(() => {
    if (step === "payment" && paymentMethod === "Pix" && stonePixData?.venda_id) {
      setPaymentStatus("waiting");
      const unsubscribe = subscribeToPixSettlement(stonePixData.venda_id, async () => {
        setPaymentStatus("paid");
        setSuccessAnimation(true);
        await onSubmitSale({
          empresaId: activeEmpresaId,
          forma_pagamento: "Pix",
          cliente_nome: identificarCliente && clienteNome.trim() ? clienteNome.trim() : undefined,
          cliente_telefone: identificarCliente && clienteTelefone.trim() ? clienteTelefone.trim() : undefined,
          canal_venda: canalVenda,
          tipo_entrega: tipoEntrega,
          plataforma_delivery: tipoEntrega === "DELIVERY" ? plataformaDelivery : undefined,
          endereco_entrega: tipoEntrega === "DELIVERY" ? enderecoEntrega.trim() || undefined : undefined,
          linha_rota: rotaLinha,
          status: "concluida",
          data_venda: resolvedSaleDateIso,
          pix_txid: stonePixData.txid,
          pix_copia_cola: stonePixData.copia_e_cola,
          resgatar_viagem_gratis: Boolean(freeTripDiscountItem),
          itens: buildSaleItemsPayload(),
        });

        setTimeout(() => {
          setSuccessAnimation(false);
          setQuantities({});
          setClienteNome("");
          setClienteTelefone("");
          setEnderecoEntrega("");
          setTipoEntrega("NA_ESTACAO");
          setSelectedCustomer(null);
          setCanalVenda("Balcao");
          setStep("cart");
          setPaymentStatus("idle");
          onClose();
        }, 2800);
      });

      return () => {
        unsubscribe();
      };
    }
  }, [step, paymentMethod, stonePixData?.venda_id]);

  if (!isOpen) return null;

  const handleQtyChange = (produtoId: string, delta: number) => {
    const item = inventoryByFlavor.find((p) => p.produto_id === produtoId);
    const maxDisponivel = item ? item.quantidade_disponivel : 0;

    setQuantities((prev) => {
      const current = prev[produtoId] || 0;
      if (!allowNegativeStock && delta > 0 && current >= maxDisponivel) {
        return prev;
      }
      const next = allowNegativeStock
        ? Math.max(0, current + delta)
        : Math.max(0, Math.min(maxDisponivel, current + delta));
      return { ...prev, [produtoId]: next };
    });
  };

  const handleSetExactQty = (produtoId: string, val: number) => {
    const item = inventoryByFlavor.find((p) => p.produto_id === produtoId);
    const maxDisponivel = item ? item.quantidade_disponivel : 0;
    setQuantities((prev) => ({
      ...prev,
      [produtoId]: allowNegativeStock
        ? Math.max(0, val)
        : Math.max(0, Math.min(maxDisponivel, val)),
    }));
  };

  const activePixPayload = stonePixData?.copia_e_cola || pixData.payload;
  const activeTxId = stonePixData?.txid || pixData.txId;

  const handleCopyPix = async () => {
    if (!activePixPayload) return;
    try {
      await navigator.clipboard.writeText(activePixPayload);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      // fallback
    }
  };

  const isTematicoPdv = activeCompany?.cupomConfig?.tipoCupom !== "padrao_comercial";

  const handleSendWhatsAppOrder = () => {
    const cleanPhone = clienteTelefone.replace(/\D/g, "");
    const greetingName = clienteNome.trim() ? clienteNome.trim() : "Passageiro(a)";

    const itemsSummary = selectedItems
      .map(
        (i) =>
          `  • *${i.qtdSelecionada}x ${i.nome}*\n    (${formatCurrency(i.preco_venda)} un.) -> *${formatCurrency(
            i.qtdSelecionada * i.preco_venda
          )}*`
      )
      .join("\n");

    const header = buildCouponHeader({
      companyName: effectiveMerchantName,
      city: activeCompany?.cidade,
      title: `PEDIDO ${dailyOrderCodeInfo.orderCode}`,
      isTematico: isTematicoPdv,
    });

    const footer = buildCouponFooter({
      siteUrl: DEFAULT_STOREFRONT_URL,
      callToAction: "Próximo pedido mais rápido pelo site:",
      isTematico: isTematicoPdv,
    });

    const message = `${header}
👤 *Cliente:* ${greetingName}
${COUPON_DIVIDER}
🍦 *ITENS DO PEDIDO:*
${itemsSummary}
${COUPON_DIVIDER}
💰 *TOTAL A PAGAR: ${formatCurrency(totalVenda)}*
💳 *Pagamento:* Pix (Padrão Banco Central)
🆔 *Código Pix (txid):* \`${activeTxId}\`
${COUPON_DIVIDER}
📲 *COMO PAGAR NO APP DO SEU BANCO:*
1️⃣ Copie o código *Pix Copia e Cola* abaixo (ou a próxima mensagem com o código puro)
2️⃣ Abra o app do seu banco → *Pix* → *Pix Copia e Cola*
3️⃣ Cole o código, confira o valor (*${formatCurrency(totalVenda)}*) e confirme!

🔑 *PIX COPIA E COLA:*
\`\`\`
${activePixPayload}
\`\`\`

🔑 *Chave Pix Direta:* ${effectivePixKey}
_(Favorecido: ${effectiveMerchantName})_

✅ Assim que pagar, envie o comprovante aqui para separarmos na hora! 🛵✨
${footer}`;

    const targetUrl = cleanPhone
      ? `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    window.open(targetUrl, "_blank");
  };

  // Envia uma 2ª mensagem contendo APENAS o código Pix Copia e Cola puro
  // Assim o cliente segura a mensagem no WhatsApp, copia em 1 toque e cola direto no app do banco!
  const handleSendWhatsAppPixOnly = () => {
    if (!activePixPayload) return;
    const cleanPhone = clienteTelefone.replace(/\D/g, "");
    const targetUrl = cleanPhone
      ? `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(activePixPayload)}`
      : `https://wa.me/?text=${encodeURIComponent(activePixPayload)}`;
    window.open(targetUrl, "_blank");
  };

  // Simulação imediata do Webhook Stone OpenBank para testes
  const handleSimulatePaymentWebhook = async () => {
    if (!stonePixData || isSimulatingWebhook) return;
    if (isCartEmpty) {
      alert("O carrinho está vazio. Adicione pelo menos 1 produto para finalizar.");
      return;
    }
    if (!allowNegativeStock && hasStockViolation) {
      alert("Venda bloqueada: Não é permitido vender produtos sem estoque ou acima do saldo disponível.");
      return;
    }
    // Trava de segurança: exige dados do cliente quando a identificação estiver ativada
    if (isCustomerDataMissing) {
      alert("Preencha o Nome e o WhatsApp do cliente ou desmarque 'Identificar Passageiro / Cliente' para venda rápida anônima.");
      return;
    }

    if (!currentShift) {
      if (onOpenCashShift) {
        onClose();
        onOpenCashShift();
      }
      return;
    }
    setIsSimulatingWebhook(true);
    try {
      await simulateStoneWebhookPayment(stonePixData.txid, stonePixData.venda_id);
      setPaymentStatus("paid");
      setSuccessAnimation(true);

      await onSubmitSale({
        empresaId: activeEmpresaId,
        forma_pagamento: "Pix",
        cliente_nome: identificarCliente && clienteNome.trim() ? clienteNome.trim() : undefined,
        cliente_telefone: identificarCliente && clienteTelefone.trim() ? clienteTelefone.trim() : undefined,
        canal_venda: canalVenda,
        tipo_entrega: tipoEntrega,
        plataforma_delivery: tipoEntrega === "DELIVERY" ? plataformaDelivery : undefined,
        endereco_entrega: tipoEntrega === "DELIVERY" ? enderecoEntrega.trim() || undefined : undefined,
        linha_rota: rotaLinha,
        status: "concluida",
        data_venda: resolvedSaleDateIso,
        pix_txid: stonePixData.txid,
        pix_copia_cola: stonePixData.copia_e_cola,
        resgatar_viagem_gratis: Boolean(freeTripDiscountItem),
        itens: buildSaleItemsPayload(),
      });

      setTimeout(() => {
        setSuccessAnimation(false);
        setQuantities({});
        setClienteNome("");
        setClienteTelefone("");
        setEnderecoEntrega("");
        setTipoEntrega("NA_ESTACAO");
        setSelectedCustomer(null);
        setCanalVenda("Balcao");
        setStep("cart");
        setPaymentStatus("idle");
        onClose();
      }, 2800);
    } catch (err) {
      console.error("Erro ao simular webhook Stone:", err);
    } finally {
      setIsSimulatingWebhook(false);
    }
  };

  const shiftDuration = useMemo(() => getShiftDurationStatus(currentShift), [currentShift, isOpen]);
  const isShiftExpired = Boolean(shiftDuration?.isExpired24h);

  const handleConfirmAndFinalizeSale = async () => {
    if (isCartEmpty || isSubmitting) return;

    if (isShiftExpired) {
      alert(
        `Caixa aberto há mais de ${MAX_CASH_SHIFT_HOURS} horas (${shiftDuration?.elapsedLabel}). Feche o turno atual e abra um novo caixa para continuar vendendo.`
      );
      if (onOpenCashShift) {
        onClose();
        onOpenCashShift();
      }
      return;
    }

    // Trava de segurança: impede vender sem estoque se empresa não permitir estoque negativo
    if (!allowNegativeStock && hasStockViolation) {
      alert("Venda bloqueada: Não é permitido vender produtos sem estoque ou acima do saldo disponível.");
      return;
    }

    // Trava de segurança: exige dados do cliente quando a identificação estiver ativada
    if (isCustomerDataMissing) {
      alert("Preencha o Nome e o WhatsApp do cliente ou desmarque 'Identificar Passageiro / Cliente' para venda rápida anônima.");
      return;
    }

    if (!currentShift) {
      if (onOpenCashShift) {
        onClose();
        onOpenCashShift();
      }
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitSale({
        empresaId: activeEmpresaId,
        forma_pagamento: paymentMethod,
        cliente_nome: identificarCliente && clienteNome.trim() ? clienteNome.trim() : undefined,
        cliente_telefone: identificarCliente && clienteTelefone.trim() ? clienteTelefone.trim() : undefined,
        canal_venda: canalVenda,
        tipo_entrega: tipoEntrega,
        plataforma_delivery: tipoEntrega === "DELIVERY" ? plataformaDelivery : undefined,
        endereco_entrega: tipoEntrega === "DELIVERY" ? enderecoEntrega.trim() || undefined : undefined,
        linha_rota: rotaLinha,
        status: "concluida",
        data_venda: resolvedSaleDateIso,
        pix_txid: paymentMethod === "Pix" ? activeTxId : undefined,
        pix_copia_cola: paymentMethod === "Pix" ? activePixPayload : undefined,
        resgatar_viagem_gratis: Boolean(freeTripDiscountItem),
        itens: buildSaleItemsPayload(),
      });

      // Reset and close
      setQuantities({});
      setApplyFreeTripRedemption(false);
      setSaleDateTime("");
      setClienteNome("");
      setClienteTelefone("");
      setEnderecoEntrega("");
      setTipoEntrega("NA_ESTACAO");
      setSelectedCustomer(null);
      setCanalVenda("Balcao");
      setStep("cart");
      setPaymentStatus("idle");
      setAutoPixMonitorReceipt(null);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  // Se o operador gerou QR Code Pix e saiu sem finalizar, salva a venda como "pendente"
  // (fica fora dos gráficos/DRE/estoque como estornada, mas pode ser reaberta e vinculada se o Pix cair!)
  const handleCloseSafely = async () => {
    const qrWasGenerated =
      step === "payment" &&
      paymentMethod === "Pix" &&
      totalVenda > 0 &&
      Boolean(activePixPayload) &&
      paymentStatus !== "paid" &&
      selectedItems.length > 0 &&
      !isSubmitting;

    if (qrWasGenerated) {
      setIsSubmitting(true);
      try {
        await onSubmitSale({
          empresaId: activeEmpresaId,
          forma_pagamento: "Pix",
          cliente_nome: identificarCliente && clienteNome.trim() ? clienteNome.trim() : undefined,
          cliente_telefone: identificarCliente && clienteTelefone.trim() ? clienteTelefone.trim() : undefined,
          canal_venda: canalVenda,
          tipo_entrega: tipoEntrega,
          plataforma_delivery: tipoEntrega === "DELIVERY" ? plataformaDelivery : undefined,
          endereco_entrega: tipoEntrega === "DELIVERY" ? enderecoEntrega.trim() || undefined : undefined,
          linha_rota: rotaLinha,
          status: "pendente",
          data_venda: resolvedSaleDateIso,
          pix_txid: activeTxId,
          pix_copia_cola: activePixPayload,
          itens: buildSaleItemsPayload(),
        });
      } catch (err) {
        console.warn("Não foi possível registrar venda Pix abandonada como pendente:", err);
      } finally {
        setIsSubmitting(false);
      }
    }

    setQuantities({});
    setApplyFreeTripRedemption(false);
    setSaleDateTime("");
    setStep("cart");
    setPaymentStatus("idle");
    setAutoPixMonitorReceipt(null);
    onClose();
  };

  const valorPagoNum = parseLocaleNumber(valorPagoDinheiro) || 0;
  const trocoDinheiro = Math.max(0, valorPagoNum - totalVenda);

  // Leitura de código de barras pela câmera do celular/computador
  const handleBarcodeScanned = async (scannedCode: string) => {
    const clean = scannedCode.replace(/\D/g, "").trim();
    if (!clean) return;

    // 1. Preenche o código de barras no campo de busca/filtro
    setSearchTerm(clean);

    // 2. Busca produto por GTIN, id ou nome
    const found = inventoryByFlavor.find(
      (p) =>
        (p.gtin && p.gtin === clean) ||
        p.produto_id === clean ||
        p.produto_id.toLowerCase().includes(clean.toLowerCase()) ||
        p.nome.toLowerCase().includes(clean.toLowerCase())
    );

    if (found) {
      const currentQty = quantities[found.produto_id] || 0;
      if (currentQty > 0) {
        // 3. Se o produto já foi adicionado ao pedido: abre aviso para confirmação de +1 unidade
        setDuplicatePrompt({
          product: found,
          currentQty,
          barcode: clean,
        });
      } else {
        // Produto encontrado e ainda não no pedido: adiciona 1 unidade imediatamente
        handleQtyChange(found.produto_id, 1);
        setScanFeedback(`✓ ${found.nome} adicionado ao pedido (+1 un.)!`);
        setTimeout(() => setScanFeedback(null), 4000);
      }
    } else {
      // Produto não consta no estoque local: consulta API GTIN para alertar usuário
      try {
        const info = await consultarProdutoPorGtin(clean);
        if (info) {
          setScanFeedback(
            `ℹ️ Código ${clean} identificado como "${info.nome}", mas ainda não cadastrado no catálogo desta loja.`
          );
        } else {
          setScanFeedback(`⚠️ Código de barras ${clean} lido, mas nenhum produto correspondente foi encontrado.`);
        }
      } catch {
        setScanFeedback(`Código ${clean} preenchido.`);
      }
      setTimeout(() => setScanFeedback(null), 5000);
    }
  };

  const filteredFlavors = inventoryByFlavor.filter((prod) => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return true;
    return (
      prod.nome.toLowerCase().includes(term) ||
      (prod.gtin && prod.gtin.includes(term)) ||
      prod.produto_id.toLowerCase().includes(term)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl text-foreground">
        {/* Celebration Overlay on Automated Webhook Settlement */}
        {successAnimation && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-background/95 p-6 text-center backdrop-blur-md animate-in fade-in zoom-in duration-300">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shadow-inner mb-4 animate-bounce">
              <CheckCircle2 className="h-12 w-12" />
            </div>
            <h3 className="text-2xl font-black text-foreground">
              Pagamento Recebido com Sucesso!
            </h3>
            <p className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              Liquidação Bancária Confirmada via Webhook Stone OpenBank
            </p>
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-foreground max-w-sm">
              <p className="font-bold">
                ✓ {totalUnidades} geladinhos baixados automaticamente do estoque!
              </p>
              <p className="text-muted-foreground text-[11px] mt-1 font-mono">
                txid: {activeTxId}
              </p>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-5 py-4 bg-secondary/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-foreground truncate">
                  Frente de Caixa (PDV) — {activeCompany?.nome || "Novo Pedido"}
                </h3>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  ☁️ Nuvem Sincronizada ({inventoryByFlavor.length} itens)
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                Catálogo sincronizado em tempo real entre aparelhos • Baixa automática de estoque
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onRefreshCatalog && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRefreshCatalog}
                disabled={isRefreshingCatalog}
                title="Sincronizar produtos e estoques da nuvem agora"
                className="gap-1.5 text-xs font-bold border-primary/30 text-primary hover:bg-primary/10"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingCatalog ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">
                  {isRefreshingCatalog ? "Sincronizando..." : "Sincronizar"}
                </span>
              </Button>
            )}
            <button
              type="button"
              onClick={handleCloseSafely}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Step Indicator Tabs */}
        <div className="flex border-b border-border text-xs font-semibold">
          <button
            type="button"
            onClick={() => setStep("cart")}
            className={`flex-1 py-2.5 text-center transition-colors border-b-2 ${
              step === "cart"
                ? "border-primary text-primary bg-primary/5 font-bold"
                : "border-transparent text-muted-foreground hover:bg-secondary/40"
            }`}
          >
            1. Selecionar Sabores & Cliente ({totalUnidades} un • {formatCurrency(totalVenda)})
          </button>
          <button
            type="button"
            disabled={totalUnidades === 0 || isCustomerDataMissing}
            onClick={() => setStep("payment")}
            className={`flex-1 py-2.5 text-center transition-colors border-b-2 disabled:opacity-50 ${
              step === "payment"
                ? "border-primary text-primary bg-primary/5 font-bold"
                : "border-transparent text-muted-foreground hover:bg-secondary/40"
            }`}
          >
            2. Pagamento & QR Code Pix ({formatCurrency(totalVenda)})
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* Alerta de Caixa Fechado */}
          {!currentShift && (
            <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 shadow-sm animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-foreground">
                    Caixa Fechado — Abertura Obrigatória
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    É obrigatório abrir o caixa informando o fundo de troco inicial antes de finalizar vendas.
                  </p>
                </div>
              </div>
              {onOpenCashShift && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCashShift();
                  }}
                  className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 text-xs transition-colors shrink-0 shadow-sm"
                >
                  Abrir Caixa Agora
                </button>
              )}
            </div>
          )}

          {step === "cart" ? (
            <div className="space-y-4">
              {/* Modalidade de Atendimento & Canal Unificado */}
              <div className="rounded-xl border border-border/80 bg-background/60 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Store className="h-3.5 w-3.5 text-primary" />
                    Atendimento & Canal de Venda:
                  </span>
                  <span className="text-[10px] font-medium text-muted-foreground">
                    Define a Próxima Parada e relatórios
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTipoEntrega("NA_ESTACAO");
                      setCanalVenda("Balcao");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 px-3 text-center transition-all ${
                      tipoEntrega === "NA_ESTACAO"
                        ? "border-primary bg-primary/10 text-primary font-bold shadow-xs ring-1 ring-primary/40"
                        : "border-border/70 bg-card/60 text-muted-foreground hover:bg-secondary/40 hover:text-foreground"
                    }`}
                  >
                    <Train className="h-4 w-4 shrink-0" />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">🚉 NA ESTAÇÃO</p>
                      <p className="text-[10px] opacity-75 font-normal">Retirada no Balcão</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTipoEntrega("DELIVERY");
                      if (canalVenda === "Balcao") setCanalVenda("iFood");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 px-3 text-center transition-all ${
                      tipoEntrega === "DELIVERY"
                        ? "border-primary bg-primary/10 text-primary font-bold shadow-xs ring-1 ring-primary/40"
                        : "border-border/70 bg-card/60 text-muted-foreground hover:bg-secondary/40 hover:text-foreground"
                    }`}
                  >
                    <Truck className="h-4 w-4 shrink-0" />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">🛵 DELIVERY</p>
                      <p className="text-[10px] opacity-75 font-normal">Entrega em Domicílio</p>
                    </div>
                  </button>
                </div>

                {/* Se for NA ESTAÇÃO: opcionalmente indicar se o pedido veio de Encomenda */}
                {tipoEntrega === "NA_ESTACAO" && (
                  <div className="pt-2 border-t border-border/50 flex flex-wrap items-center gap-1.5 text-xs animate-in fade-in">
                    <span className="text-[10px] font-medium text-muted-foreground mr-1">
                      Origem:
                    </span>
                    {(
                      [
                        { id: "Balcao", label: "🏪 Balcão (Presencial)" },
                        { id: "WhatsApp", label: "📱 WhatsApp Encomenda" },
                        { id: "Instagram", label: "📸 Instagram Direct" },
                        { id: "Outro", label: "📦 Evento / Outro" },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCanalVenda(c.id)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] transition-all ${
                          canalVenda === c.id
                            ? "border-primary bg-primary/15 text-primary font-bold ring-1 ring-primary/40"
                            : "border-border/60 bg-card/50 text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Se for DELIVERY: Escolha da Plataforma Cadastrada e Endereço */}
                {tipoEntrega === "DELIVERY" && (
                  <div className="pt-2 border-t border-border/50 space-y-2.5 animate-in fade-in duration-150">
                    <div>
                      <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                        Plataforma / Logística de Entrega:
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {plataformasDisponiveis.map((plat) => (
                          <button
                            key={plat}
                            type="button"
                            onClick={() => {
                              setPlataformaDelivery(plat);
                              if (plat.toLowerCase().includes("ifood")) setCanalVenda("iFood");
                              else if (plat.toLowerCase().includes("whats")) setCanalVenda("WhatsApp");
                              else if (plat.toLowerCase().includes("insta")) setCanalVenda("Instagram");
                              else setCanalVenda("Outro");
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-xs transition-all ${
                              plataformaDelivery === plat
                                ? "border-primary bg-primary/15 text-primary font-bold ring-1 ring-primary/40"
                                : "border-border/60 bg-card/50 text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                            }`}
                          >
                            {plat}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-foreground mb-1 flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-primary" />
                        Endereço de Entrega (Próxima Parada no bilhete):
                      </label>
                      <input
                        type="text"
                        value={enderecoEntrega}
                        onChange={(e) => setEnderecoEntrega(e.target.value)}
                        placeholder="Ex: Rua Floriano Peixoto, 120 - Apto 32, Bairro Bela Vista"
                        className="w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Customer Contact Strip & Automatic CRM Link & LGPD Option */}
              <div className="rounded-xl border border-border/80 bg-background/60 p-3.5 space-y-2 relative">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={identificarCliente}
                      onChange={(e) => setIdentificarCliente(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                    />
                    <User className="h-3.5 w-3.5 text-primary" />
                    <span>Identificar Passageiro / Cliente (Fidelidade & CRM)</span>
                  </label>
                  <span className="text-[10px] font-medium text-muted-foreground bg-secondary/50 rounded-full px-2 py-0.5">
                    LGPD: Opcional
                  </span>
                </div>

                {!identificarCliente ? (
                  <div className="p-2.5 rounded-lg bg-secondary/40 border border-border/50 text-[11px] text-muted-foreground">
                    🛡️ <span className="font-semibold text-foreground">Venda rápida anônima ativada:</span> Nenhum dado pessoal do cliente será gravado no sistema ou no banco de dados, em conformidade com a LGPD.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-end">
                      {selectedCustomer && (
                        selectedCustomer.totalPedidos > 0 ? (
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2 py-0.5">
                            ⭐ Cliente Cadastrado ({selectedCustomer.totalPedidos} {selectedCustomer.totalPedidos === 1 ? "compra" : "compras"})
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-500/10 border border-blue-500/20 rounded-full px-2 py-0.5">
                            ✨ Novo Cliente
                          </span>
                        )
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          WhatsApp com DDD (Chave única do cliente):
                        </label>
                        <input
                          type="tel"
                          value={clienteTelefone}
                          onChange={(e) => {
                            const val = e.target.value;
                            setClienteTelefone(val);
                            setShowSuggestions(true);
                            // Se digitou número completo, busca e vincula cliente mantendo histórico zerado se de outro tenant
                            const clean = val.replace(/\D/g, "");
                            if (clean.length >= 10) {
                              const match = buscarCliente(clean, activeEmpresaId);
                              if (match) {
                                setSelectedCustomer(match);
                                if (match.nome && !clienteNome) {
                                  setClienteNome(match.nome);
                                }
                                if (match.endereco && !enderecoEntrega) {
                                  setEnderecoEntrega(match.endereco);
                                }
                              }
                            }
                          }}
                          onFocus={() => setShowSuggestions(true)}
                          placeholder="Ex: (14) 99999-9999"
                          className="w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          Nome do Cliente / Passageiro: *
                        </label>
                        <input
                          type="text"
                          value={clienteNome}
                          onChange={(e) => {
                            setClienteNome(e.target.value);
                            setShowSuggestions(true);
                          }}
                          onFocus={() => setShowSuggestions(true)}
                          placeholder="Ex: Mariana Silva"
                          className="w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    {isCustomerDataMissing && (
                      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                        ⚠️ Preencha <strong>WhatsApp (com DDD)</strong> e <strong>Nome</strong> para pontuar no Passaporte — ou desmarque a caixinha acima para venda rápida anônima.
                      </div>
                    )}
                  </>
                )}

                {/* Seletor de Data/Hora da Venda (suporte a lançamento retroativo) */}
                <div className="pt-2 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-foreground">
                      📅 Data/Hora da Venda:
                    </span>
                    {saleDateTime ? (
                      <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        Lançamento Retroativo
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">
                        Agora (tempo real)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="datetime-local"
                      value={saleDateTime}
                      onChange={(e) => setSaleDateTime(e.target.value)}
                      className="rounded-lg border border-input bg-background px-2.5 py-1 text-[11px] text-foreground focus:border-primary focus:outline-none"
                    />
                    {saleDateTime && (
                      <button
                        type="button"
                        onClick={() => setSaleDateTime("")}
                        className="rounded-lg border border-border bg-secondary px-2 py-1 text-[10px] font-bold text-foreground hover:bg-secondary/80"
                      >
                        Usar Agora
                      </button>
                    )}
                  </div>
                </div>

                {/* Auto-suggest dropdown when searching or typing */}
                {identificarCliente && showSuggestions && matchingCustomers.length > 0 && (
                  <div className="absolute left-3 right-3 top-full z-20 mt-1 rounded-xl border border-border bg-card p-2 shadow-xl">
                    <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold text-muted-foreground border-b border-border/50">
                      <span>Clientes Sugeridos ({matchingCustomers.length})</span>
                      <button
                        type="button"
                        onClick={() => setShowSuggestions(false)}
                        className="text-[10px] text-muted-foreground hover:text-foreground"
                      >
                        Fechar ✕
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto divide-y divide-border/40 mt-1">
                      {matchingCustomers.map((cust) => (
                        <button
                          key={cust.telefone}
                          type="button"
                          onClick={() => {
                            setClienteTelefone(cust.telefoneFormatado || cust.telefone);
                            setClienteNome(cust.nome);
                            if (cust.endereco && !enderecoEntrega) {
                              setEnderecoEntrega(cust.endereco);
                            }
                            setSelectedCustomer(cust);
                            setShowSuggestions(false);
                          }}
                          className="w-full flex items-center justify-between p-2 text-left hover:bg-secondary/50 rounded-lg transition-colors"
                        >
                          <div>
                            <p className="text-xs font-bold text-foreground">{cust.nome}</p>
                            <p className="text-[11px] text-muted-foreground font-mono">
                              {cust.telefoneFormatado || cust.telefone}
                            </p>
                            {cust.endereco && (
                              <p className="text-[10px] text-muted-foreground truncate max-w-xs">
                                📍 {cust.endereco}
                              </p>
                            )}
                          </div>
                          <div className="text-right">
                            {cust.totalPedidos > 0 ? (
                              <>
                                <span className="inline-block rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-extrabold text-primary">
                                  {cust.totalPedidos} {cust.totalPedidos === 1 ? "pedido" : "pedidos"}
                                </span>
                                <p className="text-[10px] text-muted-foreground">
                                  Total: {formatCurrency(cust.totalGasto)}
                                </p>
                              </>
                            ) : (
                              <span className="inline-block rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                                Novo nesta empresa
                              </span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Loyalty Info Banner if selected */}
                {selectedCustomer && (
                  <div className="mt-2 space-y-2">
                    {selectedCustomer.totalPedidos > 0 ? (
                      <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            Histórico do Cliente:
                          </span>{" "}
                          <span className="text-muted-foreground">
                            {selectedCustomer.totalPedidos} compras • Total: {formatCurrency(selectedCustomer.totalGasto)} • Ticket Médio: {formatCurrency(selectedCustomer.ticketMedio)}
                          </span>
                        </div>
                        {selectedCustomer.saboresFavoritos.length > 0 && (
                          <div className="text-[11px] text-muted-foreground">
                            ❤️ Favorito: <strong className="text-foreground">{selectedCustomer.saboresFavoritos[0].sabor}</strong> ({selectedCustomer.saboresFavoritos[0].quantidade} un.)
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 p-2.5 text-xs flex items-center justify-between gap-2 text-blue-700 dark:text-blue-300">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                          <span>
                            <strong>Novo cliente nesta loja!</strong> Primeira compra registrada.
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Passaporte da Estrada Real (Fidelidade 10 Selos) */}
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Train className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                          <span className="font-bold text-foreground">
                            Passaporte da Estrada Real:
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400">
                          {selectedCustomer.selos_atuais}/10 paradas
                          {totalUnidades > 0 && (
                            <span className="text-muted-foreground font-normal ml-1">
                              (+{totalUnidades} nesta viagem)
                            </span>
                          )}
                        </span>
                      </div>

                      {/* 10 Posições do Passaporte */}
                      <div className="grid grid-cols-10 gap-1 text-center font-mono text-[10px]">
                        {Array.from({ length: 10 }, (_, idx) => {
                          const isCurrentlyStamped = idx < selectedCustomer.selos_atuais;
                          const isStampedWithCart = idx < customerLoyalty.displayStamps;
                          return (
                            <div
                              key={idx}
                              className={`py-1 rounded border text-center font-bold ${
                                isCurrentlyStamped
                                  ? "border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300"
                                  : isStampedWithCart
                                  ? "border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 animate-pulse"
                                  : "border-border/60 bg-secondary/30 text-muted-foreground/50"
                              }`}
                              title={`Parada ${idx + 1}/10`}
                            >
                              {isCurrentlyStamped || isStampedWithCart ? "✓" : idx + 1}
                            </div>
                          );
                        })}
                      </div>

                      {/* Botão Interativo: Resgate de Viagem Grátis (com Proteção de Margem) */}
                      {customerLoyalty.hasFreeTrip && (
                        <div className="rounded-lg border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-amber-500/15 to-emerald-500/15 p-2.5 text-xs space-y-1.5 shadow-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-black text-emerald-800 dark:text-emerald-300">
                              <Sparkles className="h-3.5 w-3.5 text-amber-500 animate-bounce" />
                              <span>🎉 Viagem Grátis Disponível!</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setApplyFreeTripRedemption((prev) => !prev)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition-all shadow-xs ${
                                applyFreeTripRedemption
                                  ? "bg-emerald-700 text-white ring-2 ring-emerald-400"
                                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
                              }`}
                            >
                              {applyFreeTripRedemption
                                ? freeTripDiscountItem
                                  ? `✓ Cortesia Aplicada (-${formatCurrency(freeTripDiscountAmount)})`
                                  : "✓ Cortesia Ativa (escolha 1 sabor)"
                                : "🎁 Aplicar Resgate (1 Geladinho Grátis)"}
                            </button>
                          </div>
                          {applyFreeTripRedemption && (
                            <p className="text-[10px] text-emerald-900 dark:text-emerald-200 leading-snug">
                              {freeTripDiscountItem ? (
                                <>
                                  Desconto de <strong>{formatCurrency(freeTripDiscountAmount)}</strong> aplicado automaticamente no sabor de menor valor do carrinho (<strong>{freeTripDiscountItem.nome}</strong>). Baixa 1 un. do estoque, entra R$ 0,00 no caixa/DFC e contabiliza CMV na DRE.
                                </>
                              ) : (
                                <>Selecione pelo menos 1 sabor abaixo para aplicar a cortesia de R$ 0,00.</>
                              )}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Trava e Alerta de Estoque Esgotado / Insuficiente */}
              {!allowNegativeStock && produtosSemEstoque.length > 0 && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2.5 shadow-xs animate-in fade-in">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                  <div>
                    <p className="font-bold">Trava de Segurança de Estoque Ativa</p>
                    <p className="text-[11px] mt-0.5 text-rose-800 dark:text-rose-300">
                      Os seguintes sabores selecionados estão esgotados ou excedem o estoque disponível:{" "}
                      <strong>
                        {produtosSemEstoque
                          .map((p) => `${p.nome} (${p.quantidade_disponivel} un. disp.)`)
                          .join(", ")}
                      </strong>
                      . Não é permitido finalizar venda sem estoque a menos que a empresa permita estoque negativo.
                    </p>
                  </div>
                </div>
              )}

              {/* Flavor Selector & Stock Status */}
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Cardápio Artesanal (150ml) — Toque para adicionar:
                  </h4>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-56">
                      <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Buscar sabor ou GTIN..."
                        className="w-full rounded-xl border border-input bg-background pl-8 pr-7 py-1.5 text-xs focus:border-primary focus:outline-none"
                      />
                      {searchTerm && (
                        <button
                          type="button"
                          onClick={() => setSearchTerm("")}
                          className="absolute right-2 top-2 text-muted-foreground hover:text-foreground text-xs"
                          title="Limpar busca"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsScannerOpen(true)}
                      title="Escanear Código de Barras com a Câmera"
                      className="gap-1.5 text-xs font-bold border-primary/30 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground shrink-0 shadow-xs"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Câmera</span>
                    </Button>

                    {isAdmin && onOpenCreateProduct && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onOpenCreateProduct}
                        title="Cadastrar Novo Produto no Catálogo (Apenas Administrador)"
                        className="gap-1 text-xs font-bold border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white shrink-0 shadow-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>+ Novo Produto</span>
                      </Button>
                    )}
                  </div>
                </div>

                {scanFeedback && (
                  <div className="mb-2.5 rounded-xl border border-primary/30 bg-primary/10 p-2.5 text-xs font-medium text-foreground flex items-center justify-between gap-2 animate-in fade-in">
                    <span className="truncate">{scanFeedback}</span>
                    <button
                      type="button"
                      onClick={() => setScanFeedback(null)}
                      className="text-xs text-muted-foreground hover:text-foreground shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {filteredFlavors.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/80 bg-secondary/20 p-8 text-center space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Nenhum produto cadastrado ou encontrado{searchTerm ? ` para "${searchTerm}"` : ""} na empresa <strong>{activeCompany?.nome}</strong>.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {onRefreshCatalog && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={onRefreshCatalog}
                          disabled={isRefreshingCatalog}
                          className="gap-1.5 text-xs font-bold border-primary/40 text-primary hover:bg-primary/10"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingCatalog ? "animate-spin" : ""}`} />
                          <span>
                            {isRefreshingCatalog ? "Sincronizando..." : "Sincronizar Produtos da Nuvem"}
                          </span>
                        </Button>
                      )}
                      {isAdmin && onOpenCreateProduct && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={onOpenCreateProduct}
                          className="gap-1.5 text-xs font-bold bg-primary text-primary-foreground shadow-sm"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Cadastrar Novo Produto no Catálogo</span>
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-2">
                    {filteredFlavors.map((prod) => {
                      const selectedQty = quantities[prod.produto_id] || 0;
                      const isOutOfStock = prod.quantidade_disponivel <= 0;
                      const isLow = prod.abaixo_do_minimo && !isOutOfStock;
                      const isMaxReached = selectedQty >= prod.quantidade_disponivel;

                      return (
                        <div
                          key={prod.produto_id}
                          className={`flex items-center justify-between rounded-xl border p-3 transition-all ${
                            isOutOfStock
                              ? "border-border/50 bg-muted/20 opacity-60"
                              : selectedQty > 0
                              ? "border-primary/60 bg-primary/5 shadow-sm"
                              : "border-border/70 bg-card hover:border-border"
                          }`}
                        >
                          <div className="flex-1 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-foreground">
                                {prod.nome}
                              </span>
                              {isOutOfStock && (
                                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-600 dark:text-rose-400">
                                  Esgotado
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                              <span className="font-bold text-primary">
                                {formatCurrency(prod.preco_venda)}
                              </span>
                              <span>•</span>
                              <span
                                className={
                                  isOutOfStock
                                    ? "text-rose-600 dark:text-rose-400 font-bold"
                                    : isLow
                                    ? "text-amber-600 dark:text-amber-400 font-semibold"
                                    : "text-muted-foreground"
                                }
                              >
                                Estoque: {prod.quantidade_disponivel} un.
                              </span>
                            </div>
                          </div>

                          {/* Stepper controls */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQtyChange(prod.produto_id, -1)}
                              disabled={selectedQty === 0}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
                            >
                              <Minus className="h-3 w-3" />
                            </button>

                            <span className="w-8 text-center text-xs font-extrabold text-foreground">
                              {selectedQty}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleQtyChange(prod.produto_id, 1)}
                              disabled={!allowNegativeStock && (isOutOfStock || isMaxReached)}
                              title={
                                !allowNegativeStock && isOutOfStock
                                  ? "Produto esgotado (estoque zerado)"
                                  : !allowNegativeStock && isMaxReached
                                  ? `Limite de estoque atingido (${prod.quantidade_disponivel} un.)`
                                  : "Adicionar 1 unidade"
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity hover:opacity-90 shadow-sm disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* STEP 2: PAYMENT & PIX TON INTEGRATION */
            <div className="space-y-5">
              {/* Order Recap Banner */}
              <div className="rounded-xl border border-border/80 bg-secondary/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                  <div>
                    <span className="text-xs text-muted-foreground">
                      Pedido {clienteNome ? `de ${clienteNome}` : "Balcão"}:
                    </span>
                    <p className="text-lg font-extrabold text-foreground">
                      {totalUnidades} geladinhos selecionados
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-muted-foreground">
                      Total a Pagar:
                    </span>
                    <p className="text-2xl font-black text-primary">
                      {formatCurrency(totalVenda)}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
                  {selectedItems.map((item) => (
                    <span
                      key={item.produto_id}
                      className="rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground"
                    >
                      {item.qtdSelecionada}x {item.nome}
                    </span>
                  ))}
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Escolha o Meio de Pagamento (Taxas da Conta Ton):
                </label>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(["Pix", "Dinheiro", "Cartao_Debito", "Cartao_Credito"] as PaymentMethod[]).map(
                    (m) => {
                      const rate = ton.rates[m] || 0;
                      const isSelected = paymentMethod === m;

                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                            isSelected
                              ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary"
                              : "border-border/80 bg-card hover:border-border"
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            {m === "Pix" ? (
                              <QrCode className="h-4 w-4 text-primary" />
                            ) : m === "Dinheiro" ? (
                              <Banknote className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <CreditCard className="h-4 w-4 text-indigo-600" />
                            )}
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                              {rate > 0 ? `${rate}% Ton` : "0% taxa"}
                            </span>
                          </div>
                          <span className="mt-2 text-xs font-bold text-foreground">
                            {PAYMENT_METHOD_LABELS[m]}
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* PAYMENT DETAILS: PIX (STONE OPENBANK DYNAMIC BR CODE) */}
              {paymentMethod === "Pix" && (
                <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5 space-y-4">
                  {/* Status Banner */}
                  <div className="flex items-center justify-between rounded-xl bg-card border border-primary/20 p-2.5 px-3.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
                      </span>
                      <span className="font-bold text-foreground">
                        Status Stone OpenBank:
                      </span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {paymentStatus === "waiting"
                          ? "Aguardando confirmação bancária..."
                          : paymentStatus === "paid"
                          ? "Pagamento Confirmado!"
                          : "Gerando cobrança dinâmica..."}
                      </span>
                    </div>

                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      Realtime Ativo
                    </span>
                  </div>

                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    {/* QR Code Container */}
                    <div className="flex flex-col items-center justify-center rounded-xl border border-primary/20 bg-white p-3 shadow-sm shrink-0 self-center">
                      {isGeneratingPix ? (
                        <div className="flex h-[175px] w-[175px] items-center justify-center">
                          <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        </div>
                      ) : (
                        <QRCodeSVG
                          value={activePixPayload}
                          size={175}
                          level="M"
                          includeMargin={true}
                        />
                      )}
                      <span className="mt-1 text-[10px] font-bold text-zinc-700">
                        Pague com qualquer banco via Pix
                      </span>
                    </div>

                    {/* Pix Actions & Stone details */}
                    <div className="flex-1 space-y-3">
                      {/* Confirmação Automática via Mini-App PagBank / Ton no PDV */}
                      {autoPixMonitorReceipt && (
                        <div className="rounded-xl border-2 border-emerald-500 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 font-bold flex items-center gap-2">
                          <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>
                            ✅ PIX RECEBIDO AUTOMATICAMENTE ({autoPixMonitorReceipt.origem === "ton_notif" ? "Ton" : "PagBank"}) — {formatCurrency(autoPixMonitorReceipt.valor)}
                            {autoPixMonitorReceipt.pagador ? ` • Pagador: ${autoPixMonitorReceipt.pagador}` : ""} às {autoPixMonitorReceipt.at}! Pode concluir a venda.
                          </span>
                        </div>
                      )}

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                            Pix BACEN • {dailyOrderCodeInfo.orderCode}
                          </span>
                          <span className="rounded-md bg-secondary px-1.5 py-0.2 text-[10px] font-mono text-muted-foreground">
                            txid: {activeTxId}
                          </span>
                        </div>
                        <h4 className="text-base font-extrabold text-foreground mt-0.5">
                          {formatCurrency(totalVenda)} via Pix Dinâmico
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          Favorecido: <strong>{effectiveMerchantName}</strong> • Praça: {effectiveMerchantCity} • Chave: <strong>{effectivePixKey}</strong>
                        </p>
                      </div>

                      {/* Caixa visível do Código Pix Copia e Cola (selecionável e copiável com 1 toque) */}
                      {activePixPayload && (
                        <div className="rounded-xl border border-primary/25 bg-card p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                              Código Pix Copia e Cola (Para colar no app do banco)
                            </span>
                            <button
                              type="button"
                              onClick={handleCopyPix}
                              className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20 transition-colors"
                            >
                              {copiedPix ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  <span className="text-emerald-600">Copiado!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                          </div>
                          <input
                            type="text"
                            readOnly
                            value={activePixPayload}
                            onFocus={(e) => e.currentTarget.select()}
                            className="w-full rounded-lg border border-border/70 bg-secondary/50 px-2.5 py-1.5 font-mono text-[10px] text-foreground select-all focus:border-primary focus:outline-none"
                          />
                        </div>
                      )}

                      {/* Action buttons */}
                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                        <button
                          type="button"
                          onClick={handleCopyPix}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-card border border-border px-3.5 py-2 text-xs font-bold text-foreground shadow-sm hover:bg-secondary transition-colors"
                        >
                          {copiedPix ? (
                            <>
                              <Check className="h-4 w-4 text-emerald-600" />
                              <span className="text-emerald-600">Código Copiado!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4 text-primary" />
                              <span>Copiar Pix Copia e Cola</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleSendWhatsAppOrder}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                        >
                          <Send className="h-4 w-4" />
                          <span>Enviar Pedido + Pix (WhatsApp)</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSendWhatsAppPixOnly}
                          disabled={!activePixPayload}
                          title="Envia uma mensagem só com o código Pix puro para o cliente copiar em 1 toque no WhatsApp e colar no app do banco"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-40 transition-opacity"
                        >
                          <QrCode className="h-4 w-4" />
                          <span>Enviar Só Código Pix (1 Toque p/ Banco)</span>
                        </button>
                      </div>
                      <p className="text-[10px] text-muted-foreground leading-relaxed">
                        💡 <strong>Dica:</strong> Envie primeiro o <em>Pedido + Pix</em> e depois clique em <em>Enviar Só Código Pix</em> — assim o cliente segura a 2ª mensagem no WhatsApp, copia o código puro em 1 toque e cola direto no app do banco.
                      </p>

                      {/* Aviso de segurança: Comprovante/Bilhete PDF oficial somente após finalizar a venda */}
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-amber-600" />
                        <span>
                          <strong>Comprovante / Bilhete PDF:</strong> por segurança, o bilhete oficial com número único é gerado somente <strong>após confirmar e finalizar a venda</strong> (disponível no histórico de vendas).
                        </span>
                      </div>

                      {/* Webhook Test Simulation Button */}
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={isSimulatingWebhook}
                          onClick={handleSimulatePaymentWebhook}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors disabled:opacity-50"
                        >
                          {isSimulatingWebhook ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Simulando Webhook Stone OpenBank...</span>
                            </>
                          ) : (
                            <>
                              <Zap className="h-3.5 w-3.5 text-amber-600" />
                              <span>⚡ Simular Liquidação Bancária (Stone Webhook)</span>
                            </>
                          )}
                        </button>
                        <span className="mt-1 block text-center text-[10px] text-muted-foreground">
                          Testa o recebimento instantâneo, animação de sucesso e baixa no estoque.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PAYMENT DETAILS: DINHEIRO (CASH CHANGE CALCULATOR) */}
              {paymentMethod === "Dinheiro" && (
                <div className="rounded-xl border border-border/80 bg-background/60 p-4 space-y-3">
                  <h4 className="text-xs font-bold text-foreground">
                    Calculadora de Troco (Dinheiro Físico):
                  </h4>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex-1">
                      <label className="text-[11px] text-muted-foreground block mb-1">
                        Valor entregue pelo cliente:
                      </label>
                      <LocaleCurrencyInput
                        emptyWhenZero
                        value={valorPagoDinheiro}
                        onValueChange={(_num, raw) => setValorPagoDinheiro(raw)}
                        placeholder={`Ex: ${Math.ceil(totalVenda / 10) * 10},00`}
                        className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="flex gap-1.5 self-end sm:self-center">
                      {[10, 20, 50, 100].map((bill) => (
                        <button
                          key={bill}
                          type="button"
                          onClick={() => setValorPagoDinheiro(String(bill))}
                          className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold hover:bg-secondary"
                        >
                          R$ {bill}
                        </button>
                      ))}
                    </div>
                  </div>

                  {valorPagoNum > 0 && (
                    <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex justify-between items-center">
                      <span>Troco a devolver:</span>
                      <span className="text-base">{formatCurrency(trocoDinheiro)}</span>
                    </div>
                  )}
                </div>
              )}

              {/* PAYMENT DETAILS: CARTÃO TON */}
              {(paymentMethod === "Cartao_Credito" || paymentMethod === "Cartao_Debito") && (
                <div className="rounded-xl border border-border/80 bg-background/60 p-4 space-y-2 text-xs">
                  <p className="font-bold text-foreground">
                    Passe o cartão na Maquininha TON:
                  </p>
                  <p className="text-muted-foreground">
                    Taxa da maquininha: <strong>{tonFeeRate}%</strong> ({formatCurrency(tonFeeAmount)}) • Repasse líquido estimado: <strong>{formatCurrency(repasseLiquidoTon)}</strong>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="border-t border-border px-5 py-3.5 bg-secondary/20 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs flex items-center gap-1.5 flex-wrap">
            <span className="text-muted-foreground">Itens no Pedido: </span>
            <strong className="text-foreground">
              {totalUnidades} un. ({formatCurrency(totalVenda)})
            </strong>

            {/* Margem de Lucro: Exclusivo para Administrador Master e Administrador da Empresa (Oculto por padrão para proteção contra visão de clientes) */}
            {isAdmin && totalUnidades > 0 && (
              <div className="ml-2 inline-flex items-center gap-1.5">
                {showProfit ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    <span>(Lucro: +{formatCurrency(lucroEstimadoVenda)})</span>
                    <button
                      type="button"
                      onClick={toggleShowProfit}
                      title="Ocultar lucro da tela (protege contra a visão do cliente no balcão)"
                      className="p-0.5 text-muted-foreground hover:text-foreground rounded transition-colors"
                    >
                      <EyeOff className="h-3 w-3" />
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={toggleShowProfit}
                    title="Exibir estimativa de lucro do pedido (apenas administrador)"
                    className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-secondary/40 px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <Eye className="h-3 w-3" />
                    <span>(Lucro: ••••)</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step === "payment" && (
              <button
                type="button"
                onClick={() => setStep("cart")}
                className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                Voltar aos Sabores
              </button>
            )}

            {!currentShift || isShiftExpired ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenCashShift) onOpenCashShift();
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors ${
                  isShiftExpired
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                <Lock className="h-4 w-4" />
                <span>
                  {isShiftExpired
                    ? `Caixa Expirado (+${MAX_CASH_SHIFT_HOURS}h) — Fechar Turno Atual`
                    : "Caixa Fechado — Abrir Caixa para Vender"}
                </span>
              </button>
            ) : step === "cart" ? (
              <button
                type="button"
                disabled={isCartEmpty || hasStockViolation || isCustomerDataMissing}
                onClick={() => setStep("payment")}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                title={
                  hasStockViolation
                    ? "Existem produtos sem estoque suficiente no carrinho"
                    : isCustomerDataMissing
                    ? "Preencha Nome e WhatsApp do cliente ou desmarque 'Identificar Passageiro / Cliente'"
                    : isCartEmpty
                    ? "Selecione pelo menos um item para continuar"
                    : "Avançar para pagamento"
                }
              >
                <span>Avançar para Pagamento Pix / TON</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting || isCartEmpty || hasStockViolation || isCustomerDataMissing}
                onClick={handleConfirmAndFinalizeSale}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title={
                  hasStockViolation
                    ? "Venda bloqueada: produtos sem estoque suficiente"
                    : isCartEmpty
                    ? "Carrinho vazio"
                    : "Confirmar e baixar estoque"
                }
              >
                <Check className="h-4 w-4" />
                <span>Confirmar Pagamento e Baixar Estoque</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Alerta inteligente: Produto já existe no pedido -> Adicionar +1 unidade? */}
      {duplicatePrompt && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                <Barcode className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-foreground">Produto Já no Pedido!</h4>
                <p className="text-[11px] text-muted-foreground font-mono">GTIN: {duplicatePrompt.barcode}</p>
              </div>
            </div>

            <div className="rounded-xl bg-secondary/60 p-3 border border-border/70">
              <p className="text-xs font-bold text-foreground">{duplicatePrompt.product.nome}</p>
              <div className="flex items-center justify-between mt-1.5 text-xs">
                <span className="text-muted-foreground">Preço Unitário:</span>
                <span className="font-bold text-primary">{formatCurrency(duplicatePrompt.product.preco_venda)}</span>
              </div>
              <div className="flex items-center justify-between mt-1 text-xs">
                <span className="text-muted-foreground">Quantidade Atual:</span>
                <span className="rounded-md bg-primary/10 px-2 py-0.5 font-bold text-primary">
                  {duplicatePrompt.currentQty} {duplicatePrompt.currentQty === 1 ? "unidade" : "unidades"}
                </span>
              </div>
            </div>

            <p className="text-xs text-foreground font-medium leading-relaxed">
              O produto com este código de barras já está no seu pedido. Deseja <strong>acrescentar mais 1 unidade (+1)</strong> ao carrinho?
            </p>

            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setDuplicatePrompt(null)}
              >
                Manter ({duplicatePrompt.currentQty} un.)
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                className="flex-1 text-xs font-bold bg-primary text-primary-foreground gap-1.5 shadow-sm"
                onClick={() => {
                  handleQtyChange(duplicatePrompt.product.produto_id, 1);
                  setScanFeedback(`✓ +1 unidade de ${duplicatePrompt.product.nome} adicionada ao pedido!`);
                  setTimeout(() => setScanFeedback(null), 3500);
                  setDuplicatePrompt(null);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Sim, Adicionar +1</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Leitor de Código de Barras com Câmera */}
      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleBarcodeScanned}
        title="Escanear Código de Barras (Câmera PDV)"
        initialMode="camera"
      />
    </div>
  );
};
