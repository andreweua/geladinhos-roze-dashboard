import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  ClipboardList,
  FileSpreadsheet,
  Plus,
  Trash2,
  Save,
  ChefHat,
  Clock,
  Beaker,
  TrendingUp,
  CheckCircle2,
  Edit3,
  Layers,
  ShoppingBag,
  Search,
  Sparkles,
  PackageCheck,
  Percent,
  Receipt,
  Camera,
  AlertCircle,
  Loader2,
  Check,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Badge,
  Button,
} from "@/components/ui/primitives";
import { calculateDynamicIfoodPrice } from "@/lib/analytics";
import { formatCurrency, formatNumber, parseLocaleNumber } from "@/lib/utils";
import { LocaleCurrencyInput, LocaleNumberInput } from "@/components/ui/LocaleInputs";
import { calculateUnitCostFromFicha } from "@/services/dataService";
import { loadCurrentQuotations } from "@/services/quotationService";
import { loadMateriaPrimaCatalog } from "@/services/auditService";
import { loadPesquisasPreco } from "@/services/marketSurveyService";
import {
  CALDAS_ARTESANAIS_BASE,
  RESUMO_LOTES_PRODUCAO,
  SOBRAS_ESTOQUE_INSUMOS,
  TABELA_COTACAO_INSUMOS,
} from "@/data/insumosCatalog";
import { getActiveCompanyId } from "@/services/companyService";
import {
  DreProdutoItem,
  FichaTecnicaProduto,
  IngredienteFicha,
  Produto,
} from "@/types/dashboard";

interface TechnicalSheetAndDreSectionProps {
  empresaId?: string;
  produtos: Produto[];
  fichasTecnicas: FichaTecnicaProduto[];
  drePorProduto: DreProdutoItem[];
  dreConsolidada: DreProdutoItem;
  selectedProductId: string;
  onSelectProductId: (id: string) => void;
  onSaveFicha: (
    ficha: FichaTecnicaProduto,
    novoPrecoVenda?: number,
    novoNomeProduto?: string
  ) => Promise<void>;
  ifoodFeePct: number;
  onChangeIfoodFeePct: (newRate: number) => void;
  onOpenInvoiceModal?: () => void;
  onOpenCreateProduct?: () => void;
  onDeleteProduct?: (produtoId: string) => Promise<void>;
  onOpenCulinaryStudio?: (flavor?: string) => void;
}

export const TechnicalSheetAndDreSection: React.FC<
  TechnicalSheetAndDreSectionProps
> = ({
  empresaId,
  produtos,
  fichasTecnicas,
  drePorProduto,
  dreConsolidada,
  selectedProductId,
  onSelectProductId,
  onSaveFicha,
  ifoodFeePct,
  onChangeIfoodFeePct,
  onOpenInvoiceModal,
  onOpenCreateProduct,
  onDeleteProduct,
  onOpenCulinaryStudio,
}) => {
  const activeCompId = empresaId || getActiveCompanyId();
  const isRozeCompany = activeCompId === "emp-roze-gourmet";
  const activeProducts = produtos.filter((p) => p.ativo);
  const currentProduct =
    activeProducts.find((p) => String(p.id) === String(selectedProductId)) || activeProducts[0];

  const currentFicha = useMemo(() => {
    if (!currentProduct) return null;
    const found = fichasTecnicas.find(
      (f) => String(f.produto_id) === String(currentProduct.id)
    );
    if (found) return found;

    const precoVenda = currentProduct.preco_venda || 8.5;
    const custoEst = currentProduct.custo_estimado || 3.2;
    return {
      produto_id: currentProduct.id,
      subtitulo_receita: `Receita & Ficha Técnica • ${currentProduct.nome}`,
      rendimento_unidades: 10,
      volume_unitario_ml: 150,
      tempo_preparo_min: 30,
      custo_embalagem_un: 0.1,
      custo_operacional_un: 0.35,
      preco_ifood_sugerido: Number((precoVenda * 1.35).toFixed(2)),
      lucro_ifood_estimado: Number(
        (precoVenda * 1.35 * (1 - 0.262) - custoEst).toFixed(2)
      ),
      modo_preparo: `Preparo artesanal e dosagem padronizada de ${currentProduct.nome}. Pesar todos os insumos com precisão e homogeneizar antes de embalar e resfriar.`,
      ingredientes: [
        {
          id: `ing-${currentProduct.id}-1`,
          nome: "Ingrediente Principal / Base",
          quantidade_receita: 1000,
          unidade: "g",
          custo_receita: Number(((custoEst * 0.6) * 10).toFixed(2)),
        },
        {
          id: `ing-${currentProduct.id}-2`,
          nome: "Ingrediente Recheio / Saborizante Especial",
          quantidade_receita: 395,
          unidade: "g",
          custo_receita: Number(((custoEst * 0.4) * 10).toFixed(2)),
        },
      ],
    } as FichaTecnicaProduto;
  }, [currentProduct, fichasTecnicas]);

  const currentDre: DreProdutoItem = useMemo(() => {
    if (!currentProduct) {
      return (
        drePorProduto[0] || {
          produto_id: "none",
          nome: "Geral",
          preco_venda: 0,
          preco_ifood: 0,
          lucro_liquido_ifood: 0,
          rendimento_lote: 10,
          unidades_vendidas: 0,
          custo_insumos_un: 0,
          custo_embalagem_un: 0,
          custo_operacional_un: 0,
          custo_total_un: 0,
          lucro_bruto_un: 0,
          markup_multiplicador: 0,
          margem_sobre_custo_pct: 0,
          receita_bruta: 0,
          taxas_pagamento: 0,
          receita_liquida: 0,
          cmv_insumos: 0,
          custo_embalagens_total: 0,
          custo_operacional_total: 0,
          cpv_total: 0,
          lucro_liquido: 0,
          margem_contribuicao_pct: 0,
        }
      );
    }
    const found = drePorProduto.find((d) => d.produto_id === currentProduct.id);
    if (found) return found;
    if (drePorProduto[0]) return drePorProduto[0];

    const pVenda = currentProduct.preco_venda || 8.5;
    const cEst = currentProduct.custo_estimado || 3.2;
    const pIfood = currentProduct.preco_ifood || Number((pVenda * 1.35).toFixed(2));
    const cInsumos = Math.max(0.5, Number((cEst - 0.45).toFixed(2)));

    return {
      produto_id: currentProduct.id,
      nome: currentProduct.nome,
      preco_venda: pVenda,
      preco_ifood: pIfood,
      lucro_liquido_ifood: Number((pIfood * (1 - 0.262) - cEst).toFixed(2)),
      rendimento_lote: 10,
      unidades_vendidas: 0,
      custo_insumos_un: cInsumos,
      custo_embalagem_un: 0.1,
      custo_operacional_un: 0.35,
      custo_total_un: cEst,
      lucro_bruto_un: Number((pVenda - cEst).toFixed(2)),
      markup_multiplicador: cEst > 0 ? Number((pVenda / cEst).toFixed(2)) : 1,
      margem_sobre_custo_pct: cEst > 0 ? Number((((pVenda - cEst) / cEst) * 100).toFixed(1)) : 0,
      receita_bruta: 0,
      taxas_pagamento: 0,
      receita_liquida: 0,
      cmv_insumos: 0,
      custo_embalagens_total: 0,
      custo_operacional_total: 0,
      cpv_total: 0,
      lucro_liquido: 0,
      margem_contribuicao_pct: 0,
    };
  }, [currentProduct, drePorProduto]);

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [draftFicha, setDraftFicha] = useState<FichaTecnicaProduto | null>(() => {
    return currentFicha ? JSON.parse(JSON.stringify(currentFicha)) : null;
  });
  const [draftPrecoVenda, setDraftPrecoVenda] = useState<string>(() => {
    return currentProduct ? String(currentProduct.preco_venda) : "8.50";
  });
  const [draftProductName, setDraftProductName] = useState<string>(() => {
    return currentProduct ? currentProduct.nome : "";
  });
  const [dreViewMode, setDreViewMode] = useState<
    "periodo" | "local_un" | "ifood_un"
  >("periodo");
  const [savedNotice, setSavedNotice] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Quotation table filter
  const [insumoSearch, setInsumoSearch] = useState("");
  const [insumoCat, setInsumoCat] = useState<string>("Todas");

  // Catálogo inteligente multi-tenant de ingredientes da empresa ativa
  // Reúne: (1) ingredientes já usados nas fichas técnicas, (2) cotações/notas fiscais por marca, (3) matéria-prima do estoque
  const companyIngredientOptions = useMemo(() => {
    interface IngredientOption {
      key: string;
      nome: string;
      marca?: string;
      origem: "ficha" | "cotacao" | "estoque";
      unidade: "g" | "ml" | "un" | "kg" | "l" | "pote" | "lata";
      custoPorUnidade: number; // custo por 1 g / 1 ml / 1 un
      label: string;
    }

    const map = new Map<string, IngredientOption>();

    // 1. Ingredientes já utilizados nas fichas técnicas desta empresa
    for (const f of fichasTecnicas || []) {
      for (const ing of f.ingredientes || []) {
        const nomeClean = (ing.nome || "").trim();
        if (!nomeClean || nomeClean.toLowerCase().startsWith("ingrediente principal")) continue;
        const qty = Number(ing.quantidade_receita) || 0;
        const cost = Number(ing.custo_receita) || 0;
        const unitCost = qty > 0 ? cost / qty : 0;
        const key = `ficha::${nomeClean.toLowerCase()}::${ing.unidade}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            nome: nomeClean,
            origem: "ficha",
            unidade: (ing.unidade || "g") as IngredientOption["unidade"],
            custoPorUnidade: unitCost,
            label:
              unitCost > 0
                ? `${nomeClean} (${formatCurrency(unitCost)}/${ing.unidade})`
                : `${nomeClean} (${ing.unidade})`,
          });
        }
      }
    }

    // 2. Pesquisas de Preço & Cotações de Mercado da empresa (diferencia marca e fornecedor do mesmo insumo!)
    try {
      const pesquisas = loadPesquisasPreco(activeCompId) || [];
      for (const p of pesquisas) {
        const prod = (p.insumo_nome || "").trim();
        if (!prod) continue;
        const marca = (p.marca || "").trim();
        const forn = (p.estabelecimento_nome || "").trim();
        const nomeCompleto = marca ? `${prod} (${marca})` : prod;
        const unitRaw = String(p.unidade_medida || "g").toLowerCase();
        const qtdEmb = Number(p.quantidade_embalagem) || 0;
        const preco = Number(p.preco_pesquisado || p.preco_varejo || p.preco_atacado || 0);

        let unidade: IngredientOption["unidade"] = "g";
        let unitCost = 0;
        if (unitRaw === "kg") {
          unidade = "g";
          unitCost = qtdEmb > 0 ? preco / (qtdEmb * 1000) : 0;
        } else if (unitRaw === "l") {
          unidade = "ml";
          unitCost = qtdEmb > 0 ? preco / (qtdEmb * 1000) : 0;
        } else if (unitRaw === "ml") {
          unidade = "ml";
          unitCost = qtdEmb > 0 ? preco / qtdEmb : 0;
        } else if (unitRaw === "un") {
          unidade = "un";
          unitCost = qtdEmb > 0 ? preco / qtdEmb : preco;
        } else {
          unidade = "g";
          unitCost = qtdEmb > 0 ? preco / qtdEmb : 0;
        }

        const key = `pesq::${nomeCompleto.toLowerCase()}::${forn.toLowerCase()}::${unidade}`;
        if (!map.has(key)) {
          const suffixForn = forn ? ` • ${forn}` : "";
          map.set(key, {
            key,
            nome: nomeCompleto,
            marca,
            origem: "cotacao",
            unidade,
            custoPorUnidade: unitCost,
            label:
              unitCost > 0
                ? `${nomeCompleto}${suffixForn} — ${formatCurrency(unitCost)}/${unidade}`
                : `${nomeCompleto}${suffixForn}`,
          });
        }
      }
    } catch {
      // ignore
    }

    // 2b. Tabela de Cotações rápidas da empresa
    try {
      const cots = loadCurrentQuotations(activeCompId) || [];
      for (const cot of cots) {
        const prod = (cot.produto || "").trim();
        if (!prod) continue;
        const unidade: IngredientOption["unidade"] = "g";
        const unitCost = parseLocaleNumber(String(cot.preco_por_grama || "0")) || 0;
        const key = `cot::${prod.toLowerCase()}::${unidade}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            nome: prod,
            origem: "cotacao",
            unidade,
            custoPorUnidade: unitCost,
            label:
              unitCost > 0
                ? `${prod} — ${formatCurrency(unitCost)}/${unidade}`
                : prod,
          });
        }
      }
    } catch {
      // ignore
    }

    // 3. Matérias-primas cadastradas no Estoque de Insumos desta empresa
    try {
      const mps = loadMateriaPrimaCatalog(activeCompId) || [];
      for (const mp of mps) {
        const nome = (mp.nome || "").trim();
        if (!nome) continue;
        const unitRaw = String(mp.unidade || "g").toLowerCase();
        const unidade: IngredientOption["unidade"] =
          unitRaw === "ml" || unitRaw === "un" || unitRaw === "caixa" || unitRaw === "medida"
            ? (unitRaw as IngredientOption["unidade"])
            : "g";
        const unitCost = Number(mp.custo_por_unidade) || 0;
        const key = `est::${nome.toLowerCase()}::${unidade}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            nome,
            origem: "estoque",
            unidade,
            custoPorUnidade: unitCost,
            label:
              unitCost > 0
                ? `${nome} — ${formatCurrency(unitCost)}/${unidade}`
                : nome,
          });
        }
      }
    } catch {
      // ignore
    }

    return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [activeCompId, fichasTecnicas]);

  // Rastreia o produto selecionado para sincronizar ficha somente quando trocar de produto
  const prevProductIdRef = useRef<string | undefined>(currentProduct?.id);
  const lastStartEditingTimeRef = useRef<number>(0);

  // Ao trocar de empresa, limpa imediatamente qualquer rascunho em edição da empresa anterior
  useEffect(() => {
    setIsEditing(false);
    setSaveError(null);
    prevProductIdRef.current = currentProduct?.id;
    if (currentFicha) {
      setDraftFicha(JSON.parse(JSON.stringify(currentFicha)));
      setDraftPrecoVenda(String(currentProduct?.preco_venda || 8.5));
      setDraftProductName(currentProduct?.nome || "");
    } else {
      setDraftFicha(null);
    }
  }, [activeCompId]);

  useEffect(() => {
    if (!currentProduct) return;
    const isDifferentProduct =
      String(currentProduct.id) !== String(prevProductIdRef.current);

    // Se o usuário selecionou outro produto nas abas (e não está editando)
    if (isDifferentProduct) {
      prevProductIdRef.current = currentProduct.id;
      if (currentFicha && !isEditing) {
        setDraftFicha(JSON.parse(JSON.stringify(currentFicha)));
        setDraftPrecoVenda(String(currentProduct.preco_venda || 8.5));
        setDraftProductName(currentProduct.nome);
      }
      return;
    }

    // Se o draft ainda não foi inicializado para este produto
    if (!draftFicha && currentFicha) {
      setDraftFicha(JSON.parse(JSON.stringify(currentFicha)));
      setDraftPrecoVenda(String(currentProduct.preco_venda || 8.5));
      setDraftProductName(currentProduct.nome);
      return;
    }

    // Se NÃO está editando e a ficha externa foi modificada (ex: lote salvo ou catálogo atualizado)
    if (!isEditing && currentFicha) {
      setDraftFicha(JSON.parse(JSON.stringify(currentFicha)));
      setDraftPrecoVenda(String(currentProduct.preco_venda || 8.5));
      setDraftProductName(currentProduct.nome);
    }
  }, [currentProduct?.id, currentFicha, isEditing]);

  const effectiveFicha: FichaTecnicaProduto | null =
    (isEditing && draftFicha) ? draftFicha : (currentFicha || draftFicha);

  const startEditing = () => {
    lastStartEditingTimeRef.current = Date.now();
    const base = draftFicha || currentFicha;
    if (base) {
      setDraftFicha(JSON.parse(JSON.stringify(base)));
    }
    if (currentProduct) {
      setDraftPrecoVenda(String(currentProduct.preco_venda || 8.5));
      setDraftProductName(currentProduct.nome);
    }
    setIsEditing(true);
    setSaveError(null);
  };

  const cancelEditing = () => {
    // Impede ghost-click de touch screen ou teclado nos primeiros 650ms de ativação
    if (Date.now() - lastStartEditingTimeRef.current < 650) {
      return;
    }
    if (currentFicha) {
      setDraftFicha(JSON.parse(JSON.stringify(currentFicha)));
    }
    if (currentProduct) {
      setDraftPrecoVenda(String(currentProduct.preco_venda || 8.5));
      setDraftProductName(currentProduct.nome);
    }
    setIsEditing(false);
    setSaveError(null);
  };

  // Se a empresa ainda não tiver produtos cadastrados, exibe o Estado Vazio acolhedor
  if (activeProducts.length === 0 || !currentProduct || !effectiveFicha) {
    return (
      <section
        id="secao-ficha-dre"
        aria-label="Ficha Técnica e DRE por Produto"
        className="space-y-6"
      >
        <Card className="border-border/80 bg-card/60 backdrop-blur-md p-10 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-4 shadow-sm">
            <ChefHat className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-foreground">
            Nenhum Produto ou Receita Cadastrada
          </h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1.5 mb-6">
            Esta empresa ainda não possui produtos cadastrados. Adicione seu primeiro produto para montar a ficha técnica e analisar os custos dos ingredientes e margens de lucro.
          </p>
          {onOpenCreateProduct && (
            <Button
              onClick={onOpenCreateProduct}
              className="bg-primary text-primary-foreground font-bold gap-2 px-6 py-2.5 rounded-xl shadow-md"
            >
              <Plus className="h-4 w-4" />
              <span>Cadastrar Primeiro Produto / Sabor</span>
            </Button>
          )}
        </Card>
      </section>
    );
  }

  const calc = calculateUnitCostFromFicha(effectiveFicha);
  const precoVendaNum =
    parseLocaleNumber(draftPrecoVenda) || currentProduct.preco_venda;
  const lucroLocalUn = Number((precoVendaNum - calc.custoTotalUn).toFixed(2));

  // Dynamic iFood calculation based on registered fee rate (ifoodFeePct)
  const dynamicIfood = calculateDynamicIfoodPrice(
    precoVendaNum,
    calc.custoTotalUn,
    ifoodFeePct
  );

  const markupMultiplicador =
    calc.custoTotalUn > 0
      ? Number((precoVendaNum / calc.custoTotalUn).toFixed(2))
      : 0;

  const handleIngredientChange = (
    id: string,
    field: keyof IngredienteFicha,
    value: string | number
  ) => {
    setDraftFicha((prev) => {
      const base = prev ? JSON.parse(JSON.stringify(prev)) : (currentFicha ? JSON.parse(JSON.stringify(currentFicha)) : null);
      if (!base) return prev;
      return {
        ...base,
        ingredientes: (base.ingredientes || []).map((ing: IngredienteFicha) => {
          if (ing.id !== id) return ing;
          const next: IngredienteFicha = { ...ing, [field]: value };
          // Se alterou a quantidade e o ingrediente existe no catálogo com custo unitário conhecido, recalcula o custo automaticamente
          if (field === "quantidade_receita") {
            const matched = companyIngredientOptions.find(
              (o) =>
                o.nome.toLowerCase() === (ing.nome || "").trim().toLowerCase() &&
                o.unidade === ing.unidade &&
                o.custoPorUnidade > 0
            );
            if (matched) {
              next.custo_receita = Number(((Number(value) || 0) * matched.custoPorUnidade).toFixed(2));
            }
          }
          return next;
        }),
      };
    });
  };

  const handleSelectCatalogIngredient = (ingId: string, optionKey: string) => {
    const opt = companyIngredientOptions.find((o) => o.key === optionKey);
    if (!opt) return;
    setDraftFicha((prev) => {
      const base = prev ? JSON.parse(JSON.stringify(prev)) : (currentFicha ? JSON.parse(JSON.stringify(currentFicha)) : null);
      if (!base) return prev;
      return {
        ...base,
        ingredientes: (base.ingredientes || []).map((ing: IngredienteFicha) => {
          if (ing.id !== ingId) return ing;
          const qty = Number(ing.quantidade_receita) || 0;
          const autoCost =
            opt.custoPorUnidade > 0 && qty > 0
              ? Number((qty * opt.custoPorUnidade).toFixed(2))
              : ing.custo_receita;
          return {
            ...ing,
            nome: opt.nome,
            unidade: opt.unidade,
            custo_receita: autoCost,
          };
        }),
      };
    });
  };

  const handleAddIngredient = () => {
    setDraftFicha((prev) => {
      const base = prev ? JSON.parse(JSON.stringify(prev)) : (currentFicha ? JSON.parse(JSON.stringify(currentFicha)) : null);
      if (!base) return prev;
      return {
        ...base,
        ingredientes: [
          ...(base.ingredientes || []),
          {
            id: `ing-${Date.now()}`,
            nome: "Novo Insumo / Ingrediente",
            quantidade_receita: 100,
            unidade: "g",
            custo_receita: 2.5,
          },
        ],
      };
    });
    setIsEditing(true);
  };

  const handleRemoveIngredient = (id: string) => {
    setDraftFicha((prev) => {
      const base = prev ? JSON.parse(JSON.stringify(prev)) : (currentFicha ? JSON.parse(JSON.stringify(currentFicha)) : null);
      if (!base || !base.ingredientes || base.ingredientes.length <= 1) return prev;
      return {
        ...base,
        ingredientes: base.ingredientes.filter((i: IngredienteFicha) => i.id !== id),
      };
    });
  };

  const handleSave = async () => {
    const fichaToSave = draftFicha || currentFicha;
    if (!fichaToSave || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const updatedFicha: FichaTecnicaProduto = {
        ...fichaToSave,
        subtitulo_receita: draftFicha?.subtitulo_receita || fichaToSave.subtitulo_receita,
        preco_ifood_sugerido: dynamicIfood.precoIfood,
        lucro_ifood_estimado: dynamicIfood.lucroLiquidoIfood,
      };
      await onSaveFicha(
        updatedFicha,
        precoVendaNum,
        draftProductName.trim() || currentProduct.nome
      );
      setDraftFicha(updatedFicha);
      if (draftProductName.trim()) {
        setDraftProductName(draftProductName.trim());
      }
      setIsEditing(false);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 4000);
    } catch (err: any) {
      console.error("Erro ao salvar Ficha Técnica:", err);
      setSaveError(err?.message || "Ocorreu um erro ao salvar as alterações da Ficha Técnica.");
    } finally {
      setIsSaving(false);
    }
  };

  // DRE values depending on toggle ("periodo" vs "local_un" vs "ifood_un")
  const dreLinhas =
    dreViewMode === "periodo"
      ? {
          subtitulo: `${formatNumber(currentDre.unidades_vendidas)} saquinhos (150ml) vendidos no período filtrado`,
          receitaBruta: currentDre.receita_bruta,
          labelTaxas: "(-) Taxas de Maquininha / Cartão",
          taxasPagamento: currentDre.taxas_pagamento,
          receitaLiquida: currentDre.receita_liquida,
          cmvInsumos: currentDre.cmv_insumos,
          embalagens: currentDre.custo_embalagens_total,
          operacional: currentDre.custo_operacional_total,
          cpvTotal: currentDre.cpv_total,
          lucroLiquido: currentDre.lucro_liquido,
        }
      : dreViewMode === "local_un"
        ? {
            subtitulo: `Venda Local / Retirada — Por 1 Saquinho (${effectiveFicha.volume_unitario_ml}ml)`,
            receitaBruta: precoVendaNum,
            labelTaxas: "(-) Taxa Venda Direta (Pix/Dinheiro 0%)",
            taxasPagamento: 0,
            receitaLiquida: precoVendaNum,
            cmvInsumos: calc.custoInsumosUn,
            embalagens: effectiveFicha.custo_embalagem_un,
            operacional: effectiveFicha.custo_operacional_un,
            cpvTotal: calc.custoTotalUn,
            lucroLiquido: lucroLocalUn,
          }
        : {
            subtitulo: `Venda Delivery / iFood (Taxa Cadastrada ${ifoodFeePct}% → Fator ÷ ${dynamicIfood.fatorDivisor})`,
            receitaBruta: dynamicIfood.precoIfood,
            labelTaxas: `(-) Comissão & Taxa Cadastrada (${ifoodFeePct}%)`,
            taxasPagamento: dynamicIfood.taxaValor,
            receitaLiquida: dynamicIfood.repasseLiquido,
            cmvInsumos: calc.custoInsumosUn,
            embalagens: effectiveFicha.custo_embalagem_un,
            operacional: effectiveFicha.custo_operacional_un,
            cpvTotal: calc.custoTotalUn,
            lucroLiquido: dynamicIfood.lucroLiquidoIfood,
          };

  const pctOfBruta = (val: number) =>
    dreLinhas.receitaBruta > 0
      ? Number(((val / dreLinhas.receitaBruta) * 100).toFixed(1))
      : 0;

  const currentCatalog = loadCurrentQuotations(activeCompId);
  const filteredQuotations = currentCatalog.filter((item) => {
    const matchesCat = insumoCat === "Todas" || item.categoria === insumoCat;
    const matchesSearch =
      !insumoSearch.trim() ||
      item.produto.toLowerCase().includes(insumoSearch.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const { loteCardapioExpandido9Receitas, loteCaderno6Receitas } =
    RESUMO_LOTES_PRODUCAO;

  return (
    <section
      id="secao-ficha-dre"
      aria-label="Ficha Técnica e DRE por Produto"
      className="space-y-6"
    >
      {/* EXECUTIVE BATCH PROJECTION BANNER (Apenas na Matriz Roze Gourmet) */}
      {isRozeCompany && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Card className="border-l-4 border-l-rose-500">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Lote Completo (1 Receita/Sabor)
              </p>
              <p className="mt-1 text-xl font-extrabold text-foreground">
                {loteCardapioExpandido9Receitas.rendimentoTotal}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Saquinho 150ml a{" "}
                <strong>
                  {formatCurrency(
                    loteCardapioExpandido9Receitas.custoSaquinho150ml
                  )}
                </strong>{" "}
                / un.
              </p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-amber-500">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Custo Produção (69 un.)
              </p>
              <p className="mt-1 text-xl font-extrabold text-foreground">
                {formatCurrency(loteCardapioExpandido9Receitas.custoTotalProducao)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Insumos + Saquinhos + Gás (15%)
              </p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-emerald-500">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Lucro Líquido do Lote (Local)
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(
                    loteCardapioExpandido9Receitas.lucroLiquidoEstimadoLocal
                  )}
                </p>
                <Badge variant="success" className="text-[10px]">
                  +{loteCardapioExpandido9Receitas.margemLucroSobreCustoPct}% s/
                  custo
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Faturamento Bruto:{" "}
                {formatCurrency(
                  loteCardapioExpandido9Receitas.faturamentoBrutoLocal
                )}
              </p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-pink-500">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Desembolso Caixa vs. Sobras
              </p>
              <p className="mt-1 text-xl font-extrabold text-foreground">
                {formatCurrency(loteCaderno6Receitas.valorFicadoEmEstoqueSobras)}{" "}
                <span className="text-xs font-semibold text-muted-foreground">
                  em sobras
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Compra:{" "}
                {formatCurrency(
                  loteCaderno6Receitas.desembolsoCaixaEmbalagensFechadas
                )}{" "}
                • Uso:{" "}
                {formatCurrency(loteCaderno6Receitas.custoEfetivamenteConsumido)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Selector Bar for Flavors + Dynamic iFood Fee Configurator */}
      <Card className="border-rose-500/20 bg-gradient-to-r from-rose-500/[0.04] via-card to-amber-500/[0.04]">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <ChefHat className="h-5 w-5 text-rose-500" />
                <h2 className="text-base font-bold text-foreground sm:text-lg">
                  Ficha Técnica & Precificação • {currentProduct.nome}
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">
                O preço iFood é calculado dinamicamente pela fórmula{" "}
                <strong className="text-foreground">
                  Preço Local ÷ (1 - Taxa%)
                </strong>{" "}
                para garantir que você ganhe exatamente o mesmo valor líquido da
                venda local.
              </p>
            </div>

            {/* Dynamic iFood Fee Rate Control */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/30 bg-card px-3.5 py-2.5 shadow-sm">
              <div className="flex items-center gap-1.5">
                <Percent className="h-4 w-4 text-rose-500" />
                <label
                  htmlFor="taxa-ifood-input"
                  className="text-xs font-bold text-foreground"
                >
                  Taxa iFood Cadastrada:
                </label>
              </div>
              <div className="flex items-center gap-1">
                <LocaleNumberInput
                  id="taxa-ifood-input"
                  maxDecimals={2}
                  fallbackOnBlur={0}
                  value={ifoodFeePct}
                  onValueChange={(val) =>
                    onChangeIfoodFeePct(
                      Math.min(80, Math.max(0, val ?? 0))
                    )
                  }
                  className="w-16 rounded-lg border border-input bg-background px-2 py-1 text-center text-xs font-extrabold text-primary focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <span className="text-xs font-bold text-muted-foreground">
                  %
                </span>
              </div>

              <Badge variant="secondary" className="text-[11px] font-bold">
                Fator: ÷ {dynamicIfood.fatorDivisor}
              </Badge>

              {/* Quick rate presets */}
              <div className="flex items-center gap-1 border-l border-border pl-2">
                {[
                  { label: "26,2% (÷0,738)", val: 26.2 },
                  { label: "30% (÷0,70)", val: 30.0 },
                  { label: "15% (÷0,85)", val: 15.0 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => onChangeIfoodFeePct(preset.val)}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold transition-all ${
                      Math.abs(ifoodFeePct - preset.val) < 0.05
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary/70 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {savedNotice && (
            <Badge variant="success" className="gap-1.5 py-1 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Ficha Técnica e Custo Unitário atualizados!
            </Badge>
          )}

          {/* Product selector pills + Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {activeProducts.map((prod) => {
                const active = String(prod.id) === String(currentProduct.id);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => {
                      if (!active) {
                        if (isEditing) {
                          if (
                            window.confirm(
                              "Você está editando a ficha técnica deste sabor. Deseja realmente trocar de produto e descartar as alterações?"
                            )
                          ) {
                            setIsEditing(false);
                            onSelectProductId(prod.id);
                          }
                        } else {
                          onSelectProductId(prod.id);
                        }
                      }
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : "border-border bg-card text-foreground hover:bg-secondary"
                    }`}
                  >
                    <span>{prod.nome}</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      Custo: {formatCurrency(prod.custo_estimado)}
                    </span>
                  </button>
                );
              })}

              {onOpenCreateProduct && (
                <button
                  type="button"
                  onClick={onOpenCreateProduct}
                  className="flex items-center gap-1.5 rounded-xl border border-dashed border-primary/50 bg-primary/5 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/10 transition-all"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>+ Novo Produto</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isEditing && currentProduct && (
                <Button
                  type="button"
                  size="sm"
                  onClick={startEditing}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 text-xs font-bold rounded-xl shadow-sm cursor-pointer"
                  title={`Editar nome, ingredientes e preços de ${currentProduct.nome}`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Editar Produto / Ficha</span>
                </Button>
              )}

              {onOpenCulinaryStudio && currentProduct && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenCulinaryStudio(currentProduct.nome)}
                  className="bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-primary/10 border-primary/40 text-primary hover:bg-primary/20 gap-1.5 text-xs font-bold rounded-xl shadow-xs"
                  title={`Criar foto culinária profissional com IA para ${currentProduct.nome}`}
                >
                  <Camera className="h-3.5 w-3.5 text-primary" />
                  <span>Foto Culinária IA</span>
                </Button>
              )}

              {/* Delete current product button */}
              {onDeleteProduct && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isDeleting}
                  onClick={async () => {
                    if (
                      window.confirm(
                        `Deseja realmente excluir permanentemente o produto "${currentProduct.nome}" e sua ficha técnica deste estabelecimento?`
                      )
                    ) {
                      setIsDeleting(true);
                      try {
                        await onDeleteProduct(currentProduct.id);
                      } finally {
                        setIsDeleting(false);
                      }
                    }
                  }}
                  className="border-rose-500/30 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 gap-1.5 text-xs font-semibold rounded-xl"
                  title="Excluir este produto e sua receita"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isDeleting ? "Excluindo..." : "Excluir Produto"}</span>
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2-Column Grid: Left = Ficha Técnica | Right = DRE do Produto */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): FICHA TÉCNICA COMPLETA (150ML) */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 min-w-0">
              {isEditing ? (
                <div className="space-y-1.5 max-w-md animate-in fade-in">
                  <div className="flex items-center gap-1.5">
                    <ClipboardList className="h-4 w-4 text-rose-500 shrink-0" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Nome do Produto / Sabor
                    </span>
                  </div>
                  <input
                    type="text"
                    value={draftProductName}
                    onChange={(e) => setDraftProductName(e.target.value)}
                    placeholder="Nome do produto ou sabor..."
                    className="w-full rounded-lg border border-primary/40 bg-background px-3 py-1.5 text-sm font-bold text-foreground focus:border-primary focus:outline-none shadow-xs"
                  />
                  <input
                    type="text"
                    value={draftFicha?.subtitulo_receita ?? effectiveFicha.subtitulo_receita}
                    onChange={(e) =>
                      setDraftFicha((prev) => {
                        const base = prev || currentFicha;
                        if (!base) return prev;
                        return {
                          ...base,
                          subtitulo_receita: e.target.value,
                        };
                      })
                    }
                    placeholder="Subtítulo ou descrição da receita..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-1 text-xs text-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              ) : (
                <>
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardList className="h-5 w-5 text-rose-500" />
                    Ficha Técnica — {currentProduct.nome}
                  </CardTitle>
                  <CardDescription>{effectiveFicha.subtitulo_receita}</CardDescription>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!isEditing ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={startEditing}
                  className="bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-700 hover:to-rose-600 text-white gap-2 text-xs font-bold px-3.5 py-2 rounded-xl shadow-sm cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Editar Ficha & DRE</span>
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={isSaving}
                    onClick={handleSave}
                    className="bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white gap-1.5 text-xs font-bold shadow-md cursor-pointer"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Salvando...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-3.5 w-3.5" />
                        <span>Salvar Ficha</span>
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSaving}
                    onClick={cancelEditing}
                    className="text-xs hover:bg-secondary cursor-pointer"
                  >
                    Cancelar
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Feedback Alerts */}
            {savedNotice && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2 animate-in fade-in">
                <Check className="h-4 w-4 text-emerald-600" />
                <span>Ficha Técnica e DRE salvas com sucesso! Custos e margens atualizados.</span>
              </div>
            )}
            {saveError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center gap-2 animate-in fade-in">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <span>{saveError}</span>
              </div>
            )}
            {/* Batch Parameters */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <Layers className="h-3 w-3 text-rose-500" />
                  Rendimento (Saquinhos)
                </span>
                {isEditing ? (
                  <LocaleNumberInput
                    maxDecimals={0}
                    fallbackOnBlur={1}
                    value={draftFicha?.rendimento_unidades ?? effectiveFicha.rendimento_unidades}
                    onValueChange={(val) =>
                      setDraftFicha((prev) => {
                        const base = prev || currentFicha;
                        if (!base) return prev;
                        return {
                          ...base,
                          rendimento_unidades: typeof val === "number" ? Math.max(1, val) : (val === undefined ? 1 : base.rendimento_unidades),
                        };
                      })
                    }
                    className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1 text-sm font-bold"
                  />
                ) : (
                  <p className="mt-1 text-base font-extrabold text-foreground">
                    {effectiveFicha.rendimento_unidades} un (
                    {effectiveFicha.volume_unitario_ml}ml)
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <TrendingUp className="h-3 w-3 text-emerald-500" />
                  Preço Local (un.)
                </span>
                {isEditing ? (
                  <LocaleCurrencyInput
                    value={draftPrecoVenda}
                    onValueChange={(_num, raw) => setDraftPrecoVenda(raw)}
                    className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1 text-sm font-bold"
                  />
                ) : (
                  <p className="mt-1 text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(precoVendaNum)}
                  </p>
                )}
                <p className="text-[10px] text-muted-foreground">
                  Lucro Local: +{formatCurrency(lucroLocalUn)}/un
                </p>
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.06] p-3">
                <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  <ShoppingBag className="h-3 w-3" />
                  iFood ({ifoodFeePct}% → ÷{dynamicIfood.fatorDivisor})
                </span>
                <p className="mt-1 text-base font-extrabold text-rose-600 dark:text-rose-400">
                  {formatCurrency(dynamicIfood.precoIfood)}
                </p>
                <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  Lucro Líquido: +{formatCurrency(dynamicIfood.lucroLiquidoIfood)}
                  /un
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <Clock className="h-3 w-3 text-amber-500" />
                  Padronização
                </span>
                {isEditing ? (
                  <div className="inline-flex items-center gap-1 mt-1">
                    <LocaleNumberInput
                      maxDecimals={0}
                      fallbackOnBlur={150}
                      value={draftFicha?.volume_unitario_ml ?? effectiveFicha.volume_unitario_ml}
                      onValueChange={(val) =>
                        setDraftFicha((prev) => {
                          const base = prev || currentFicha;
                          if (!base) return prev;
                          return {
                            ...base,
                            volume_unitario_ml: typeof val === "number" ? Math.max(10, Math.round(val)) : 150,
                          };
                        })
                      }
                      className="h-8 w-20 rounded border border-input bg-background px-2 text-sm font-bold text-foreground"
                    />
                    <span className="text-xs font-semibold text-muted-foreground">ml</span>
                  </div>
                ) : (
                  <p className="mt-1 text-base font-extrabold text-foreground">
                    {effectiveFicha.volume_unitario_ml} ml
                  </p>
                )}
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  Validade: 30 dias congelado
                </p>

                <span className="mt-2 flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <Clock className="h-3 w-3 text-amber-500" />
                  Tempo de preparo
                </span>
                {isEditing ? (
                  <div className="inline-flex items-center gap-1 mt-1">
                    <LocaleNumberInput
                      maxDecimals={0}
                      fallbackOnBlur={30}
                      value={draftFicha?.tempo_preparo_min ?? effectiveFicha.tempo_preparo_min}
                      onValueChange={(val) =>
                        setDraftFicha((prev) => {
                          const base = prev || currentFicha;
                          if (!base) return prev;
                          return {
                            ...base,
                            tempo_preparo_min: typeof val === "number" ? Math.max(0, Math.round(val)) : 0,
                          };
                        })
                      }
                      className="h-8 w-20 rounded border border-input bg-background px-2 text-sm font-bold text-foreground"
                    />
                    <span className="text-xs font-semibold text-muted-foreground">min</span>
                  </div>
                ) : (
                  <p className="mt-1 text-base font-extrabold text-foreground">
                    {effectiveFicha.tempo_preparo_min} min
                  </p>
                )}
              </div>
            </div>

            {/* Ingredients Table */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Ingredientes da Receita (Rendimento:{" "}
                  {effectiveFicha.rendimento_unidades} saquinhos de 150ml)
                </h4>
                <button
                  type="button"
                  onClick={handleAddIngredient}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Insumo
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border/80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-secondary/60 text-[11px] font-semibold uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pl-3 pr-2">Ingrediente / Insumo</th>
                      <th className="py-2.5 px-2 text-center">Qtd. Receita</th>
                      <th className="py-2.5 px-2 text-right">
                        Custo Fracionado
                      </th>
                      <th className="py-2.5 px-3 text-right">Custo / Un.</th>
                      {isEditing && <th className="py-2.5 pr-2 text-right" />}
                    </tr>
                  </thead>
                  <tbody
                    className={`divide-y divide-border/60 ${!isEditing ? "cursor-pointer" : ""}`}
                    onClick={() => {
                      if (!isEditing) startEditing();
                    }}
                    title={!isEditing ? "Clique em qualquer ingrediente para abrir o modo de edição da receita" : undefined}
                  >
                    {effectiveFicha.ingredientes.map((ing) => {
                      const custoPorUn =
                        Number(ing.custo_receita || 0) /
                        Math.max(1, effectiveFicha.rendimento_unidades);
                      return (
                        <tr key={ing.id} className="hover:bg-secondary/25">
                          <td className="py-2.5 pl-3 pr-2 font-medium text-foreground">
                            {isEditing ? (
                              <div className="space-y-1">
                                {companyIngredientOptions.length > 0 && (
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        handleSelectCatalogIngredient(ing.id, e.target.value);
                                      }
                                    }}
                                    className="w-full rounded border border-primary/40 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-foreground focus:border-primary focus:outline-none"
                                  >
                                    <option value="">⚡ Escolher insumo / marca cadastrada...</option>
                                    {companyIngredientOptions.some((o) => o.origem === "ficha") && (
                                      <optgroup label="📋 Já usados nas suas Fichas Técnicas">
                                        {companyIngredientOptions
                                          .filter((o) => o.origem === "ficha")
                                          .map((o) => (
                                            <option key={o.key} value={o.key}>
                                              {o.label}
                                            </option>
                                          ))}
                                      </optgroup>
                                    )}
                                    {companyIngredientOptions.some((o) => o.origem === "cotacao") && (
                                      <optgroup label="🛒 Cotações & Marcas da Empresa">
                                        {companyIngredientOptions
                                          .filter((o) => o.origem === "cotacao")
                                          .map((o) => (
                                            <option key={o.key} value={o.key}>
                                              {o.label}
                                            </option>
                                          ))}
                                      </optgroup>
                                    )}
                                    {companyIngredientOptions.some((o) => o.origem === "estoque") && (
                                      <optgroup label="📦 Estoque de Matéria-Prima">
                                        {companyIngredientOptions
                                          .filter((o) => o.origem === "estoque")
                                          .map((o) => (
                                            <option key={o.key} value={o.key}>
                                              {o.label}
                                            </option>
                                          ))}
                                      </optgroup>
                                    )}
                                  </select>
                                )}
                                <input
                                  type="text"
                                  value={ing.nome}
                                  onChange={(e) =>
                                    handleIngredientChange(
                                      ing.id,
                                      "nome",
                                      e.target.value
                                    )
                                  }
                                  placeholder="Ou digite o nome e marca do insumo..."
                                  className="w-full rounded border border-input bg-background px-2 py-1 text-xs"
                                />
                              </div>
                            ) : (
                              ing.nome
                            )}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-2 text-center text-muted-foreground">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <LocaleNumberInput
                                  maxDecimals={3}
                                  value={ing.quantidade_receita}
                                  onValueChange={(val) =>
                                    handleIngredientChange(
                                      ing.id,
                                      "quantidade_receita",
                                      val ?? 0
                                    )
                                  }
                                  className="w-16 rounded border border-input bg-background px-1.5 py-1 text-center text-xs"
                                />
                                <select
                                  value={ing.unidade}
                                  onChange={(e) =>
                                    handleIngredientChange(
                                      ing.id,
                                      "unidade",
                                      e.target.value
                                    )
                                  }
                                  className="h-6 rounded border border-input bg-background px-1 text-[11px] font-medium text-foreground focus:border-primary focus:outline-none"
                                >
                                  <option value="g">g</option>
                                  <option value="ml">ml</option>
                                  <option value="un">un</option>
                                  <option value="kg">kg</option>
                                  <option value="l">l</option>
                                  <option value="pote">pote</option>
                                  <option value="lata">lata</option>
                                </select>
                              </div>
                            ) : (
                              `${ing.quantidade_receita} ${ing.unidade}`
                            )}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-2 text-right font-semibold text-foreground">
                            {isEditing ? (
                              <LocaleCurrencyInput
                                value={ing.custo_receita}
                                onValueChange={(val) =>
                                  handleIngredientChange(
                                    ing.id,
                                    "custo_receita",
                                    val ?? 0
                                  )
                                }
                                className="w-20 rounded border border-input bg-background px-1.5 py-1 text-right text-xs"
                              />
                            ) : (
                              formatCurrency(ing.custo_receita)
                            )}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                            {formatCurrency(custoPorUn)}
                          </td>
                          {isEditing && (
                            <td className="py-2.5 pr-2 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveIngredient(ing.id)}
                                className="rounded p-1 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t border-border bg-secondary/40 font-bold text-foreground">
                    <tr>
                      <td className="py-2.5 pl-3 pr-2" colSpan={2}>
                        Subtotal Efetivo de Ingredientes da Receita
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        {formatCurrency(calc.custoInsumosReceita)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-rose-600 dark:text-rose-400">
                        {formatCurrency(calc.custoInsumosUn)} / un.
                      </td>
                      {isEditing && <td />}
                    </tr>
                  </tfoot>
                </table>
              </div>

              {!isEditing && (
                <button
                  type="button"
                  onClick={startEditing}
                  className="w-full text-center py-2.5 px-3 text-xs font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-xl border border-dashed border-primary/40 mt-2.5 transition-all flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Clique aqui ou nos campos para editar os ingredientes, rendimento e custos</span>
                </button>
              )}
            </div>

            {/* Packaging (R$ 0,05) + Operational Cost (15% Gás/Energia) + Final Unit Cost */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border/70 bg-background p-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Saquinho 150ml (/un.)
                </p>
                {isEditing ? (
                  <LocaleCurrencyInput
                    value={draftFicha?.custo_embalagem_un ?? effectiveFicha.custo_embalagem_un}
                    onValueChange={(val) =>
                      setDraftFicha((prev) => {
                        const base = prev || currentFicha;
                        if (!base) return prev;
                        return {
                          ...base,
                          custo_embalagem_un: val ?? 0,
                        };
                      })
                    }
                    className="mt-1 w-full rounded border border-input bg-card px-2 py-1 text-xs font-bold"
                  />
                ) : (
                  <p className="mt-1 text-sm font-bold text-foreground">
                    {formatCurrency(effectiveFicha.custo_embalagem_un)}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-border/70 bg-background p-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Gás / Energia / Água (15%)
                </p>
                {isEditing ? (
                  <LocaleCurrencyInput
                    value={draftFicha?.custo_operacional_un ?? effectiveFicha.custo_operacional_un}
                    onValueChange={(val) =>
                      setDraftFicha((prev) => {
                        const base = prev || currentFicha;
                        if (!base) return prev;
                        return {
                          ...base,
                          custo_operacional_un: val ?? 0,
                        };
                      })
                    }
                    className="mt-1 w-full rounded border border-input bg-card px-2 py-1 text-xs font-bold"
                  />
                ) : (
                  <p className="mt-1 text-sm font-bold text-foreground">
                    {formatCurrency(effectiveFicha.custo_operacional_un)}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
                <p className="text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400">
                  Custo p/ Unid.* (150ml)
                </p>
                <div className="mt-1 flex items-baseline justify-between">
                  <p className="text-base font-extrabold text-foreground">
                    {formatCurrency(calc.custoTotalUn)}
                  </p>
                  <Badge variant="success" className="text-[10px]">
                    Markup {markupMultiplicador}x
                  </Badge>
                </div>
              </div>
            </div>

            {/* Modo de Preparo */}
            <div className="rounded-xl border border-border/70 bg-secondary/25 p-3.5 text-xs">
              <p className="mb-1 font-bold uppercase tracking-wider text-muted-foreground">
                Modo de Preparo & Padronização Gourmet (150ml)
              </p>
              {isEditing ? (
                <textarea
                  rows={2}
                  value={draftFicha?.modo_preparo ?? effectiveFicha.modo_preparo}
                  onChange={(e) =>
                    setDraftFicha((prev) => {
                      const base = prev || currentFicha;
                      if (!base) return prev;
                      return {
                        ...base,
                        modo_preparo: e.target.value,
                      };
                    })
                  }
                  className="w-full rounded-lg border border-input bg-background p-2 text-xs"
                />
              ) : (
                <p className="leading-relaxed text-foreground/90">
                  {effectiveFicha.modo_preparo}
                </p>
              )}
            </div>

            {/* Bottom Save Bar when editing */}
            {isEditing && (
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/60 animate-in fade-in">
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  disabled={isSaving}
                  onClick={handleSave}
                  className="bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white gap-1.5 text-xs font-bold shadow-md cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Salvando...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>Salvar Ficha</span>
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving}
                  onClick={cancelEditing}
                  className="text-xs hover:bg-secondary cursor-pointer"
                >
                  Cancelar
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* RIGHT COLUMN (5 cols): DRE DO PRODUTO (PERÍODO | LOCAL | IFOOD) */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
                  DRE — {currentProduct.nome}
                </CardTitle>
                <CardDescription>{dreLinhas.subtitulo}</CardDescription>
              </div>

              {/* Switch Período vs Local Un vs iFood Un */}
              <div className="inline-flex rounded-lg border border-border bg-secondary/50 p-1">
                <button
                  type="button"
                  onClick={() => setDreViewMode("periodo")}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-all ${
                    dreViewMode === "periodo"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Período
                </button>
                <button
                  type="button"
                  onClick={() => setDreViewMode("local_un")}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-all ${
                    dreViewMode === "local_un"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Local (1 un)
                </button>
                <button
                  type="button"
                  onClick={() => setDreViewMode("ifood_un")}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-all ${
                    dreViewMode === "ifood_un"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  iFood ({ifoodFeePct}%)
                </button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-3 text-xs sm:text-sm">
            {/* 1. Receita Operacional Bruta */}
            <div className="flex items-center justify-between rounded-lg bg-secondary/50 px-3.5 py-2.5 font-bold">
              <span>(+) Receita Operacional Bruta</span>
              <div className="text-right">
                <span>{formatCurrency(dreLinhas.receitaBruta)}</span>
                <span className="ml-2 text-[11px] text-muted-foreground">
                  100%
                </span>
              </div>
            </div>

            {/* 2. Deduções / Taxas de Pagamento ou iFood */}
            <div className="flex items-center justify-between px-3.5 py-1.5 text-muted-foreground">
              <span>{dreLinhas.labelTaxas}</span>
              <div className="text-right font-medium text-amber-600 dark:text-amber-400">
                <span>- {formatCurrency(dreLinhas.taxasPagamento)}</span>
                <span className="ml-2 text-[11px]">
                  ({pctOfBruta(dreLinhas.taxasPagamento)}%)
                </span>
              </div>
            </div>

            {/* 3. Receita Líquida */}
            <div className="flex items-center justify-between border-y border-border/70 px-3.5 py-2 font-semibold text-foreground">
              <span>(=) Receita Líquida (Repasse)</span>
              <div className="text-right">
                <span>{formatCurrency(dreLinhas.receitaLiquida)}</span>
                <span className="ml-2 text-[11px] text-muted-foreground">
                  ({pctOfBruta(dreLinhas.receitaLiquida)}%)
                </span>
              </div>
            </div>

            {/* 4. Custos Variáveis (CMV + Saquinho + Gás/Energia) */}
            <div className="space-y-1.5 pl-2">
              <div className="flex items-center justify-between px-2 py-1 text-muted-foreground">
                <span>(-) CMV — Ingredientes Fracionados</span>
                <div className="text-right text-rose-600 dark:text-rose-400">
                  <span>- {formatCurrency(dreLinhas.cmvInsumos)}</span>
                  <span className="ml-2 text-[11px]">
                    ({pctOfBruta(dreLinhas.cmvInsumos)}%)
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between px-2 py-1 text-muted-foreground">
                <span>(-) Saquinho Gourmet 150ml (R$ 0,05/un)</span>
                <div className="text-right text-rose-600 dark:text-rose-400">
                  <span>- {formatCurrency(dreLinhas.embalagens)}</span>
                  <span className="ml-2 text-[11px]">
                    ({pctOfBruta(dreLinhas.embalagens)}%)
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between px-2 py-1 text-muted-foreground">
                <span>(-) Adicional Operacional (Gás/Energia 15%)</span>
                <div className="text-right text-rose-600 dark:text-rose-400">
                  <span>- {formatCurrency(dreLinhas.operacional)}</span>
                  <span className="ml-2 text-[11px]">
                    ({pctOfBruta(dreLinhas.operacional)}%)
                  </span>
                </div>
              </div>
            </div>

            {/* 5. CPV Total */}
            <div className="flex items-center justify-between border-t border-border/70 px-3.5 py-2 font-semibold text-rose-600 dark:text-rose-400">
              <span>(=) Custo Total de Produção (CPV)</span>
              <div className="text-right">
                <span>- {formatCurrency(dreLinhas.cpvTotal)}</span>
                <span className="ml-2 text-[11px]">
                  ({pctOfBruta(dreLinhas.cpvTotal)}%)
                </span>
              </div>
            </div>

            {/* 6. Resultado / Lucro Líquido */}
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    (=) Lucro Líquido Real
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Local: +{formatCurrency(lucroLocalUn)}/un • iFood: +
                    {formatCurrency(dynamicIfood.lucroLiquidoIfood)}/un (Empate
                    100%)
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(dreLinhas.lucroLiquido)}
                  </p>
                  <Badge variant="success" className="mt-1">
                    {pctOfBruta(dreLinhas.lucroLiquido)}% s/ Receita
                  </Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* FULL-WIDTH OFFICIAL PRICING & DRE MATRIX */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-rose-500" />
                Tabela Completa: Ficha Técnica, Precificação Local vs. iFood
                (Taxa {ifoodFeePct}% → ÷{dynamicIfood.fatorDivisor}) & DRE
              </CardTitle>
              <CardDescription>
                O Preço iFood é calculado automaticamente sobre a taxa
                cadastrada ({ifoodFeePct}%) para empatar 100% o lucro líquido
                com a venda local
              </CardDescription>
            </div>
            <Badge variant="secondary" className="text-xs">
              Margem Líquida no Período: {dreConsolidada.margem_contribuicao_pct}%
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="pb-3 pr-3">Sabor / Receita (150ml)</th>
                  <th className="pb-3 px-2 text-center">Rendimento</th>
                  <th className="pb-3 px-2 text-right">Custo/Un.*</th>
                  <th className="pb-3 px-2 text-right">Preço Local</th>
                  <th className="pb-3 px-2 text-right">Lucro Local</th>
                  <th className="pb-3 px-2 text-right">
                    Preço iFood (÷{dynamicIfood.fatorDivisor})
                  </th>
                  <th className="pb-3 px-2 text-right">Lucro iFood</th>
                  <th className="pb-3 px-2 text-center">Vendidos</th>
                  <th className="pb-3 pl-2 text-right">(=) Lucro Período</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {drePorProduto.map((item) => {
                  const isSelected = item.produto_id === currentProduct.id;
                  return (
                    <tr
                      key={item.produto_id}
                      onClick={() => onSelectProductId(item.produto_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-primary/5 font-medium"
                          : "hover:bg-secondary/35"
                      }`}
                    >
                      <td className="py-3 pr-3 font-bold text-foreground">
                        {item.nome}
                      </td>
                      <td className="py-3 px-2 text-center text-muted-foreground">
                        {item.rendimento_lote} un
                      </td>
                      <td className="py-3 px-2 text-right text-rose-600 dark:text-rose-400 font-semibold">
                        {formatCurrency(item.custo_total_un)}
                      </td>
                      <td className="py-3 px-2 text-right font-bold text-foreground">
                        {formatCurrency(item.preco_venda)}
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(item.lucro_bruto_un)}
                      </td>
                      <td className="py-3 px-2 text-right font-extrabold text-rose-600 dark:text-rose-400">
                        {formatCurrency(item.preco_ifood)}
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(item.lucro_liquido_ifood)}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold">
                        {formatNumber(item.unidades_vendidas)} un
                      </td>
                      <td className="py-3 pl-2 text-right font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(item.lucro_liquido)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-border bg-secondary/50 font-extrabold text-foreground">
                <tr>
                  <td className="py-3.5 pl-2 pr-3" colSpan={7}>
                    RESULTADO CONSOLIDADO NO PERÍODO FILTRADO (Receita Bruta:{" "}
                    {formatCurrency(dreConsolidada.receita_bruta)} | CPV:{" "}
                    {formatCurrency(dreConsolidada.cpv_total)})
                  </td>
                  <td className="py-3.5 px-2 text-center">
                    {formatNumber(dreConsolidada.unidades_vendidas)} un
                  </td>
                  <td className="py-3.5 pl-2 text-right text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(dreConsolidada.lucro_liquido)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* CALDAS ARTESANAIS BASE & SOBRAS DE ESTOQUE (Apenas na Matriz Roze Gourmet) */}
      {isRozeCompany && (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-rose-500" />
              Caldas & Geleias Artesanais (Base p/ Mesclar)
            </CardTitle>
            <CardDescription>
              Receitas complementares do caderno aplicadas nas paredes internas
              do saquinho de 150ml
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {CALDAS_ARTESANAIS_BASE.map((calda) => (
              <div
                key={calda.id}
                className="rounded-xl border border-border/80 bg-secondary/30 p-4 text-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-foreground">
                    {calda.nome}
                  </span>
                  <Badge variant="default">
                    Lote: {formatCurrency(calda.custoLote)}
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  <strong>Rendimento:</strong> {calda.rendimento} (Custo:{" "}
                  <strong>
                    {formatCurrency(calda.custoPorPorcao)}/porção
                  </strong>
                  )
                </p>
                <p className="text-muted-foreground">
                  <strong>Ingredientes:</strong> {calda.ingredientes}
                </p>
                <p className="text-foreground/90">{calda.aplicacao}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PackageCheck className="h-5 w-5 text-amber-500" />
              Desembolso Inicial no Caixa x Sobras em Estoque
            </CardTitle>
            <CardDescription>
              Controle de aproveitamento das embalagens fechadas para as
              próximas produções
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2.5 pr-2">Insumo Comercial</th>
                    <th className="pb-2.5 px-2">Embalagem Padrão</th>
                    <th className="pb-2.5 px-2">Consumo por Receita</th>
                    <th className="pb-2.5 pl-2">
                      Sobra p/ Próximas Produções
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {SOBRAS_ESTOQUE_INSUMOS.map((item) => (
                    <tr key={item.insumo} className="hover:bg-secondary/30">
                      <td className="py-2.5 pr-2 font-bold text-foreground">
                        {item.insumo}
                      </td>
                      <td className="py-2.5 px-2 text-muted-foreground">
                        {item.embalagem_padrao}
                      </td>
                      <td className="py-2.5 px-2 font-medium text-rose-600 dark:text-rose-400">
                        {item.consumo_por_receita}
                      </td>
                      <td className="py-2.5 pl-2">
                        <Badge variant="success" className="text-[11px]">
                          {item.sobra_estoque}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
      )}

      {/* TABELA DE COTAÇÃO DE INSUMOS (VAREJO / ATACADO / PREÇO DE 1G - PDF 5) */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Beaker className="h-5 w-5 text-primary" />
                  Tabela de Cotação de Insumos (Varejo, Atacado & Preço de 1g)
                </CardTitle>
                {onOpenInvoiceModal && (
                  <button
                    type="button"
                    onClick={onOpenInvoiceModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Atualizar por NF-e / Cupom Fiscal
                  </button>
                )}
              </div>
              <CardDescription>
                Base completa de referência de preços por unidade e por grama
                (1g) para cálculo de fichas técnicas
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Buscar insumo ou marca..."
                  value={insumoSearch}
                  onChange={(e) => setInsumoSearch(e.target.value)}
                  className="rounded-lg border border-input bg-background pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {[
                  "Todas",
                  "Laticínios",
                  "Chocolates & Recheios",
                  "Frutas & Mercearia",
                  "Embalagens & Descartáveis",
                ].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setInsumoCat(cat)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                      insumoCat === cat
                        ? "bg-primary text-primary-foreground font-bold shadow-xs"
                        : "bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Guia Didático de Onde Ficam Outros Custos */}
          <div className="rounded-xl border border-primary/25 bg-gradient-to-r from-primary/5 via-card to-primary/5 p-4 text-xs space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-foreground">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary text-primary-foreground text-[11px]">
                ℹ
              </span>
              <span>Onde ficam cadastrados os outros materiais, utensílios, freezer e taxas?</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] text-muted-foreground">
              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5 space-y-1">
                <strong className="text-foreground block">📦 Embalagens & Descartáveis:</strong>
                <span>
                  Saquinhos 150ml, adesivos de sabor, sacolas de delivery e colherinhas descartáveis estão cotados nesta tabela e entram na ficha técnica como <strong>custo de embalagem unitário (R$ 0,05 a R$ 0,10/un)</strong>.
                </span>
              </div>
              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5 space-y-1">
                <strong className="text-foreground block">⚡ Freezer, Utensílios & Energia:</strong>
                <span>
                  O freezer, liquidificador e colheres de preparo são equipamentos (CAPEX). Eles não se gastam por grama: o consumo de energia elétrica e a depreciação entram no DRE como <strong>Custo Operacional Fixo (15% = R$ 0,35/un)</strong>.
                </span>
              </div>
              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5 space-y-1">
                <strong className="text-foreground block">💳 Taxas de Cartão/Pix & iFood:</strong>
                <span>
                  Não são insumos físicos. Ficam no painel <em>Dados & Pix</em> (Ton Pix 0,99%, Débito 1,99%, Crédito 3,50%) e no <strong>divisor do iFood (26,2%)</strong>, descontadas percentualmente sobre a venda bruta.
                </span>
              </div>
            </div>
          </div>

          <div className="max-h-[380px] overflow-y-auto rounded-xl border border-border/80">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="sticky top-0 bg-secondary text-[11px] font-semibold uppercase text-muted-foreground shadow-sm">
                <tr>
                  <th className="py-2.5 pl-4 pr-2">Produto / Marca</th>
                  <th className="py-2.5 px-2">Categoria</th>
                  <th className="py-2.5 px-2 text-right">Preço Varejo</th>
                  <th className="py-2.5 px-2 text-right">Preço Atacado</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">Preço Unitário / 1g</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredQuotations.map((cot) => (
                  <tr key={cot.id} className="hover:bg-secondary/35">
                    <td className="py-2.5 pl-4 pr-2 font-semibold text-foreground">
                      {cot.produto}
                    </td>
                    <td className="py-2.5 px-2">
                      <Badge variant="outline" className="text-[10px]">
                        {cot.categoria}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-2 text-right text-muted-foreground">
                      {cot.preco_varejo}
                    </td>
                    <td className="py-2.5 px-2 text-right font-medium text-foreground">
                      {cot.preco_atacado}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-bold text-rose-600 dark:text-rose-400">
                      {cot.preco_por_grama}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </section>
  );
};
