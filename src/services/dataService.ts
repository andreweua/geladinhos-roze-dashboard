import { BRAND_CONFIG } from "@/config/brand.config";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";
import { addAuditLog } from "@/services/auditService";
import { getActiveCompanyId, getActiveCompany, getLocalCompanies } from "@/services/companyService";
import {
  CanalVenda,
  DashboardDataSnapshot,
  EstoqueLote,
  FichaTecnicaProduto,
  ItemVenda,
  PaymentMethod,
  Produto,
  Venda,
} from "@/types/dashboard";
import {
  revertCustomerSaleStamp,
  saveCustomerToSupabase,
  saveOrUpdateCustomer,
} from "@/services/customerService";
import { purgeCompanyEverywhere } from "@/services/purgeService";

// Converte valor do banco para número preservando 0 legítimo; usa fallback só se ausente/inválido
function numOr(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// Chaves dinâmicas isoladas por empresa (Multi-Tenant)
// A Matriz Roze Gourmet preserva a chave histórica oficial com os 8 sabores
export function getCompanyStorageKey(companyId?: string): string {
  const id = companyId || getActiveCompanyId();
  if (id === "emp-roze-gourmet") {
    return `${BRAND_CONFIG.storagePrefix}_dashboard_data_v3_clean_real`;
  }
  return `${BRAND_CONFIG.storagePrefix}_data_${id}_v1`;
}

export function getCompanyChannelsKey(companyId?: string): string {
  const id = companyId || getActiveCompanyId();
  if (id === "emp-roze-gourmet") {
    return `${BRAND_CONFIG.storagePrefix}_sales_channels_map_v1`;
  }
  return `${BRAND_CONFIG.storagePrefix}_channels_${id}_v1`;
}

export function getLocalSaleChannels(companyId?: string): Record<string, CanalVenda> {
  try {
    const key = getCompanyChannelsKey(companyId);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setLocalSaleChannel(vendaId: string, canal: CanalVenda, companyId?: string): void {
  try {
    const key = getCompanyChannelsKey(companyId);
    const map = getLocalSaleChannels(companyId);
    map[vendaId] = canal;
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function calculateUnitCostFromFicha(ficha: FichaTecnicaProduto): {
  custoInsumosReceita: number;
  custoInsumosUn: number;
  custoTotalUn: number;
} {
  const rendimento = Math.max(1, Number(ficha?.rendimento_unidades) || 1);
  const ingredientes = Array.isArray(ficha?.ingredientes) ? ficha.ingredientes : [];
  const custoInsumosReceita = ingredientes.reduce(
    (acc, ing) => acc + (Number(ing.custo_receita) && Number.isFinite(Number(ing.custo_receita)) ? Number(ing.custo_receita) : 0),
    0
  );
  const custoInsumosUn = custoInsumosReceita / rendimento;
  const embalagemUn = Number(ficha?.custo_embalagem_un) && Number.isFinite(Number(ficha?.custo_embalagem_un)) ? Number(ficha.custo_embalagem_un) : 0;
  const operacionalUn = Number(ficha?.custo_operacional_un) && Number.isFinite(Number(ficha?.custo_operacional_un)) ? Number(ficha.custo_operacional_un) : 0;
  const custoTotalUn = custoInsumosUn + embalagemUn + operacionalUn;

  return {
    custoInsumosReceita: Number(custoInsumosReceita.toFixed(2)),
    custoInsumosUn: Number(custoInsumosUn.toFixed(2)),
    custoTotalUn: Number(custoTotalUn.toFixed(2)),
  };
}

/**
 * Fichas Técnicas Reais extraídas dos PDFs oficiais (Geladinhos Gourmet de 150ml)
 * Embalagem: Saquinho 150ml = R$ 0,05/un
 * Taxa operacional (Gás/Energia/Água ~15%)
 */
function getDefaultFichasTecnicas(): FichaTecnicaProduto[] {
  return [
    {
      produto_id: "prod-doce-de-leite",
      subtitulo_receita: "Massa cremosa + recheio de Doce de Leite Itambé",
      rendimento_unidades: 8,
      volume_unitario_ml: 150,
      tempo_preparo_min: 25,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.35, // ~15% gás/energia/água
      preco_ifood_sugerido: 8.9,
      lucro_ifood_estimado: 3.47,
      modo_preparo:
        "Espalhar 12g de Doce de Leite Itambé nas paredes internas de cada saquinho de 150ml com saco de confeitar. Bater no liquidificador 1 cx de leite condensado (395g), 1 cx de creme de leite (200g), 1 pote de Doce de Leite Itambé (350g/395g) e 1 medida de leite integral. Dosar exatamente 150ml por saquinho e selar.",
      ingredientes: [
        {
          id: "ing-dl-1",
          nome: "Leite Condensado (1 caixa 395g)",
          quantidade_receita: 395,
          unidade: "g",
          custo_receita: 6.19,
        },
        {
          id: "ing-dl-2",
          nome: "Creme de Leite (1 caixinha 200g)",
          quantidade_receita: 200,
          unidade: "g",
          custo_receita: 2.49,
        },
        {
          id: "ing-dl-3",
          nome: "Doce de Leite Itambé (1 pote base + 12g recheio)",
          quantidade_receita: 395,
          unidade: "g",
          custo_receita: 10.72,
        },
        {
          id: "ing-dl-4",
          nome: "Leite Integral Líquido (1 medida)",
          quantidade_receita: 395,
          unidade: "ml",
          custo_receita: 2.2,
        },
      ],
    },
    {
      produto_id: "prod-ninho-nutella",
      subtitulo_receita: "Base de Leite Ninho + 20g de Nutella no saquinho",
      rendimento_unidades: 8,
      volume_unitario_ml: 150,
      tempo_preparo_min: 30,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.35,
      preco_ifood_sugerido: 9.5,
      lucro_ifood_estimado: 3.86,
      modo_preparo:
        "Aplicar 20g de Nutella Original com saco de confeitar nas paredes internas do saquinho de 150ml. Bater a Base Ninho (2 caixas de leite condensado 395g, 1 caixinha de creme de leite 200g, 50g de Leite Ninho Integral em pó e 1 medida de leite líquido). Envasar 150ml e congelar deitado em assadeira retangular.",
      ingredientes: [
        {
          id: "ing-nn-1",
          nome: "Leite Condensado (2 caixas de 395g - fração lote)",
          quantidade_receita: 790,
          unidade: "g",
          custo_receita: 11.56,
        },
        {
          id: "ing-nn-2",
          nome: "Creme de Leite (1 caixinha 200g)",
          quantidade_receita: 200,
          unidade: "g",
          custo_receita: 2.49,
        },
        {
          id: "ing-nn-3",
          nome: "Leite Ninho Integral em Pó (Lata 380g - R$ 0,058/g)",
          quantidade_receita: 50,
          unidade: "g",
          custo_receita: 2.9,
        },
        {
          id: "ing-nn-4",
          nome: "Leite Integral Líquido (1 medida)",
          quantidade_receita: 395,
          unidade: "ml",
          custo_receita: 2.2,
        },
        {
          id: "ing-nn-5",
          nome: "Nutella Original (20g por recheio)",
          quantidade_receita: 20,
          unidade: "g",
          custo_receita: 2.85,
        },
      ],
    },
    {
      produto_id: "prod-ninho-brigadeiro",
      subtitulo_receita: "Base Leite Ninho + Brigadeiro Gourmet 50% Cacau",
      rendimento_unidades: 8,
      volume_unitario_ml: 150,
      tempo_preparo_min: 30,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.25,
      preco_ifood_sugerido: 9.9,
      lucro_ifood_estimado: 5.16,
      modo_preparo:
        "Espalhar 15g a 20g de brigadeiro cremoso (feito com Chocolate 50% Cacau) no interior do saquinho de 150ml. Completar com a Base de Leite Ninho padronizada em 150ml.",
      ingredientes: [
        {
          id: "ing-nb-1",
          nome: "Base de Leite Ninho (Condensado + Creme + Leite)",
          quantidade_receita: 1000,
          unidade: "ml",
          custo_receita: 9.4,
        },
        {
          id: "ing-nb-2",
          nome: "Leite Ninho em Pó (50g por lote)",
          quantidade_receita: 50,
          unidade: "g",
          custo_receita: 2.9,
        },
        {
          id: "ing-nb-3",
          nome: "Chocolate 50% Cacau (50g por lote - Barra/Sachê 1,01kg)",
          quantidade_receita: 50,
          unidade: "g",
          custo_receita: 2.5,
        },
      ],
    },
    {
      produto_id: "prod-mousse-maracuja",
      subtitulo_receita: "Mousse de Maracujá com Geleia Artesanal decorativa",
      rendimento_unidades: 14,
      volume_unitario_ml: 150,
      tempo_preparo_min: 40,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.45,
      preco_ifood_sugerido: 9.9,
      lucro_ifood_estimado: 3.71,
      modo_preparo:
        "Preparar a Geleia Artesanal de Maracujá (700g de polpa com sementes + 350g de açúcar + 200ml água) e aplicar nas paredes do saquinho. Bater o Mousse: 2 caixas de leite condensado (395g cada), 5 caixinhas de creme de leite (200g cada) e 600ml de suco/polpa pura de maracujá sem água (ou 6 polpas de 100g). Rende 14 a 15 saquinhos de 150ml.",
      ingredientes: [
        {
          id: "ing-mm-1",
          nome: "Leite Condensado (2 caixas de 395g)",
          quantidade_receita: 790,
          unidade: "g",
          custo_receita: 11.56,
        },
        {
          id: "ing-mm-2",
          nome: "Creme de Leite (5 caixinhas de 200g)",
          quantidade_receita: 1000,
          unidade: "g",
          custo_receita: 12.45,
        },
        {
          id: "ing-mm-3",
          nome: "Suco / Polpa Pura de Maracujá (600ml / 6 polpas 100g)",
          quantidade_receita: 600,
          unidade: "ml",
          custo_receita: 14.29,
        },
        {
          id: "ing-mm-4",
          nome: "Geleia Artesanal de Maracujá (700g polpa + 350g açúcar)",
          quantidade_receita: 1050,
          unidade: "g",
          custo_receita: 5.1,
        },
      ],
    },
    {
      produto_id: "prod-delicia-ovomaltine",
      subtitulo_receita: "Creme crocante de Ovomaltine (150ml)",
      rendimento_unidades: 9,
      volume_unitario_ml: 150,
      tempo_preparo_min: 25,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.3,
      preco_ifood_sugerido: 8.5,
      lucro_ifood_estimado: 3.67,
      modo_preparo:
        "Bater 2 caixas de leite condensado (395g cada), 1 caixinha de creme de leite (200g) e 1 medida de leite integral líquido. Incorporar 60g de Ovomaltine (achocolatado crocante) mantendo a crocância e envasar 9 saquinhos de 150ml.",
      ingredientes: [
        {
          id: "ing-ov-1",
          nome: "Leite Condensado (2 caixas de 395g)",
          quantidade_receita: 790,
          unidade: "g",
          custo_receita: 11.56,
        },
        {
          id: "ing-ov-2",
          nome: "Creme de Leite (1 caixinha 200g)",
          quantidade_receita: 200,
          unidade: "g",
          custo_receita: 2.49,
        },
        {
          id: "ing-ov-3",
          nome: "Leite Integral Líquido (1 medida)",
          quantidade_receita: 395,
          unidade: "ml",
          custo_receita: 2.72,
        },
        {
          id: "ing-ov-4",
          nome: "Achocolatado Crocante Ovomaltine (Pacote 600g - R$ 0,058/g)",
          quantidade_receita: 60,
          unidade: "g",
          custo_receita: 3.48,
        },
      ],
    },
    {
      produto_id: "prod-romeu-julieta",
      subtitulo_receita: "Creme de Queijo + Goiabada Cremosa (150ml)",
      rendimento_unidades: 10,
      volume_unitario_ml: 150,
      tempo_preparo_min: 30,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.32,
      preco_ifood_sugerido: 9.9,
      lucro_ifood_estimado: 4.64,
      modo_preparo:
        "Espalhar 15g a 20g de calda cremosa de goiabada nas paredes internas do saquinho de 150ml. Bater a base cremosa de queijo e envasar 10 unidades de 150ml.",
      ingredientes: [
        {
          id: "ing-rj-1",
          nome: "Base Láctea (Leite Condensado + Creme de Leite + Leite)",
          quantidade_receita: 1100,
          unidade: "ml",
          custo_receita: 12.8,
        },
        {
          id: "ing-rj-2",
          nome: "Creme de Queijo / Requeijão Culinário",
          quantidade_receita: 250,
          unidade: "g",
          custo_receita: 6.2,
        },
        {
          id: "ing-rj-3",
          nome: "Goiabada Cremosa para Mesclar",
          quantidade_receita: 200,
          unidade: "g",
          custo_receita: 4.0,
        },
      ],
    },
    {
      produto_id: "prod-cheesecake-frutas-vermelhas",
      subtitulo_receita: "Linha Premium c/ Casquinha e Geleia Artesanal",
      rendimento_unidades: 12,
      volume_unitario_ml: 150,
      tempo_preparo_min: 40,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.42,
      preco_ifood_sugerido: 11.9,
      lucro_ifood_estimado: 5.01,
      modo_preparo:
        "Decorar o saquinho de 150ml com a Geleia Artesanal de Morango/Frutas Vermelhas e farofa crocante/casquinha. Preencher com o creme de Cheesecake batido e congelar deitado.",
      ingredientes: [
        {
          id: "ing-cf-1",
          nome: "Base Creme Cheesecake (Condensado + Creme + Cream Cheese)",
          quantidade_receita: 1400,
          unidade: "g",
          custo_receita: 24.1,
        },
        {
          id: "ing-cf-2",
          nome: "Geleia Artesanal de Morango / Frutas Vermelhas (500g fruta + 100g açúcar)",
          quantidade_receita: 300,
          unidade: "g",
          custo_receita: 9.5,
        },
        {
          id: "ing-cf-3",
          nome: "Casquinha / Biscoito Amanteigado",
          quantidade_receita: 180,
          unidade: "g",
          custo_receita: 6.0,
        },
      ],
    },
    {
      produto_id: "prod-ninho-morango",
      subtitulo_receita:
        "Base de Leite Ninho + Geleia Artesanal de Morango (Calda)",
      rendimento_unidades: 8,
      volume_unitario_ml: 150,
      tempo_preparo_min: 35,
      custo_embalagem_un: 0.05,
      custo_operacional_un: 0.35,
      preco_ifood_sugerido: 9.9,
      lucro_ifood_estimado: 4.16,
      modo_preparo:
        "Preparar a Geleia de Morango (500g de morangos frescos ou congelados Original Food + 100g de açúcar = R$ 14,45 p/ ~10 porções, custo R$ 1,45/porção). Aplicar no saquinho de 150ml e completar com a Base de Leite Ninho.",
      ingredientes: [
        {
          id: "ing-nm-1",
          nome: "Base de Leite Ninho (2 Condensado + 1 Creme + 50g Ninho + Leite)",
          quantidade_receita: 1100,
          unidade: "ml",
          custo_receita: 10.4,
        },
        {
          id: "ing-nm-2",
          nome: "Geleia Artesanal de Morango (500g morango + 100g açúcar - R$ 1,45/porção)",
          quantidade_receita: 160,
          unidade: "g",
          custo_receita: 11.6,
        },
      ],
    },
  ];
}

function generateInitialDemoData(): DashboardDataSnapshot {
  const now = new Date();
  const fichasTecnicas = getDefaultFichasTecnicas();

  // Exact products from PDF 1 & PDF 2 (Saquinhos de 150ml)
  const produtos: Produto[] = [
    {
      id: "prod-doce-de-leite",
      empresaId: "emp-roze-gourmet",
      nome: "Doce de Leite (Itambé)",
      preco_venda: 6.5,
      preco_ifood: 8.9,
      custo_estimado: 3.1,
      ativo: true,
      created_at: new Date(now.getTime() - 95 * 86400000).toISOString(),
    },
    {
      id: "prod-ninho-nutella",
      empresaId: "emp-roze-gourmet",
      nome: "Ninho com Nutella",
      preco_venda: 7.0,
      preco_ifood: 9.5,
      custo_estimado: 3.15,
      ativo: true,
      created_at: new Date(now.getTime() - 95 * 86400000).toISOString(),
    },
    {
      id: "prod-ninho-brigadeiro",
      empresaId: "emp-roze-gourmet",
      nome: "Ninho com Brigadeiro 50%",
      preco_venda: 7.9,
      preco_ifood: 9.9,
      custo_estimado: 2.15,
      ativo: true,
      created_at: new Date(now.getTime() - 95 * 86400000).toISOString(),
    },
    {
      id: "prod-mousse-maracuja",
      empresaId: "emp-roze-gourmet",
      nome: "Mousse de Maracujá c/ Geleia",
      preco_venda: 7.5,
      preco_ifood: 9.9,
      custo_estimado: 3.6,
      ativo: true,
      created_at: new Date(now.getTime() - 90 * 86400000).toISOString(),
    },
    {
      id: "prod-delicia-ovomaltine",
      empresaId: "emp-roze-gourmet",
      nome: "Delícia de Ovomaltine",
      preco_venda: 6.0,
      preco_ifood: 8.5,
      custo_estimado: 2.6,
      ativo: true,
      created_at: new Date(now.getTime() - 90 * 86400000).toISOString(),
    },
    {
      id: "prod-romeu-julieta",
      empresaId: "emp-roze-gourmet",
      nome: "Romeu e Julieta",
      preco_venda: 7.9,
      preco_ifood: 9.9,
      custo_estimado: 2.67,
      ativo: true,
      created_at: new Date(now.getTime() - 85 * 86400000).toISOString(),
    },
    {
      id: "prod-cheesecake-frutas-vermelhas",
      empresaId: "emp-roze-gourmet",
      nome: "Cheesecake Frutas Vermelhas",
      preco_venda: 9.9,
      preco_ifood: 11.9,
      custo_estimado: 3.77,
      ativo: true,
      created_at: new Date(now.getTime() - 80 * 86400000).toISOString(),
    },
    {
      id: "prod-ninho-morango",
      empresaId: "emp-roze-gourmet",
      nome: "Ninho c/ Geleia de Morango",
      preco_venda: 7.5,
      preco_ifood: 9.9,
      custo_estimado: 3.15,
      ativo: true,
      created_at: new Date(now.getTime() - 75 * 86400000).toISOString(),
    },
  ];

  // Estoque inicial limpo dos 8 sabores reais das fichas técnicas (iniciando em 0 para controle real)
  const estoqueLotes: EstoqueLote[] = produtos.map((prod, idx) => ({
    id: `est-${idx + 1}`,
    empresaId: "emp-roze-gourmet",
    produto_id: prod.id,
    quantidade_disponivel: 0,
    updated_at: now.toISOString(),
  }));

  // Sem vendas fictícias: a Rozana e o lojista cadastram as vendas reais no Frente de Caixa (PDV)
  const vendas: Venda[] = [];
  const itensVenda: ItemVenda[] = [];

  return {
    produtos,
    vendas,
    itensVenda,
    estoqueLotes,
    fichasTecnicas,
    source: "demo_local",
    lastSyncedAt: new Date().toISOString(),
  };
}

function ensureFichasForProducts(
  produtos: Produto[],
  existingFichas?: FichaTecnicaProduto[],
  companyId?: string
): FichaTecnicaProduto[] {
  const currentId = companyId || getActiveCompanyId();
  const map = new Map<string, FichaTecnicaProduto>();

  // Apenas a empresa Matriz Roze herda as receitas oficiais de geladinhos
  if (currentId === "emp-roze-gourmet") {
    const defaults = getDefaultFichasTecnicas();
    for (const d of defaults) {
      map.set(String(d.produto_id), d);
    }
  }

  if (Array.isArray(existingFichas)) {
    for (const f of existingFichas) {
      if (f && f.produto_id) {
        map.set(String(f.produto_id), f);
      }
    }
  }

  for (const prod of produtos) {
    const prodIdStr = String(prod.id);
    if (!map.has(prodIdStr)) {
      const custoInsumo = Math.max(0.5, prod.custo_estimado - 0.35);
      const precoIfood = prod.preco_ifood || Number((prod.preco_venda * 1.35).toFixed(2));
      map.set(prodIdStr, {
        produto_id: prodIdStr,
        subtitulo_receita: `Receita Artesanal • ${prod.nome}`,
        rendimento_unidades: 10,
        volume_unitario_ml: 150,
        tempo_preparo_min: 30,
        custo_embalagem_un: 0.05,
        custo_operacional_un: 0.3,
        preco_ifood_sugerido: precoIfood,
        lucro_ifood_estimado: Number(
          (precoIfood * (1 - 0.262) - prod.custo_estimado).toFixed(2)
        ),
        modo_preparo: `Preparo artesanal e dosagem padronizada de ${prod.nome}.`,
        ingredientes: [
          {
            id: `ing-${prodIdStr}-1`,
            nome: `Ingrediente Principal / Base (${prod.nome})`,
            quantidade_receita: 1000,
            unidade: "g",
            custo_receita: Number((custoInsumo * 10 * 0.65).toFixed(2)),
          },
          {
            id: `ing-${prodIdStr}-2`,
            nome: `Embalagem / Complemento`,
            quantidade_receita: 10,
            unidade: "un",
            custo_receita: Number((custoInsumo * 10 * 0.35).toFixed(2)),
          },
        ],
      });
    }
  }

  return Array.from(map.values());
}

export function getLocalSnapshot(companyId?: string): DashboardDataSnapshot {
  const currentId = companyId || getActiveCompanyId();
  const key = getCompanyStorageKey(currentId);

  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as DashboardDataSnapshot;
      if (
        parsed &&
        Array.isArray(parsed.produtos) &&
        Array.isArray(parsed.vendas)
      ) {
        const fichas = ensureFichasForProducts(
          parsed.produtos,
          parsed.fichasTecnicas,
          currentId
        );
        return {
          ...parsed,
          fichasTecnicas: fichas,
          source: "demo_local",
          lastSyncedAt: new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.warn("Erro ao ler dados locais:", err);
  }

  // Nenhuma empresa (inclusive a matriz) recebe mais dados de exemplo automaticamente:
  // Para qualquer empresa sem dados locais (Multi-Empresa SaaS):
  // Inicia 100% LIMPA: 0 vendas, 0 produtos da Roze, 0 estoque, 0 fichas antigas!
  const cleanSnapshot: DashboardDataSnapshot = {
    produtos: [],
    vendas: [],
    itensVenda: [],
    estoqueLotes: [],
    fichasTecnicas: [],
    source: "demo_local",
    lastSyncedAt: new Date().toISOString(),
  };
  saveLocalSnapshot(cleanSnapshot, currentId);
  return cleanSnapshot;
}

export function saveLocalSnapshot(snapshot: DashboardDataSnapshot, companyId?: string): void {
  const key = getCompanyStorageKey(companyId);
  try {
    localStorage.setItem(key, JSON.stringify(snapshot));
  } catch (err) {
    console.warn("Não foi possível salvar no LocalStorage:", err);
  }
}

export function resetLocalDemoData(companyId?: string): DashboardDataSnapshot {
  const currentId = companyId || getActiveCompanyId();
  const clean: DashboardDataSnapshot = {
    produtos: [],
    vendas: [],
    itensVenda: [],
    estoqueLotes: [],
    fichasTecnicas: [],
    source: "demo_local",
    lastSyncedAt: new Date().toISOString(),
  };
  saveLocalSnapshot(clean, currentId);
  return clean;
}

/**
 * Remove qualquer venda ou item local órfão mantendo apenas a base oficial da nuvem.
 */
export function clearOrphanLocalSales(companyId?: string): void {
  try {
    const currentId = companyId || getActiveCompanyId();
    const localSnap = getLocalSnapshot(currentId);
    const cleanSnap: DashboardDataSnapshot = {
      ...localSnap,
      vendas: [],
      itensVenda: [],
      lastSyncedAt: new Date().toISOString(),
    };
    saveLocalSnapshot(cleanSnap, currentId);
  } catch (err) {
    console.warn("Erro ao limpar vendas órfãs locais:", err);
  }
}

export interface InitialProductSeed {
  nome: string;
  preco_venda: number;
  custo_estimado?: number;
  estoque_inicial?: number;
}

/**
 * Cria os produtos e receitas iniciais informados pelo cliente no questionário de onboarding,
 * garantindo que a nova empresa comece limpa e já com seus itens no PDV.
 */
export function seedCompanyInitialProducts(
  companyId: string,
  products: InitialProductSeed[],
  nicho = "Confeitaria"
): DashboardDataSnapshot {
  const currentSnap = getLocalSnapshot(companyId);
  const nowIso = new Date().toISOString();

  const newProdutos: Produto[] = [];
  const newLotes: EstoqueLote[] = [];
  const newFichas: FichaTecnicaProduto[] = [];

  products.forEach((p, idx) => {
    const nome = p.nome.trim();
    if (!nome) return;
    const prodId = `prod-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).substring(2, 5)}`;
    const precoVenda = Number(p.preco_venda) || 0;
    const custoEst = Number(p.custo_estimado) || Number((precoVenda * 0.35).toFixed(2));
    const precoIfood = Number((precoVenda * 1.35).toFixed(2));

    const prod: Produto = {
      id: prodId,
      empresaId: companyId,
      nome,
      preco_venda: precoVenda,
      preco_ifood: precoIfood,
      custo_estimado: custoEst,
      ativo: true,
      created_at: nowIso,
    };
    newProdutos.push(prod);

    newLotes.push({
      id: `est-${prodId}`,
      empresaId: companyId,
      produto_id: prodId,
      quantidade_disponivel: Number(p.estoque_inicial) || 0,
      updated_at: nowIso,
    });

    newFichas.push({
      produto_id: prodId,
      subtitulo_receita: `${nicho} • ${nome}`,
      rendimento_unidades: 1,
      volume_unitario_ml: 150,
      tempo_preparo_min: 25,
      custo_embalagem_un: 0.1,
      custo_operacional_un: 0.4,
      preco_ifood_sugerido: precoIfood,
      lucro_ifood_estimado: Number((precoIfood * (1 - 0.262) - custoEst).toFixed(2)),
      modo_preparo: `Preparo artesanal e montagem padronizada de ${nome}.`,
      ingredientes: [
        {
          id: `ing-${prodId}-1`,
          nome: `Base e Recheio Principal (${nome})`,
          quantidade_receita: 1,
          unidade: "un",
          custo_receita: Number((custoEst * 0.8).toFixed(2)),
        },
        {
          id: `ing-${prodId}-2`,
          nome: "Embalagem e Etiqueta da Marca",
          quantidade_receita: 1,
          unidade: "un",
          custo_receita: Number((custoEst * 0.2).toFixed(2)),
        },
      ],
    });
  });

  const updatedSnapshot: DashboardDataSnapshot = {
    ...currentSnap,
    produtos: [...currentSnap.produtos, ...newProdutos],
    estoqueLotes: [...currentSnap.estoqueLotes, ...newLotes],
    fichasTecnicas: [...currentSnap.fichasTecnicas, ...newFichas],
    lastSyncedAt: nowIso,
  };

  saveLocalSnapshot(updatedSnapshot, companyId);

  // Envia imediatamente os produtos iniciais da nova empresa para a nuvem Supabase
  syncPendingLocalProductsToSupabase(companyId).catch((err) => {
    console.warn("Aviso ao sincronizar produtos iniciais da nova empresa com Supabase:", err);
  });

  return updatedSnapshot;
}

function getSyncedCloudProdIdsKey(companyId: string): string {
  return `${BRAND_CONFIG.storagePrefix}_cloud_synced_prods_${companyId}_v1`;
}

export function getSyncedCloudProdIds(companyId?: string): Set<string> {
  const id = companyId || getActiveCompanyId();
  try {
    const raw = localStorage.getItem(getSyncedCloudProdIdsKey(id));
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr.map(String));
    }
  } catch {
    // ignore
  }
  return new Set();
}

export function addSyncedCloudProdIds(prodIds: string[], companyId?: string): void {
  const id = companyId || getActiveCompanyId();
  try {
    const current = getSyncedCloudProdIds(id);
    prodIds.forEach((pid) => current.add(String(pid)));
    localStorage.setItem(getSyncedCloudProdIdsKey(id), JSON.stringify(Array.from(current)));
  } catch {
    // ignore
  }
}

export function removeSyncedCloudProdId(prodId: string, companyId?: string): void {
  const id = companyId || getActiveCompanyId();
  try {
    const current = getSyncedCloudProdIds(id);
    current.delete(String(prodId));
    localStorage.setItem(getSyncedCloudProdIdsKey(id), JSON.stringify(Array.from(current)));
  } catch {
    // ignore
  }
}

/**
 * Sincroniza automaticamente vendas que foram salvas offline/localmente com o Supabase.
 * Evita qualquer divergência de faturamento e vendas entre o App Web e o App Nativo Android.
 */
export async function syncPendingLocalSalesToSupabase(companyId?: string): Promise<{
  syncedCount: number;
  discardedDuplicatesCount: number;
}> {
  if (!checkIsSupabaseConfigured() || !supabase) {
    return { syncedCount: 0, discardedDuplicatesCount: 0 };
  }

  const currentId = companyId || getActiveCompanyId();

  try {
    const raw = localStorage.getItem(getCompanyStorageKey(currentId));
    if (!raw) return { syncedCount: 0, discardedDuplicatesCount: 0 };
    const localSnap = JSON.parse(raw) as DashboardDataSnapshot;
    if (!localSnap || !Array.isArray(localSnap.vendas) || localSnap.vendas.length === 0) {
      return { syncedCount: 0, discardedDuplicatesCount: 0 };
    }

    // Busca vendas existentes no Supabase para reconciliação (com fallback caso vendas.empresa_id não exista no banco)
    let remoteQuery = supabase
      .from("vendas")
      .select("id, data_venda, valor_total, forma_pagamento, status");

    if (currentId !== "emp-roze-gourmet") {
      remoteQuery = remoteQuery.eq("empresa_id", currentId);
    }

    let { data: remoteVendas, error: fetchErr } = await remoteQuery;

    if (fetchErr) {
      const fallbackRes = await supabase
        .from("vendas")
        .select("id, data_venda, valor_total, forma_pagamento, status");
      remoteVendas = fallbackRes.data;
      fetchErr = fallbackRes.error;
    }

    if (fetchErr || !remoteVendas) {
      return { syncedCount: 0, discardedDuplicatesCount: 0 };
    }

    const remoteIds = new Set(remoteVendas.map((v) => v.id));
    const channelMap = getLocalSaleChannels(currentId);

    let syncedCount = 0;
    let discardedDuplicatesCount = 0;
    const remainingLocalVendas: Venda[] = [];
    const remainingLocalItens: ItemVenda[] = Array.isArray(localSnap.itensVenda)
      ? [...localSnap.itensVenda]
      : [];

    for (const localVenda of localSnap.vendas) {
      // 1. Já existe no Supabase pelo mesmo ID UUID?
      if (remoteIds.has(localVenda.id)) {
        continue;
      }

      // 2. Se for uma venda já salva no Supabase com ID diferente (duplicata de reentrada)
      const isDuplicate = remoteVendas.some((rv) => {
        if (
          Math.abs(Number(rv.valor_total) - Number(localVenda.valor_total)) < 0.01 &&
          rv.forma_pagamento === localVenda.forma_pagamento
        ) {
          const timeDiff = Math.abs(
            new Date(rv.data_venda).getTime() - new Date(localVenda.data_venda).getTime()
          );
          // Mesma venda dentro de janela de 2 minutos
          return timeDiff < 120000;
        }
        return false;
      });

      if (isDuplicate) {
        discardedDuplicatesCount++;
        continue;
      }

      // 3. Venda pendente legítima: envia ao Supabase
      try {
        const canal = localVenda.canal_venda || channelMap[localVenda.id] || "Balcao";
        const saleInsertData: Record<string, unknown> = {
          forma_pagamento: localVenda.forma_pagamento,
          canal_venda: canal,
          cliente_nome: localVenda.cliente_nome?.trim() || null,
          cliente_telefone: localVenda.cliente_telefone?.trim() || null,
          valor_total: Number(localVenda.valor_total),
          status: localVenda.status || "concluida",
          data_venda: localVenda.data_venda || new Date().toISOString(),
          pix_txid: localVenda.pix_txid || null,
          pix_qrcode: localVenda.pix_qrcode || null,
          pix_copia_cola: localVenda.pix_copia_cola || null,
          empresa_id: currentId,
        };

        // Se localVenda.id já for um UUID válido, preserva-o
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          localVenda.id
        );
        if (isUuid) {
          saleInsertData.id = localVenda.id;
        }

        let { data: vendaInserida, error: insertErr } = await supabase
          .from("vendas")
          .insert(saleInsertData)
          .select()
          .single();

        // Fallback caso canal_venda ou empresa_id não existam na base remota
        if (insertErr) {
          const safeData = { ...saleInsertData };
          delete safeData.canal_venda;
          delete safeData.empresa_id;
          const retry = await supabase
            .from("vendas")
            .insert(safeData)
            .select()
            .single();
          vendaInserida = retry.data;
          insertErr = retry.error;
        }

        if (!insertErr && vendaInserida) {
          setLocalSaleChannel(vendaInserida.id, canal, currentId);
          const localItens = remainingLocalItens.filter(
            (i) => i.venda_id === localVenda.id
          );
          if (localItens.length > 0) {
            const itemsToInsert = localItens.map((i) => ({
              venda_id: vendaInserida.id,
              produto_id: i.produto_id,
              quantidade: i.quantidade,
              preco_unitario: i.preco_unitario,
            }));
            await supabase.from("itens_venda").insert(itemsToInsert);
          }
          syncedCount++;
        } else {
          remainingLocalVendas.push(localVenda);
        }
      } catch {
        remainingLocalVendas.push(localVenda);
      }
    }

    // Atualiza LocalStorage removendo as vendas que já subiram
    const updatedSnapshot: DashboardDataSnapshot = {
      ...localSnap,
      vendas: remainingLocalVendas,
      itensVenda: remainingLocalItens.filter((i) =>
        remainingLocalVendas.some((v) => v.id === i.venda_id)
      ),
      lastSyncedAt: new Date().toISOString(),
    };
    saveLocalSnapshot(updatedSnapshot, currentId);

    return { syncedCount, discardedDuplicatesCount };
  } catch (err) {
    console.warn("Erro no processo de sincronização de vendas locais:", err);
    return { syncedCount: 0, discardedDuplicatesCount: 0 };
  }
}

/**
 * Auto-sincroniza produtos cadastrados localmente no navegador/app com a nuvem Supabase.
 * Isso garante que produtos criados no app (mesmo offline ou em modo fallback local)
 * sejam enviados para a tabela 'produtos', 'estoque_lotes' e 'fichas_tecnicas' no Supabase automaticamente.
 */
export async function syncPendingLocalProductsToSupabase(companyId?: string): Promise<{
  syncedProductsCount: number;
  syncedFichasCount: number;
}> {
  if (!checkIsSupabaseConfigured() || !supabase) {
    return { syncedProductsCount: 0, syncedFichasCount: 0 };
  }

  const currentId = companyId || getActiveCompanyId();

  try {
    const raw = localStorage.getItem(getCompanyStorageKey(currentId));
    if (!raw) return { syncedProductsCount: 0, syncedFichasCount: 0 };
    const localSnap = JSON.parse(raw) as DashboardDataSnapshot;
    if (!localSnap || !Array.isArray(localSnap.produtos) || localSnap.produtos.length === 0) {
      return { syncedProductsCount: 0, syncedFichasCount: 0 };
    }

    // Busca produtos existentes no Supabase para esta empresa específica
    let prodsQuery = supabase.from("produtos").select("id, nome, empresa_id");
    if (currentId === "emp-roze-gourmet") {
      prodsQuery = prodsQuery.or("empresa_id.eq.emp-roze-gourmet,empresa_id.is.null");
    } else {
      prodsQuery = prodsQuery.eq("empresa_id", currentId);
    }
    let { data: remoteProds, error: pErr } = await prodsQuery;
    if (pErr) {
      const fallbackRes = await supabase.from("produtos").select("id, nome");
      remoteProds = fallbackRes.data as any;
      pErr = fallbackRes.error;
    }
    if (pErr || !remoteProds) {
      return { syncedProductsCount: 0, syncedFichasCount: 0 };
    }

    const remoteIds = new Set(remoteProds.map((p: any) => String(p.id)));
    const syncedCloudIds = getSyncedCloudProdIds(currentId);
    const wasDemoLocal = localSnap.source === "demo_local";

    // Identifica produtos locais que não constam no Supabase:
    // Se o ID já esteve sincronizado na nuvem (syncedCloudIds.has) e não está mais em remoteIds,
    // significa que foi excluído na nuvem por outro aparelho — não devemos re-enviar!
    const pendingProducts = localSnap.produtos.filter((lp) => {
      const pid = String(lp.id);
      if (remoteIds.has(pid)) return false;
      if (syncedCloudIds.has(pid)) return false;
      return true;
    });

    let syncedProductsCount = 0;
    let syncedFichasCount = 0;

    for (const prod of pendingProducts) {
      const prodIdStr = String(prod.id);
      const prodData: Record<string, any> = {
        id: prodIdStr,
        nome: prod.nome.trim(),
        preco_venda: Number(prod.preco_venda) || 0,
        preco_ifood: Number(prod.preco_ifood) || Number((prod.preco_venda * 1.35).toFixed(2)),
        custo_estimado: Number(prod.custo_estimado) || 0,
        categoria: prod.categoria || "Confeitaria & Sobremesas",
        unidade: prod.unidade || "un",
        ativo: prod.ativo ?? true,
        empresa_id: currentId,
      };
      if (prod.gtin?.trim()) {
        prodData.gtin = prod.gtin.trim();
      }

      // 1. Tenta upsert do produto completo no Supabase
      let { error: insertErr } = await supabase.from("produtos").upsert(prodData);

      // Fallback sem colunas adicionais caso a tabela remota ainda não tenha todas as colunas
      if (insertErr) {
        console.warn("Aviso ao sincronizar produto no Supabase, tentando formato simplificado:", prod.nome, insertErr.message);
        const basicData: Record<string, any> = {
          id: prodIdStr,
          nome: prod.nome.trim(),
          preco_venda: Number(prod.preco_venda) || 0,
          ativo: prod.ativo ?? true,
        };
        const retry = await supabase.from("produtos").upsert(basicData);
        if (!retry.error) {
          insertErr = null;
        }
      }

      if (!insertErr) {
        syncedProductsCount++;
        addSyncedCloudProdIds([prodIdStr], currentId);

        // 2. Sincroniza lote de estoque inicial correspondente
        const lote = (localSnap.estoqueLotes || []).find((l) => String(l.produto_id) === prodIdStr);
        const qty = lote ? Number(lote.quantidade_disponivel) || 0 : 0;
        try {
          const loteData: Record<string, any> = {
            id: `est-${prodIdStr}`,
            produto_id: prodIdStr,
            quantidade_disponivel: qty,
            empresa_id: currentId,
            updated_at: lote?.updated_at || new Date().toISOString(),
          };
          const loteRes = await supabase.from("estoque_lotes").upsert(loteData);
          if (loteRes.error) {
            delete loteData.empresa_id;
            await supabase.from("estoque_lotes").upsert(loteData);
          }
        } catch {
          // ignore lote error
        }

        // 3. Sincroniza ficha técnica correspondente caso exista
        const ficha = (localSnap.fichasTecnicas || []).find((f) => String(f.produto_id) === prodIdStr);
        if (ficha) {
          try {
            await supabase.from("fichas_tecnicas").upsert({
              id: `ficha-${prodIdStr}`,
              produto_id: prodIdStr,
              empresa_id: currentId,
              subtitulo_receita: ficha.subtitulo_receita,
              rendimento_unidades: ficha.rendimento_unidades,
              volume_unitario_ml: ficha.volume_unitario_ml,
              tempo_preparo_min: ficha.tempo_preparo_min,
              custo_embalagem_un: ficha.custo_embalagem_un,
              custo_operacional_un: ficha.custo_operacional_un,
              preco_ifood_sugerido: ficha.preco_ifood_sugerido,
              lucro_ifood_estimado: ficha.lucro_ifood_estimado,
              modo_preparo: ficha.modo_preparo,
              ingredientes: ficha.ingredientes,
              updated_at: new Date().toISOString(),
            }, { onConflict: "id" });
            syncedFichasCount++;
          } catch {
            // ignore ficha error
          }
        }
      }
    }

    // Se o dispositivo estava operando em modo demo_local (ex: antes da correção de vendas.empresa_id),
    // garante também que lotes de estoque editados localmente (> 0) de produtos já existentes subam para o Supabase
    if (wasDemoLocal && Array.isArray(localSnap.estoqueLotes)) {
      for (const lote of localSnap.estoqueLotes) {
        const pid = String(lote.produto_id);
        if (remoteIds.has(pid) && !syncedCloudIds.has(pid) && Number(lote.quantidade_disponivel) > 0) {
          try {
            const { data: remLotes } = await supabase
              .from("estoque_lotes")
              .select("id, quantidade_disponivel")
              .eq("produto_id", pid);
            const remLote = remLotes?.[0];
            if (!remLote || Number(remLote.quantidade_disponivel) === 0) {
              const loteUpsert: Record<string, any> = {
                id: remLote?.id || `est-${pid}`,
                produto_id: pid,
                quantidade_disponivel: Number(lote.quantidade_disponivel),
                empresa_id: currentId,
                updated_at: lote.updated_at || new Date().toISOString(),
              };
              const res = await supabase.from("estoque_lotes").upsert(loteUpsert);
              if (res.error) {
                delete loteUpsert.empresa_id;
                await supabase.from("estoque_lotes").upsert(loteUpsert);
              }
            }
          } catch {
            // ignore
          }
        }
      }
    }

    if (syncedProductsCount > 0) {
      console.info(`✓ Sincronizados ${syncedProductsCount} produto(s) pendente(s) da empresa ${currentId} com a nuvem Supabase.`);
    }

    return { syncedProductsCount, syncedFichasCount };
  } catch (err) {
    console.warn("Erro ao auto-sincronizar produtos locais pendentes com Supabase:", err);
    return { syncedProductsCount: 0, syncedFichasCount: 0 };
  }
}

/**
 * Sincroniza produtos e vendas locais pendentes de TODAS as empresas cadastradas neste aparelho.
 * Garante que produtos criados em qualquer empresa neste dispositivo subam imediatamente para a nuvem.
 */
export async function syncAllCompaniesLocalProductsToSupabase(): Promise<void> {
  if (!checkIsSupabaseConfigured() || !supabase) return;
  try {
    const companies = getLocalCompanies();
    for (const comp of companies) {
      await syncPendingLocalProductsToSupabase(comp.id);
      await syncPendingLocalSalesToSupabase(comp.id);
    }
  } catch (err) {
    console.warn("Aviso ao sincronizar todas as empresas locais com Supabase:", err);
  }
}

export async function fetchDashboardData(companyId?: string): Promise<DashboardDataSnapshot> {
  const activeCompId = companyId || getActiveCompanyId();

  if (checkIsSupabaseConfigured() && supabase) {
    try {
      // Auto-sincroniza apenas vendas feitas offline antes de consultar a Fonte Única de Verdade (Supabase)
      await syncPendingLocalSalesToSupabase(activeCompId);

      // 1. Consulta Produtos filtrados estritamente pela empresa ativa
      let prodsQuery = supabase.from("produtos").select("*");
      if (activeCompId === "emp-roze-gourmet") {
        prodsQuery = prodsQuery.or("empresa_id.eq.emp-roze-gourmet,empresa_id.is.null");
      } else {
        prodsQuery = prodsQuery.eq("empresa_id", activeCompId);
      }

      let produtosRes = await prodsQuery.order("nome");
      if (produtosRes.error) {
        // Fallback caso a coluna empresa_id não exista na tabela produtos
        produtosRes = await supabase.from("produtos").select("*").order("nome");
      }

      // 2. Consulta Lotes de Estoque e Itens de Venda
      const [itensRes, estoqueRes] = await Promise.all([
        supabase.from("itens_venda").select("*"),
        supabase.from("estoque_lotes").select("*"),
      ]);

      // 3. Consulta Vendas com fallback automático caso a coluna vendas.empresa_id ainda não exista no banco (erro 42703)
      let vendasHasEmpresaIdCol = true;
      let vendasQuery = supabase.from("vendas").select("*");
      if (activeCompId === "emp-roze-gourmet") {
        vendasQuery = vendasQuery.or("empresa_id.eq.emp-roze-gourmet,empresa_id.is.null");
      } else {
        vendasQuery = vendasQuery.eq("empresa_id", activeCompId);
      }
      let vendasRes = await vendasQuery.order("data_venda", { ascending: false });
      if (vendasRes.error) {
        vendasHasEmpresaIdCol = false;
        vendasRes = await supabase
          .from("vendas")
          .select("*")
          .order("data_venda", { ascending: false });
      }

      // IMPORTANTE: Nunca descartar os produtos do Supabase se vendas/itens tiverem qualquer aviso de schema!
      if (!produtosRes.error) {
        const prods: Produto[] = (produtosRes.data || [])
          .filter((p) => {
            const pEmp = p.empresa_id || p.empresaId;
            if (activeCompId === "emp-roze-gourmet") {
              return !pEmp || pEmp === "emp-roze-gourmet";
            }
            return pEmp === activeCompId;
          })
          .map((p) => ({
            ...p,
            empresaId: p.empresa_id || p.empresaId || activeCompId,
            preco_venda: Number(p.preco_venda),
            custo_estimado: Number(p.custo_estimado),
          }));

        const localSnap = getLocalSnapshot(activeCompId);
        const channelMap = getLocalSaleChannels(activeCompId);

        // Registra todos os produtos vindos do Supabase como Fonte Única de Verdade (Cloud-First)
        // Não reinjeta produtos locais antigos para garantir 100% de paridade entre PWA, APK e Notebook
        const remoteIds = new Set(prods.map((p) => String(p.id)));
        addSyncedCloudProdIds(Array.from(remoteIds), activeCompId);

        const combinedProds = prods;
        const companyProdIds = new Set(combinedProds.map((p) => String(p.id)));

        // Mapeia e garante que todo produto da empresa tenha seu lote de estoque correspondente
        const rawRemoteLotes = (!estoqueRes.error && estoqueRes.data) ? estoqueRes.data : [];
        const loteByProdId = new Map<string, EstoqueLote>();

        for (const e of rawRemoteLotes) {
          const pid = String(e.produto_id);
          if (!companyProdIds.has(pid)) continue;
          const existing = loteByProdId.get(pid);
          if (
            !existing ||
            new Date(e.updated_at || 0).getTime() >= new Date(existing.updated_at || 0).getTime()
          ) {
            loteByProdId.set(pid, {
              ...e,
              id: String(e.id),
              produto_id: pid,
              empresaId: e.empresa_id || e.empresaId || activeCompId,
              quantidade_disponivel: Number(e.quantidade_disponivel) || 0,
            });
          }
        }

        // Garante lote 0 para qualquer produto do catálogo da nuvem que ainda não tenha registro em estoque_lotes
        const nowIso = new Date().toISOString();
        for (const prod of combinedProds) {
          const pid = String(prod.id);
          if (!loteByProdId.has(pid)) {
            loteByProdId.set(pid, {
              id: `est-${pid}`,
              empresaId: activeCompId,
              produto_id: pid,
              quantidade_disponivel: 0,
              updated_at: nowIso,
            });
          }
        }

        const combinedLotes = Array.from(loteByProdId.values());

        const rawItens: ItemVenda[] = ((!itensRes.error && itensRes.data) ? itensRes.data : []).map((i) => ({
          ...i,
          quantidade: Number(i.quantidade),
          preco_unitario: Number(i.preco_unitario),
        }));

        // Isola vendas por empresa (mesmo se a coluna vendas.empresa_id ainda não existir no Supabase)
        const rawVendas = (!vendasRes.error && vendasRes.data) ? vendasRes.data : [];
        const filteredRawVendas = rawVendas.filter((v: any) => {
          if (v.empresa_id) {
            if (activeCompId === "emp-roze-gourmet") {
              return v.empresa_id === "emp-roze-gourmet";
            }
            return v.empresa_id === activeCompId;
          }
          if (!vendasHasEmpresaIdCol) {
            const saleItens = rawItens.filter((i) => i.venda_id === v.id);
            if (saleItens.length > 0) {
              return saleItens.some((i) => companyProdIds.has(String(i.produto_id)));
            }
            if (channelMap[v.id]) return true;
            return activeCompId === "emp-roze-gourmet";
          }
          return activeCompId === "emp-roze-gourmet";
        });

        const allVendas: Venda[] = filteredRawVendas.map((v: any) => ({
          ...v,
          empresaId: v.empresa_id || v.empresaId || activeCompId,
          canal_venda: v.canal_venda || channelMap[v.id] || "Balcao",
          tipo_entrega: v.tipo_entrega || "NA_ESTACAO",
          plataforma_delivery: v.plataforma_delivery || undefined,
          endereco_entrega: v.endereco_entrega || undefined,
          linha_rota: v.linha_rota || undefined,
          valor_total: Number(v.valor_total),
        }));

        const validVendaIds = new Set(allVendas.map((v) => v.id));
        const allItens = rawItens.filter((i) => validVendaIds.has(i.venda_id));

        // Consulta fichas técnicas na nuvem (Fonte Única de Verdade)
        let remoteFichas: FichaTecnicaProduto[] = [];
        let fichasLoadedFromCloud = false;
        try {
          let fQuery = supabase.from("fichas_tecnicas").select("*");
          if (activeCompId === "emp-roze-gourmet") {
            fQuery = fQuery.or("empresa_id.eq.emp-roze-gourmet,empresa_id.is.null");
          } else {
            fQuery = fQuery.eq("empresa_id", activeCompId);
          }
          const { data: fData, error: fErr } = await fQuery;
          if (!fErr && Array.isArray(fData)) {
            fichasLoadedFromCloud = true;
            remoteFichas = fData.map((f: any) => {
              let parsedIngredientes = f.ingredientes;
              if (typeof parsedIngredientes === "string") {
                try {
                  parsedIngredientes = JSON.parse(parsedIngredientes);
                } catch {
                  parsedIngredientes = [];
                }
              }
              return {
                produto_id: String(f.produto_id),
                subtitulo_receita: f.subtitulo_receita,
                // Preserva exatamente os valores do banco (inclusive 0) e só usa padrão se ausente/inválido
                rendimento_unidades: numOr(f.rendimento_unidades, 10),
                volume_unitario_ml: numOr(f.volume_unitario_ml, 150),
                tempo_preparo_min: numOr(f.tempo_preparo_min, 30),
                custo_embalagem_un: numOr(f.custo_embalagem_un, 0.1),
                custo_operacional_un: numOr(f.custo_operacional_un, 0.35),
                preco_ifood_sugerido: numOr(f.preco_ifood_sugerido, 0),
                lucro_ifood_estimado: numOr(f.lucro_ifood_estimado, 0),
                modo_preparo: f.modo_preparo || "",
                ingredientes: Array.isArray(parsedIngredientes) ? parsedIngredientes : [],
              };
            });
          }
        } catch {
          // Se a tabela ainda não foi criada no Supabase, continua normalmente com fallback local
        }

        const mergedFichas = fichasLoadedFromCloud
          ? remoteFichas.filter((rf) => companyProdIds.has(String(rf.produto_id)))
          : [...(localSnap.fichasTecnicas || [])].filter((lf) =>
              companyProdIds.has(String(lf.produto_id))
            );

        const freshSnapshot: DashboardDataSnapshot = {
          produtos: combinedProds,
          vendas: allVendas,
          itensVenda: allItens,
          estoqueLotes: combinedLotes,
          fichasTecnicas: ensureFichasForProducts(
            combinedProds,
            mergedFichas,
            activeCompId
          ),
          source: "supabase",
          lastSyncedAt: new Date().toISOString(),
        };

        // Mantém o LocalStorage espelhado com os dados oficiais da Nuvem
        saveLocalSnapshot(freshSnapshot, activeCompId);
        return freshSnapshot;
      }
    } catch (err) {
      console.warn("Erro de conexão Supabase, ativando modo local:", err);
    }
  }

  return getLocalSnapshot(activeCompId);
}

export interface NewSalePayload {
  empresaId?: string;
  forma_pagamento: PaymentMethod;
  canal_venda?: CanalVenda;
  tipo_entrega?: "NA_ESTACAO" | "DELIVERY";
  plataforma_delivery?: string;
  endereco_entrega?: string;
  linha_rota?: string;
  cliente_nome?: string;
  cliente_telefone?: string;
  status?: "concluida" | "pendente" | "cancelada";
  pix_txid?: string;
  pix_qrcode?: string;
  pix_copia_cola?: string;
  venda_id?: string;
  data_venda?: string;
  taxa_entrega?: number;
  resgatar_viagem_gratis?: boolean;
  itens: Array<{
    produto_id: string;
    quantidade: number;
    preco_unitario?: number;
  }>;
}

export async function createNewSale(
  payload: NewSalePayload,
  companyId?: string
): Promise<DashboardDataSnapshot> {
  const currentId = companyId || payload.empresaId || getActiveCompanyId();
  const current = await fetchDashboardData(currentId);
  const currentCompany = getLocalCompanies().find((c) => c.id === currentId) || getActiveCompany();
  const permitirEstoqueNegativo = currentCompany.permitirEstoqueNegativo ?? false;

  const productMap = new Map(current.produtos.map((p) => [p.id, p]));

  let valorTotal = 0;
  const preparedItems = payload.itens
    .filter((i) => i.quantidade > 0 && productMap.has(i.produto_id))
    .map((item) => {
      const prod = productMap.get(item.produto_id)!;
      const unitPrice =
        typeof item.preco_unitario === "number" && item.preco_unitario >= 0
          ? item.preco_unitario
          : prod.preco_venda;
      const subtotal = Number((unitPrice * item.quantidade).toFixed(2));
      valorTotal = Number((valorTotal + subtotal).toFixed(2));
      return {
        produto_id: prod.id,
        quantidade: item.quantidade,
        preco_unitario: unitPrice,
      };
    });

  if (preparedItems.length === 0) {
    throw new Error("Não é possível finalizar venda com carrinho vazio. Selecione pelo menos 1 produto.");
  }

  // Inclui taxa de entrega no valor total da venda quando informada (ex.: pedido online delivery)
  if (typeof payload.taxa_entrega === "number" && payload.taxa_entrega > 0) {
    valorTotal = Number((valorTotal + payload.taxa_entrega).toFixed(2));
  }

  // Agrupa quantidades totais por produto (caso haja item pago + unidade cortesia do mesmo sabor)
  const qtyByProduct = new Map<string, number>();
  preparedItems.forEach((item) => {
    qtyByProduct.set(item.produto_id, (qtyByProduct.get(item.produto_id) || 0) + item.quantidade);
  });

  // Validação Estrita de Estoque: Bloqueia se <= 0 a menos que a empresa permita estoque negativo
  if (!permitirEstoqueNegativo) {
    for (const [produtoId, totalQtd] of qtyByProduct.entries()) {
      const prod = productMap.get(produtoId)!;
      const lote = current.estoqueLotes.find((e) => e.produto_id === produtoId);
      const estoqueDisponivel = lote ? lote.quantidade_disponivel : 0;

      if (estoqueDisponivel <= 0) {
        throw new Error(
          `Venda bloqueada: O produto "${prod.nome}" está ESGOTADO (0 un no estoque). Não é permitido vender sem estoque disponível.`
        );
      }
      if (totalQtd > estoqueDisponivel) {
        throw new Error(
          `Venda bloqueada: Estoque insuficiente para "${prod.nome}". Restam apenas ${estoqueDisponivel} un no estoque, mas foi solicitada a venda de ${totalQtd} un.`
        );
      }
    }
  }

  const saleStatus = payload.status || "concluida";
  const saleDateIso = payload.data_venda || new Date().toISOString();

  if (current.source === "supabase" && supabase) {
    const saleInsertData: Record<string, unknown> = {
      empresa_id: currentId,
      data_venda: saleDateIso,
      forma_pagamento: payload.forma_pagamento,
      canal_venda: payload.canal_venda || "Balcao",
      tipo_entrega: payload.tipo_entrega || "NA_ESTACAO",
      plataforma_delivery: payload.plataforma_delivery || null,
      endereco_entrega: payload.endereco_entrega?.trim() || null,
      linha_rota: payload.linha_rota || null,
      cliente_nome: payload.cliente_nome?.trim() || null,
      cliente_telefone: payload.cliente_telefone?.trim() || null,
      valor_total: valorTotal,
      status: saleStatus,
      pix_txid: payload.pix_txid || null,
      pix_qrcode: payload.pix_qrcode || null,
      pix_copia_cola: payload.pix_copia_cola || null,
    };
    if (payload.venda_id && !payload.venda_id.startsWith("venda-temp")) {
      saleInsertData.id = payload.venda_id;
    }

    let { data: vendaInserida, error: vendaErr } = await supabase
      .from("vendas")
      .insert(saleInsertData)
      .select()
      .single();

    // Se as novas colunas ou canal_venda / empresa_id ainda não existirem no banco remoto (PGRST204), retenta sem elas
    if (
      vendaErr &&
      (vendaErr.code === "PGRST204" ||
        vendaErr.message?.toLowerCase().includes("canal_venda") ||
        vendaErr.message?.toLowerCase().includes("empresa_id") ||
        vendaErr.message?.toLowerCase().includes("tipo_entrega") ||
        vendaErr.message?.toLowerCase().includes("plataforma_delivery") ||
        vendaErr.message?.toLowerCase().includes("endereco_entrega") ||
        vendaErr.message?.toLowerCase().includes("linha_rota"))
    ) {
      console.warn(
        "Ajustando payload de venda para compatibilidade com o schema remoto do Supabase."
      );
      const safeData = { ...saleInsertData };
      const errMsgLower = (vendaErr.message || "").toLowerCase();
      // Fallback SELETIVO: remove apenas a(s) coluna(s) que realmente faltam no schema remoto,
      // preservando canal_venda, tipo_entrega, plataforma_delivery, endereco_entrega e linha_rota!
      const optionalCols = [
        "empresa_id",
        "canal_venda",
        "tipo_entrega",
        "plataforma_delivery",
        "endereco_entrega",
        "linha_rota",
      ];
      let removedSpecific = false;
      for (const col of optionalCols) {
        if (errMsgLower.includes(col)) {
          delete safeData[col];
          removedSpecific = true;
        }
      }
      if (!removedSpecific) {
        delete safeData.empresa_id;
      }
      const retry = await supabase
        .from("vendas")
        .insert(safeData)
        .select()
        .single();
      vendaInserida = retry.data;
      vendaErr = retry.error;
    }

    if (!vendaErr && vendaInserida) {
      // Registra o canal de venda mapeado localmente
      if (payload.canal_venda) {
        setLocalSaleChannel(vendaInserida.id, payload.canal_venda, currentId);
      }

      const itemsToInsert = preparedItems.map((i) => ({
        venda_id: vendaInserida.id,
        produto_id: i.produto_id,
        quantidade: i.quantidade,
        preco_unitario: i.preco_unitario,
      }));
      const { error: itemsErr } = await supabase.from("itens_venda").insert(itemsToInsert);
      if (itemsErr) {
        console.error("Erro ao gravar itens_venda no Supabase:", itemsErr.message);
      }

      // Salva / atualiza histórico do cliente no CRM com escopo restrito à empresa atual
      if (saleStatus === "concluida" && (payload.cliente_nome || payload.cliente_telefone)) {
        const paidItemsForStamps = preparedItems.filter((i) => i.preco_unitario > 0);
        const updatedCust = saveOrUpdateCustomer({
          empresaId: currentId,
          nome: payload.cliente_nome,
          telefone: payload.cliente_telefone,
          endereco: payload.endereco_entrega?.trim(),
          valorCompra: valorTotal,
          resgatarViagemGratis: Boolean(payload.resgatar_viagem_gratis),
          itens: paidItemsForStamps.map((i) => ({
            produto_nome: productMap.get(i.produto_id)?.nome || "Produto",
            quantidade: i.quantidade,
          })),
        });
        if (updatedCust) {
          await saveCustomerToSupabase(updatedCust).catch((err) => {
            console.warn("Falha ao aguardar sync do Passaporte na nuvem:", err);
          });
        }
      }

      // Apenas baixa estoque se a venda estiver concluída imediatamente (inclui unidades cortesia!)
      if (saleStatus === "concluida") {
        for (const [produtoId, totalQtd] of qtyByProduct.entries()) {
          const lote = current.estoqueLotes.find(
            (e) => e.produto_id === produtoId
          );
          const novaQtd = permitirEstoqueNegativo
            ? (lote?.quantidade_disponivel ?? 0) - totalQtd
            : Math.max(0, (lote?.quantidade_disponivel ?? 0) - totalQtd);
          const nowStockIso = new Date().toISOString();
          const canonLoteData: Record<string, any> = {
            id: lote?.id || `est-${produtoId}`,
            produto_id: produtoId,
            empresa_id: currentId,
            quantidade_disponivel: novaQtd,
            updated_at: nowStockIso,
          };
          const upLote = await supabase.from("estoque_lotes").upsert(canonLoteData);
          if (upLote.error) {
            delete canonLoteData.empresa_id;
            await supabase.from("estoque_lotes").upsert(canonLoteData);
          }
          // Mantém todas as linhas desse produto sincronizadas para nunca divergir com a vitrine
          await supabase
            .from("estoque_lotes")
            .update({
              quantidade_disponivel: novaQtd,
              updated_at: nowStockIso,
            })
            .eq("produto_id", produtoId);
        }
      }

      return fetchDashboardData(currentId);
    } else if (vendaErr) {
      console.error("Erro crítico ao gravar venda no Supabase:", vendaErr);
    }
  }

  const newVendaId = payload.venda_id || `venda-${Date.now()}`;
  const nowIso = new Date().toISOString();

  const novaVenda: Venda = {
    id: newVendaId,
    empresaId: currentId,
    cliente_nome: payload.cliente_nome?.trim() || undefined,
    cliente_telefone: payload.cliente_telefone?.trim() || undefined,
    canal_venda: payload.canal_venda || "Balcao",
    tipo_entrega: payload.tipo_entrega || "NA_ESTACAO",
    plataforma_delivery: payload.plataforma_delivery,
    endereco_entrega: payload.endereco_entrega?.trim() || undefined,
    linha_rota: payload.linha_rota,
    data_venda: saleDateIso,
    forma_pagamento: payload.forma_pagamento,
    valor_total: valorTotal,
    status: saleStatus,
    pix_txid: payload.pix_txid,
    pix_qrcode: payload.pix_qrcode,
    pix_copia_cola: payload.pix_copia_cola,
  };

  // Salva / atualiza histórico do cliente no CRM local da empresa ativa
  if (saleStatus === "concluida" && (payload.cliente_nome || payload.cliente_telefone)) {
    const paidItemsForStamps = preparedItems.filter((i) => i.preco_unitario > 0);
    const updatedCust = saveOrUpdateCustomer({
      empresaId: currentId,
      nome: payload.cliente_nome,
      telefone: payload.cliente_telefone,
      endereco: payload.endereco_entrega?.trim(),
      valorCompra: valorTotal,
      resgatarViagemGratis: Boolean(payload.resgatar_viagem_gratis),
      itens: paidItemsForStamps.map((i) => ({
        produto_nome: productMap.get(i.produto_id)?.nome || "Produto",
        quantidade: i.quantidade,
      })),
    });
    if (updatedCust) {
      novaVenda.selos_fidelidade = updatedCust.selos_atuais;
      novaVenda.recompensas_fidelidade = updatedCust.recompensas_disponiveis;
      // Garante persistência imediata do Passaporte na nuvem antes de concluir a venda
      try {
        await saveCustomerToSupabase(updatedCust);
      } catch (err) {
        console.warn("Falha ao aguardar sync do Passaporte na nuvem:", err);
      }
    }
  }

  const novosItens: ItemVenda[] = preparedItems.map((i, idx) => ({
    id: `item-${Date.now()}-${idx}`,
    venda_id: newVendaId,
    produto_id: i.produto_id,
    quantidade: i.quantidade,
    preco_unitario: i.preco_unitario,
  }));

  // Apenas baixa estoque se a venda estiver concluída (usa qtyByProduct para somar pago + cortesia)
  const estoqueAtualizado =
    saleStatus === "concluida"
      ? current.estoqueLotes.map((lote) => {
          const totalQtd = qtyByProduct.get(lote.produto_id) || 0;
          if (!totalQtd) return lote;
          const novaQtd = permitirEstoqueNegativo
            ? lote.quantidade_disponivel - totalQtd
            : Math.max(0, lote.quantidade_disponivel - totalQtd);
          return {
            ...lote,
            quantidade_disponivel: novaQtd,
            updated_at: nowIso,
          };
        })
      : current.estoqueLotes;

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    vendas: [novaVenda, ...current.vendas],
    itensVenda: [...novosItens, ...current.itensVenda],
    estoqueLotes: estoqueAtualizado,
    lastSyncedAt: nowIso,
  };

  saveLocalSnapshot(updatedSnapshot, currentId);
  return updatedSnapshot;
}

/**
 * Conclui uma venda pendente (ex: após confirmação de webhook do Pix)
 * e realiza a dedução correspondente no estoque de produtos
 */
export async function completePendingSale(
  vendaIdOrTxId: string
): Promise<DashboardDataSnapshot> {
  const current = await fetchDashboardData();
  const nowIso = new Date().toISOString();
  const targetSale = current.vendas.find(
    (v) => v.id === vendaIdOrTxId || v.pix_txid === vendaIdOrTxId
  );

  if (current.source === "supabase" && supabase && targetSale) {
    if (targetSale.status === "concluida") return current;

    await supabase
      .from("vendas")
      .update({ status: "concluida" })
      .eq("id", targetSale.id);

    // Baixa estoque dos itens desta venda reaberta
    const itensDaVenda = current.itensVenda.filter((i) => i.venda_id === targetSale.id);
    const qtyByProd = new Map<string, number>();
    itensDaVenda.forEach((it) => {
      qtyByProd.set(it.produto_id, (qtyByProd.get(it.produto_id) || 0) + (Number(it.quantidade) || 0));
    });

    for (const [produtoId, totalQtd] of qtyByProd.entries()) {
      const lote = current.estoqueLotes.find((e) => e.produto_id === produtoId);
      const novaQtd = Math.max(0, (lote?.quantidade_disponivel ?? 0) - totalQtd);
      await supabase
        .from("estoque_lotes")
        .update({
          quantidade_disponivel: novaQtd,
          updated_at: nowIso,
        })
        .eq("produto_id", produtoId);
    }

    // Carimba o Passaporte após confirmação do pagamento pendente
    if (targetSale.cliente_telefone || targetSale.cliente_nome) {
      const productMap = new Map(current.produtos.map((p) => [p.id, p]));
      const paidItems = itensDaVenda.filter((i) => Number(i.preco_unitario) > 0);
      const updatedCust = saveOrUpdateCustomer({
        empresaId: targetSale.empresaId || getActiveCompanyId(),
        nome: targetSale.cliente_nome,
        telefone: targetSale.cliente_telefone,
        endereco: targetSale.endereco_entrega,
        valorCompra: targetSale.valor_total,
        itens: paidItems.map((i) => ({
          produto_nome: productMap.get(i.produto_id)?.nome || "Produto",
          quantidade: i.quantidade,
        })),
      });
      if (updatedCust) {
        await saveCustomerToSupabase(updatedCust).catch(() => {});
      }
    }

    return fetchDashboardData();
  }

  // Fallback local
  const vendaIndex = current.vendas.findIndex(
    (v) => v.id === vendaIdOrTxId || v.pix_txid === vendaIdOrTxId
  );
  if (vendaIndex === -1) return current;

  const venda = current.vendas[vendaIndex];
  if (venda.status === "concluida") return current;

  const updatedVendas = [...current.vendas];
  updatedVendas[vendaIndex] = {
    ...venda,
    status: "concluida",
  };

  const itensDaVenda = current.itensVenda.filter((i) => i.venda_id === venda.id);

  const estoqueAtualizado = current.estoqueLotes.map((lote) => {
    const item = itensDaVenda.find((i) => i.produto_id === lote.produto_id);
    if (!item) return lote;
    return {
      ...lote,
      quantidade_disponivel: Math.max(0, lote.quantidade_disponivel - item.quantidade),
      updated_at: nowIso,
    };
  });

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    vendas: updatedVendas,
    estoqueLotes: estoqueAtualizado,
    lastSyncedAt: nowIso,
  };

  // Carimba o Passaporte somente após a confirmação do pagamento pendente
  if (venda.cliente_telefone || venda.cliente_nome) {
    const productMap = new Map(current.produtos.map((p) => [p.id, p]));
    const updatedCust = saveOrUpdateCustomer({
      empresaId: venda.empresaId || getActiveCompanyId(),
      nome: venda.cliente_nome,
      telefone: venda.cliente_telefone,
      endereco: venda.endereco_entrega,
      valorCompra: venda.valor_total,
      itens: itensDaVenda.map((i) => ({
        produto_nome: productMap.get(i.produto_id)?.nome || "Produto",
        quantidade: i.quantidade,
      })),
    });
    if (updatedCust) {
      await saveCustomerToSupabase(updatedCust).catch(() => {});
    }
  }

  saveLocalSnapshot(updatedSnapshot);
  return updatedSnapshot;
}

/**
 * Realiza o cancelamento ou estorno de uma venda
 * 1. Remove a venda do faturamento e das receitas (status muda para 'cancelada')
 * 2. Mantém o registro histórico permanente com motivo e data
 * 3. Se solicitado, estorna a baixa de estoque, devolvendo as unidades físicas ao freezer
 */
export async function cancelOrRefundSale(
  vendaId: string,
  motivo: string,
  devolverAoEstoque: boolean
): Promise<DashboardDataSnapshot> {
  const current = await fetchDashboardData();
  const nowIso = new Date().toISOString();
  const vendaAlvo = current.vendas.find((v) => v.id === vendaId);

  // Guarda de idempotência: impede re-cancelar venda já cancelada (evita inflar estoque ou estornar selos 2x)
  if (vendaAlvo?.status === "cancelada") {
    return current;
  }

  const eraConcluidaAlvo = vendaAlvo?.status === "concluida";
  const itensAlvo = current.itensVenda.filter((i) => i.venda_id === vendaId);
  const qtdGeladinhosPagosEstorno = itensAlvo
    .filter((i) => Number(i.preco_unitario) > 0)
    .reduce((acc, i) => acc + (Number(i.quantidade) || 0), 0);
  const tinhaCortesiaResgatada = itensAlvo.some((i) => Number(i.preco_unitario) === 0);

  if (current.source === "supabase" && supabase) {
    // Usa o nome real das colunas no Supabase (cancelada_em + motivo_cancelamento)
    const { error: fullCancelErr } = await supabase
      .from("vendas")
      .update({
        status: "cancelada",
        motivo_cancelamento: motivo,
        cancelada_em: nowIso,
      })
      .eq("id", vendaId);

    if (fullCancelErr) {
      console.warn(
        "Fallback de cancelamento no Supabase (gravando apenas status='cancelada'):",
        fullCancelErr.message
      );
      await supabase
        .from("vendas")
        .update({ status: "cancelada" })
        .eq("id", vendaId);
    }

    // Só devolve ao estoque se a venda estava concluída (vendas pendentes nunca baixaram estoque)
    if (devolverAoEstoque && eraConcluidaAlvo) {
      const { data: itens } = await supabase
        .from("itens_venda")
        .select("produto_id, quantidade")
        .eq("venda_id", vendaId);

      if (itens) {
        const devolverPorProduto = new Map<string, number>();
        for (const item of itens) {
          devolverPorProduto.set(
            item.produto_id,
            (devolverPorProduto.get(item.produto_id) || 0) + (Number(item.quantidade) || 0)
          );
        }
        for (const [produtoId, qtdDevolver] of devolverPorProduto.entries()) {
          const lote = current.estoqueLotes.find((e) => e.produto_id === produtoId);
          const novaQtd = (lote?.quantidade_disponivel ?? 0) + qtdDevolver;
          await supabase
            .from("estoque_lotes")
            .update({
              quantidade_disponivel: novaQtd,
              updated_at: nowIso,
            })
            .eq("produto_id", produtoId);
        }
      }
    }

    // Estorna automaticamente os selos pagos (e devolve cortesia se havia resgate) no Passaporte
    if (eraConcluidaAlvo && vendaAlvo && (vendaAlvo.cliente_telefone || vendaAlvo.cliente_nome)) {
      await revertCustomerSaleStamp({
        empresaId: vendaAlvo.empresaId || getActiveCompanyId(),
        nome: vendaAlvo.cliente_nome,
        telefone: vendaAlvo.cliente_telefone,
        valorCompra: vendaAlvo.valor_total,
        quantidadeGeladinhos: qtdGeladinhosPagosEstorno,
        restaurarCortesia: tinhaCortesiaResgatada,
      });
    }

    return fetchDashboardData();
  }

  const vendaIndex = current.vendas.findIndex((v) => v.id === vendaId);
  if (vendaIndex === -1) return current;

  const venda = current.vendas[vendaIndex];
  const eraConcluida = venda.status === "concluida";

  const updatedVendas = [...current.vendas];
  updatedVendas[vendaIndex] = {
    ...venda,
    status: "cancelada",
    motivo_cancelamento: motivo,
    data_cancelamento: nowIso,
    estornou_estoque: devolverAoEstoque,
  };

  let estoqueAtualizado = current.estoqueLotes;
  if (devolverAoEstoque && eraConcluida) {
    const itensDaVenda = current.itensVenda.filter((i) => i.venda_id === venda.id);
    estoqueAtualizado = current.estoqueLotes.map((lote) => {
      const item = itensDaVenda.find((i) => i.produto_id === lote.produto_id);
      if (!item) return lote;
      return {
        ...lote,
        quantidade_disponivel: lote.quantidade_disponivel + item.quantidade,
        updated_at: nowIso,
      };
    });
  }

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    vendas: updatedVendas,
    estoqueLotes: estoqueAtualizado,
    lastSyncedAt: nowIso,
  };

  // Estorna automaticamente os selos do Passaporte quando a venda concluída é cancelada/estornada
  if (eraConcluida && (venda.cliente_telefone || venda.cliente_nome)) {
    const itensCancelados = current.itensVenda.filter((i) => i.venda_id === venda.id);
    const qtdEstorno = itensCancelados.reduce((acc, i) => acc + (Number(i.quantidade) || 0), 0);
    await revertCustomerSaleStamp({
      empresaId: venda.empresaId || getActiveCompanyId(),
      nome: venda.cliente_nome,
      telefone: venda.cliente_telefone,
      valorCompra: venda.valor_total,
      quantidadeGeladinhos: qtdEstorno || 1,
    });
  }

  saveLocalSnapshot(updatedSnapshot);
  return updatedSnapshot;
}

export async function updateProductStock(
  produtoId: string,
  novaQuantidade: number,
  auditInfo?: {
    adminNome?: string;
    motivo?: string;
    observacoes?: string;
  },
  companyId?: string
): Promise<DashboardDataSnapshot> {
  const currentCompId = companyId || getActiveCompanyId();
  const qtdSegura = Math.max(0, Math.round(novaQuantidade));
  const current = await fetchDashboardData(currentCompId);
  const nowIso = new Date().toISOString();

  // Auditoria de estoque
  const prod = current.produtos.find((p) => p.id === produtoId);
  const existingLote = current.estoqueLotes.find(
    (e) => e.produto_id === produtoId
  );
  const anterior = existingLote ? existingLote.quantidade_disponivel : 0;
  const diferenca = qtdSegura - anterior;

  if (diferenca !== 0 && prod) {
    addAuditLog({
      admin_responsavel: auditInfo?.adminNome || "Administrador",
      tipo_item: "geladinho_pronto",
      item_id: prod.id,
      item_nome: prod.nome,
      unidade_medida: "un",
      quantidade_anterior: anterior,
      quantidade_nova: qtdSegura,
      diferenca,
      motivo_ajuste:
        auditInfo?.motivo ||
        (diferenca > 0
          ? "Reposição de Lote / Produção"
          : "Ajuste / Baixa Manual"),
      observacoes: auditInfo?.observacoes,
    });
  }

  let found = false;
  const novosLotes = current.estoqueLotes.map((lote) => {
    if (lote.produto_id === produtoId) {
      found = true;
      return {
        ...lote,
        quantidade_disponivel: qtdSegura,
        updated_at: nowIso,
      };
    }
    return lote;
  });

  if (!found) {
    novosLotes.push({
      id: `est-${produtoId}`,
      empresaId: currentCompId,
      produto_id: produtoId,
      quantidade_disponivel: qtdSegura,
      updated_at: nowIso,
    });
  }

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    estoqueLotes: novosLotes,
    lastSyncedAt: nowIso,
  };

  saveLocalSnapshot(updatedSnapshot, currentCompId);

  if (checkIsSupabaseConfigured() && supabase) {
    try {
      const targetLoteId = existingLote?.id || `est-${produtoId}`;
      const loteData: Record<string, any> = {
        id: targetLoteId,
        produto_id: produtoId,
        quantidade_disponivel: qtdSegura,
        empresa_id: currentCompId,
        updated_at: nowIso,
      };
      const upRes = await supabase.from("estoque_lotes").upsert(loteData);
      if (upRes.error) {
        delete loteData.empresa_id;
        await supabase.from("estoque_lotes").upsert(loteData);
      }
      // Atualiza também por produto_id caso haja outro ID de lote preexistente no banco
      await supabase
        .from("estoque_lotes")
        .update({
          quantidade_disponivel: qtdSegura,
          updated_at: nowIso,
        })
        .eq("produto_id", produtoId);

      return fetchDashboardData(currentCompId);
    } catch (err) {
      console.warn("Aviso ao atualizar estoque no Supabase:", err);
    }
  }

  return updatedSnapshot;
}

export interface NewProductPayload {
  nome: string;
  preco_venda: number;
  custo_estimado?: number;
  estoque_inicial?: number;
  gtin?: string;
  unidade?: string;
  categoria?: string;
  rendimento_unidades?: number;
  volume_unitario_ml?: number;
  goToRecipe?: boolean;
}

export async function createNewProduct(
  payload: NewProductPayload,
  companyId?: string
): Promise<{ snapshot: DashboardDataSnapshot; newProduct: Produto }> {
  const currentCompId = companyId || getActiveCompanyId();
  const current = await fetchDashboardData(currentCompId);
  const nowIso = new Date().toISOString();

  let novoProdId = `prod-${Date.now()}`;
  const precoVenda = Number(payload.preco_venda) || 8.5;
  const custoEstimado = Number(payload.custo_estimado ?? 3.2);
  const estoqueInicial = Math.max(0, Math.round(payload.estoque_inicial ?? 10));

  if (checkIsSupabaseConfigured() && supabase) {
    try {
      const prodInsertData: any = {
        id: novoProdId,
        nome: payload.nome.trim(),
        preco_venda: precoVenda,
        preco_ifood: Number((precoVenda * 1.35).toFixed(2)),
        custo_estimado: custoEstimado,
        categoria: payload.categoria?.trim() || "Confeitaria & Sobremesas",
        unidade: payload.unidade?.trim() || "un",
        ativo: true,
        empresa_id: currentCompId,
      };
      if (payload.gtin?.trim()) {
        prodInsertData.gtin = payload.gtin.trim();
      }

      let { data: prodInserido, error: insertError } = await supabase
        .from("produtos")
        .upsert(prodInsertData)
        .select()
        .single();

      if (insertError) {
        console.warn("Aviso ao tentar salvar produto completo no Supabase, tentando fallback simplificado:", insertError.message);
        const basicData: any = {
          id: novoProdId,
          nome: payload.nome.trim(),
          preco_venda: precoVenda,
          ativo: true,
        };
        const retry = await supabase
          .from("produtos")
          .upsert(basicData)
          .select()
          .single();
        if (!retry.error && retry.data) {
          prodInserido = retry.data;
          insertError = null;
        }
      }

      if (!insertError && prodInserido) {
        novoProdId = String(prodInserido.id);
        addSyncedCloudProdIds([novoProdId], currentCompId);

        const loteInsertData: any = {
          id: `est-${novoProdId}`,
          produto_id: novoProdId,
          quantidade_disponivel: estoqueInicial,
          empresa_id: currentCompId,
          updated_at: nowIso,
        };
        const loteRes = await supabase.from("estoque_lotes").upsert(loteInsertData);
        if (loteRes.error) {
          delete loteInsertData.empresa_id;
          try {
            await supabase.from("estoque_lotes").upsert(loteInsertData);
          } catch {
            // ignore
          }
        }
      }
    } catch (err) {
      console.warn("Aviso ao tentar salvar produto no Supabase (salvando localmente):", err);
    }
  }

  const novoProduto: Produto = {
    id: novoProdId,
    empresaId: currentCompId,
    nome: payload.nome.trim(),
    preco_venda: precoVenda,
    preco_ifood: Number((precoVenda * 1.35).toFixed(2)),
    custo_estimado: custoEstimado,
    gtin: payload.gtin?.trim() || undefined,
    categoria: payload.categoria?.trim() || "Confeitaria & Sobremesas",
    unidade: payload.unidade?.trim() || "un",
    ativo: true,
    created_at: nowIso,
  };

  const novoLote: EstoqueLote = {
    id: `est-${novoProdId}`,
    empresaId: currentCompId,
    produto_id: novoProdId,
    quantidade_disponivel: estoqueInicial,
    updated_at: nowIso,
  };

  const rendimento = payload.rendimento_unidades || 10;
  const volume = payload.volume_unitario_ml || 150;

  // Gera ficha técnica estruturada com insumos base configuráveis para edição imediata
  const novaFicha: FichaTecnicaProduto = {
    produto_id: novoProdId,
    subtitulo_receita: `Receita & Ficha Técnica - ${novoProduto.nome}`,
    rendimento_unidades: rendimento,
    volume_unitario_ml: volume,
    tempo_preparo_min: 30,
    custo_embalagem_un: 0.1,
    custo_operacional_un: 0.35,
    preco_ifood_sugerido: Number((precoVenda * 1.35).toFixed(2)),
    lucro_ifood_estimado: Number(
      (precoVenda * 1.35 * (1 - 0.262) - custoEstimado).toFixed(2)
    ),
    modo_preparo: `Preparo artesanal e padronizado de ${novoProduto.nome}. Pesar todos os ingredientes com precisão e homogeneizar antes de embalar e resfriar.`,
    ingredientes: [
      {
        id: `ing-${Date.now()}-1`,
        nome: "Ingrediente Base Principal (ex: Leite / Farinha / Base)",
        quantidade_receita: 1000,
        unidade: "g",
        custo_receita: Number(((custoEstimado * 0.6) * rendimento).toFixed(2)),
      },
      {
        id: `ing-${Date.now()}-2`,
        nome: "Ingrediente Recheio / Saborizante Especial",
        quantidade_receita: 395,
        unidade: "g",
        custo_receita: Number(((custoEstimado * 0.4) * rendimento).toFixed(2)),
      },
    ],
  };

  const updatedFichas = [
    ...(current.fichasTecnicas || []).filter((f) => f.produto_id !== novoProdId),
    novaFicha,
  ];

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    produtos: [...current.produtos.filter((p) => p.id !== novoProdId), novoProduto],
    estoqueLotes: [...current.estoqueLotes.filter((e) => e.produto_id !== novoProdId), novoLote],
    fichasTecnicas: updatedFichas,
    lastSyncedAt: nowIso,
  };

  saveLocalSnapshot(updatedSnapshot, currentCompId);

  if (checkIsSupabaseConfigured() && supabase) {
    try {
      const fichaUpsertData: Record<string, any> = {
        id: `ficha-${novoProdId}`,
        produto_id: novoProdId,
        empresa_id: currentCompId,
        subtitulo_receita: novaFicha.subtitulo_receita,
        rendimento_unidades: novaFicha.rendimento_unidades,
        volume_unitario_ml: novaFicha.volume_unitario_ml,
        tempo_preparo_min: novaFicha.tempo_preparo_min,
        custo_embalagem_un: novaFicha.custo_embalagem_un,
        custo_operacional_un: novaFicha.custo_operacional_un,
        preco_ifood_sugerido: novaFicha.preco_ifood_sugerido,
        lucro_ifood_estimado: novaFicha.lucro_ifood_estimado,
        modo_preparo: novaFicha.modo_preparo,
        ingredientes: novaFicha.ingredientes,
        updated_at: nowIso,
      };
      await supabase
        .from("fichas_tecnicas")
        .upsert(fichaUpsertData, { onConflict: "id" });

      const freshFromCloud = await fetchDashboardData(currentCompId);
      return { snapshot: freshFromCloud, newProduct: novoProduto };
    } catch (err) {
      console.warn("Aviso ao tentar salvar nova ficha no Supabase:", err);
    }
  }

  return { snapshot: updatedSnapshot, newProduct: novoProduto };
}

export async function saveProductFichaTecnica(
  ficha: FichaTecnicaProduto,
  novoPrecoVenda?: number,
  companyId?: string,
  novoNomeProduto?: string
): Promise<DashboardDataSnapshot> {
  const currentCompId = companyId || getActiveCompanyId();
  // Obtém o snapshot local imediato para não sofrer com latência ou dados desatualizados de rede
  const current = getLocalSnapshot(currentCompId);
  const { custoTotalUn } = calculateUnitCostFromFicha(ficha);
  const prodIdStr = String(ficha.produto_id).trim();

  const novosProdutos = current.produtos.map((p) => {
    if (String(p.id).trim() !== prodIdStr) return p;
    return {
      ...p,
      nome: novoNomeProduto?.trim() || p.nome,
      custo_estimado: custoTotalUn,
      preco_ifood: ficha.preco_ifood_sugerido,
      preco_venda:
        typeof novoPrecoVenda === "number" && novoPrecoVenda > 0
          ? Number(novoPrecoVenda.toFixed(2))
          : p.preco_venda,
    };
  });

  const existingIdx = current.fichasTecnicas.findIndex(
    (f) => String(f.produto_id).trim() === prodIdStr
  );
  const novasFichas = [...current.fichasTecnicas];
  if (existingIdx >= 0) {
    novasFichas[existingIdx] = ficha;
  } else {
    novasFichas.push(ficha);
  }

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    produtos: novosProdutos,
    fichasTecnicas: novasFichas,
    lastSyncedAt: new Date().toISOString(),
  };

  // Garante a gravação imediata no armazenamento local da empresa
  saveLocalSnapshot(updatedSnapshot, currentCompId);

  // Se o Supabase estiver configurado, envia a atualização em background
  if (checkIsSupabaseConfigured() && supabase) {
    try {
      const updateData: Record<string, any> = {
        custo_estimado: custoTotalUn,
      };
      if (typeof novoPrecoVenda === "number" && novoPrecoVenda > 0) {
        updateData.preco_venda = Number(novoPrecoVenda.toFixed(2));
      }
      if (novoNomeProduto?.trim()) {
        updateData.nome = novoNomeProduto.trim();
      }
      const { error: prodErr } = await supabase
        .from("produtos")
        .update(updateData)
        .eq("id", prodIdStr);
      if (prodErr) {
        console.warn("Aviso ao atualizar produto no Supabase:", prodErr);
      }

      // Upsert na tabela de fichas_tecnicas caso ela exista no Supabase
      const fichaUpsertData: Record<string, any> = {
        id: `ficha-${prodIdStr}`,
        produto_id: prodIdStr,
        empresa_id: currentCompId,
        subtitulo_receita: ficha.subtitulo_receita,
        rendimento_unidades: ficha.rendimento_unidades,
        volume_unitario_ml: ficha.volume_unitario_ml,
        tempo_preparo_min: ficha.tempo_preparo_min,
        custo_embalagem_un: ficha.custo_embalagem_un,
        custo_operacional_un: ficha.custo_operacional_un,
        preco_ifood_sugerido: ficha.preco_ifood_sugerido,
        lucro_ifood_estimado: ficha.lucro_ifood_estimado,
        modo_preparo: ficha.modo_preparo,
        ingredientes: ficha.ingredientes,
        updated_at: new Date().toISOString(),
      };
      const { error: fErr } = await supabase
        .from("fichas_tecnicas")
        .upsert(fichaUpsertData, { onConflict: "id" });
      if (fErr) {
        console.warn("Aviso ao fazer upsert na tabela fichas_tecnicas no Supabase:", fErr);
      }
    } catch (err) {
      console.warn("Aviso ao tentar atualizar produto ou ficha no Supabase (salvando localmente):", err);
    }
  }

  return updatedSnapshot;
}

export async function saveBatchFichasTecnicas(
  fichas: FichaTecnicaProduto[],
  companyId?: string
): Promise<DashboardDataSnapshot> {
  const currentCompId = companyId || getActiveCompanyId();
  const current = getLocalSnapshot(currentCompId);
  const fichaMap = new Map(fichas.map((f) => [f.produto_id, f]));

  const novosProdutos = current.produtos.map((p) => {
    const ficha = fichaMap.get(p.id);
    if (!ficha) return p;
    const { custoTotalUn } = calculateUnitCostFromFicha(ficha);
    return {
      ...p,
      custo_estimado: custoTotalUn,
      preco_ifood: ficha.preco_ifood_sugerido,
    };
  });

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    produtos: novosProdutos,
    fichasTecnicas: fichas,
    lastSyncedAt: new Date().toISOString(),
  };

  saveLocalSnapshot(updatedSnapshot, currentCompId);

  if (checkIsSupabaseConfigured() && supabase) {
    try {
      const upsertRows = fichas.map((f) => ({
        id: `ficha-${String(f.produto_id).trim()}`,
        produto_id: String(f.produto_id).trim(),
        empresa_id: currentCompId,
        subtitulo_receita: f.subtitulo_receita,
        rendimento_unidades: f.rendimento_unidades,
        volume_unitario_ml: f.volume_unitario_ml,
        tempo_preparo_min: f.tempo_preparo_min,
        custo_embalagem_un: f.custo_embalagem_un,
        custo_operacional_un: f.custo_operacional_un,
        preco_ifood_sugerido: f.preco_ifood_sugerido,
        lucro_ifood_estimado: f.lucro_ifood_estimado,
        modo_preparo: f.modo_preparo,
        ingredientes: f.ingredientes,
        updated_at: new Date().toISOString(),
      }));
      await supabase.from("fichas_tecnicas").upsert(upsertRows, { onConflict: "id" });
    } catch (err) {
      console.warn("Aviso ao tentar atualizar lote de fichas no Supabase:", err);
    }
  }

  return updatedSnapshot;
}

/**
 * Zera todos os dados operacionais (vendas, itens e estoque) da empresa ativa para início de produção real,
 * mantendo 100% preservadas as fichas técnicas de receitas, os produtos cadastrados e os dados de outras empresas.
 */
export async function resetToCleanSlate(companyId?: string): Promise<DashboardDataSnapshot> {
  const currentCompId = companyId || getActiveCompanyId();
  const current = await fetchDashboardData(currentCompId);
  const nowIso = new Date().toISOString();

  if (current.source === "supabase" && supabase) {
    const vendaIds = current.vendas.map((v) => v.id);
    const produtoIds = current.produtos.map((p) => p.id);

    if (vendaIds.length > 0) {
      await supabase.from("itens_venda").delete().in("venda_id", vendaIds);
      await supabase.from("vendas").delete().in("id", vendaIds);
    }

    if (produtoIds.length > 0) {
      await supabase
        .from("estoque_lotes")
        .update({
          quantidade_disponivel: 0,
          updated_at: nowIso,
        })
        .in("produto_id", produtoIds);
    }

    // Limpa também o snapshot local da empresa ativa para garantir que nenhuma venda órfã persista
    const localSnap = getLocalSnapshot(currentCompId);
    const cleanLocal: DashboardDataSnapshot = {
      ...localSnap,
      vendas: [],
      itensVenda: [],
      estoqueLotes: localSnap.estoqueLotes.map((l) => ({
        ...l,
        quantidade_disponivel: 0,
        updated_at: nowIso,
      })),
      lastSyncedAt: nowIso,
    };
    saveLocalSnapshot(cleanLocal, currentCompId);

    return fetchDashboardData(currentCompId);
  }

  // Local snapshot
  const zeroStock = current.estoqueLotes.map((lote) => ({
    ...lote,
    quantidade_disponivel: 0,
    updated_at: nowIso,
  }));

  const cleanSnapshot: DashboardDataSnapshot = {
    ...current,
    vendas: [],
    itensVenda: [],
    estoqueLotes: zeroStock,
    lastSyncedAt: nowIso,
  };

  saveLocalSnapshot(cleanSnapshot, currentCompId);
  return cleanSnapshot;
}

/**
 * Exclui permanentemente um produto do catálogo da empresa ativa,
 * removendo também seus lotes de estoque e sua respectiva ficha técnica.
 */
export async function deleteProduct(
  produtoId: string,
  companyId?: string
): Promise<DashboardDataSnapshot> {
  const currentCompId = companyId || getActiveCompanyId();
  const current = await fetchDashboardData(currentCompId);
  const nowIso = new Date().toISOString();

  // Registra em syncedCloudProdIds para que nenhum dispositivo re-envie o produto excluído
  addSyncedCloudProdIds([produtoId], currentCompId);

  if (checkIsSupabaseConfigured() && supabase) {
    try {
      // Tenta excluir o produto primeiro (se houver FK em itens_venda, desativa em vez de corromper ficha/estoque!)
      const { error: prodDelErr } = await supabase.from("produtos").delete().eq("id", produtoId);
      if (prodDelErr) {
        console.warn("Produto possui histórico de vendas; inativando com segurança (ativo=false):", prodDelErr.message);
        await supabase.from("produtos").update({ ativo: false }).eq("id", produtoId);
      } else {
        await supabase.from("fichas_tecnicas").delete().eq("produto_id", produtoId);
        await supabase.from("estoque_lotes").delete().eq("produto_id", produtoId);
      }
    } catch (err) {
      console.warn("Erro ao excluir produto do Supabase:", err);
    }
  }

  const updatedProdutos = current.produtos.filter((p) => p.id !== produtoId);
  const updatedLotes = current.estoqueLotes.filter((e) => e.produto_id !== produtoId);
  const updatedFichas = current.fichasTecnicas.filter((f) => f.produto_id !== produtoId);

  const updatedSnapshot: DashboardDataSnapshot = {
    ...current,
    produtos: updatedProdutos,
    estoqueLotes: updatedLotes,
    fichasTecnicas: updatedFichas,
    lastSyncedAt: nowIso,
  };

  saveLocalSnapshot(updatedSnapshot, currentCompId);
  return updatedSnapshot;
}

/**
 * Limpa e zera 100% dos dados da empresa especificada (ou ativa),
 * removendo qualquer vestígio de produtos anteriores, vendas ou fichas apenas dessa empresa.
 */
export async function wipeCompanyData(companyId?: string): Promise<DashboardDataSnapshot> {
  const currentId = companyId || getActiveCompanyId();
  const nowIso = new Date().toISOString();

  // Apaga na nuvem (Supabase) e remove todas as chaves locais da empresa
  const report = await purgeCompanyEverywhere(currentId);
  if (report.cloudErrors.length > 0) {
    console.warn("Avisos ao limpar a nuvem:", report.cloudErrors);
  }

  const cleanSnapshot: DashboardDataSnapshot = {
    produtos: [],
    vendas: [],
    itensVenda: [],
    estoqueLotes: [],
    fichasTecnicas: [],
    source: "demo_local",
    lastSyncedAt: nowIso,
  };

  saveLocalSnapshot(cleanSnapshot, currentId);
  return cleanSnapshot;
}
