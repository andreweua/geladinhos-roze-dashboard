import { BRAND_CONFIG } from "@/config/brand.config";
import { getActiveCompanyGeminiConfig } from "@/services/companyService";
import {
  ImportedReceiptItem,
  matchItemWithCatalog,
  ReceiptParsedResult,
} from "@/services/quotationService";
import { CotacaoInsumo } from "@/types/dashboard";

const LOCAL_GEMINI_KEY_STORAGE = `${BRAND_CONFIG.storagePrefix}_gemini_api_key`;

/**
 * Resolve a chave da API do Gemini configurada para a empresa ativa (Painel Master/Config)
 * ou salva localmente na aba PereiraLabs IA / Importador de Notas.
 * Nunca utiliza chave fixa no código-fonte público.
 */
export function resolveGeminiApiKey(overrideKey?: string): {
  apiKey: string;
  model: string;
  source: "override" | "company" | "local" | "env" | "none";
} {
  const companyCfg = getActiveCompanyGeminiConfig();
  const model = companyCfg.model || "gemini-3.6-flash";

  if (overrideKey && overrideKey.trim()) {
    return { apiKey: overrideKey.trim(), model, source: "override" };
  }
  if (companyCfg.apiKey) {
    return { apiKey: companyCfg.apiKey, model, source: "company" };
  }
  try {
    const localKey = (localStorage.getItem(LOCAL_GEMINI_KEY_STORAGE) || "").trim();
    if (localKey) {
      return { apiKey: localKey, model, source: "local" };
    }
  } catch {
    // ignore
  }
  const envKey = String(import.meta.env.VITE_GEMINI_API_KEY || "").trim();
  if (envKey) {
    return { apiKey: envKey, model, source: "env" };
  }
  return { apiKey: "", model, source: "none" };
}

export function saveLocalGeminiApiKey(apiKey: string): void {
  try {
    const clean = apiKey.trim();
    if (clean) {
      localStorage.setItem(LOCAL_GEMINI_KEY_STORAGE, clean);
    } else {
      localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
    }
  } catch {
    // ignore
  }
}

/**
 * Redimensiona e comprime a foto do cupom fiscal no navegador/celular (máx 1600px, JPEG 0.85)
 * para envio rápido no 4G e melhor leitura OCR pelo Gemini Vision.
 */
async function compressReceiptImageToBase64(file: File): Promise<{
  base64: string;
  mimeType: string;
  previewDataUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo de imagem."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("Arquivo selecionado não é uma imagem válida."));
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          const base64Raw = dataUrl.split(",")[1] || "";
          resolve({ base64: base64Raw, mimeType: file.type || "image/jpeg", previewDataUrl: dataUrl });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL("image/jpeg", 0.85);
        const base64 = compressedUrl.split(",")[1] || "";
        resolve({ base64, mimeType: "image/jpeg", previewDataUrl: compressedUrl });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

interface GeminiReceiptJson {
  storeName?: string;
  cnpj?: string;
  issueDate?: string;
  accessKey?: string;
  totalValue?: number;
  items?: Array<{
    description?: string;
    quantity?: number;
    unit?: string;
    unitPrice?: number;
    totalPrice?: number;
  }>;
}

/**
 * Lê uma foto real de Cupom Fiscal / Nota Fiscal brasileira usando Google Gemini Vision
 * e devolve a lista estruturada de itens, quantidades e preços.
 */
export async function parseReceiptPhotoWithGemini(
  file: File,
  catalog: CotacaoInsumo[],
  overrideApiKey?: string
): Promise<{ result: ReceiptParsedResult; previewDataUrl: string; modelUsed: string }> {
  const { apiKey, model } = resolveGeminiApiKey(overrideApiKey);

  if (!apiKey) {
    throw new Error(
      "Chave da API do Google Gemini não configurada. Cole sua chave gratuita do Google AI Studio no campo acima para ler cupons fiscais por foto."
    );
  }

  const { base64, mimeType, previewDataUrl } = await compressReceiptImageToBase64(file);

  const prompt = `Você é um extrator de alta precisão de Cupons Fiscais e Notas Fiscais brasileiras (NFC-e, SAT, NF-e).
Analise esta foto de cupom fiscal e extraia TODOS os produtos/itens comprados com exatidão.

REGRAS OBRIGATÓRIAS:
1. Retorne SOMENTE um objeto JSON válido (sem markdown, sem explicações extras).
2. Converta vírgulas decimais brasileiras para ponto (ex: "6,89" -> 6.89).
3. Se um item tiver quantidade e preço unitário, informe ambos corretamente; se tiver apenas preço total, calcule unitPrice = totalPrice / quantity.
4. Para issueDate, use formato YYYY-MM-DD (se não legível, use a data de hoje).
5. Extraia a chave de acesso de 44 dígitos (apenas números) se estiver visível.

FORMATO JSON EXATO:
{
  "storeName": "Nome do Supermercado / Atacado",
  "cnpj": "00.000.000/0000-00",
  "issueDate": "YYYY-MM-DD",
  "accessKey": "",
  "totalValue": 0.00,
  "items": [
    {
      "description": "NOME DO PRODUTO COMO NO CUPOM",
      "quantity": 1,
      "unit": "UN",
      "unitPrice": 0.00,
      "totalPrice": 0.00
    }
  ]
}`;

  const initialModels = [
    model,
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.8-flash",
  ].filter(
    (v, i, a) =>
      Boolean(v) &&
      !v.includes("1.5") &&
      !v.includes("2.0") &&
      a.indexOf(v) === i
  );

  // Descobre modelos adicionais disponíveis na conta caso os padrões mudem no futuro
  const discoverAvailableFlashModels = async (): Promise<string[]> => {
    try {
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (!listRes.ok) return [];
      const listData = await listRes.json();
      const models: any[] = Array.isArray(listData?.models) ? listData.models : [];
      return models
        .filter(
          (m) =>
            Array.isArray(m?.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes("generateContent") &&
            typeof m?.name === "string" &&
            m.name.includes("gemini") &&
            !m.name.includes("embedding") &&
            !m.name.includes("tts") &&
            !m.name.includes("image-generation")
        )
        .map((m) => String(m.name).replace(/^models\//, ""))
        .sort((a, b) => {
          const aFlash = a.includes("flash") ? 0 : 1;
          const bFlash = b.includes("flash") ? 0 : 1;
          if (aFlash !== bFlash) return aFlash - bFlash;
          return b.localeCompare(a);
        })
        .slice(0, 6);
    } catch {
      return [];
    }
  };

  let lastError = "Não foi possível conectar à API do Gemini.";
  const triedModels = new Set<string>();
  const queue = [...initialModels];
  let didDiscover = false;

  while (queue.length > 0) {
    const targetModel = queue.shift()!;
    if (triedModels.has(targetModel)) continue;
    triedModels.add(targetModel);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: mimeType,
                      data: base64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        if (response.status === 401 || response.status === 403) {
          throw new Error(
            "Chave da API do Gemini inválida ou sem permissão (HTTP " +
              response.status +
              "). Confira sua chave em aistudio.google.com/apikey."
          );
        }
        lastError = `Erro HTTP ${response.status} no modelo ${targetModel}. ${errBody.slice(0, 140)}`;
        if (queue.length === 0 && !didDiscover) {
          didDiscover = true;
          const discovered = await discoverAvailableFlashModels();
          for (const d of discovered) {
            if (!triedModels.has(d)) queue.push(d);
          }
        }
        continue;
      }

      const data = await response.json();
      const rawText: string =
        data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

      if (!rawText.trim()) {
        lastError = `O modelo ${targetModel} não retornou texto legível.`;
        continue;
      }

      const cleanedJson = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();

      const parsed = JSON.parse(cleanedJson) as GeminiReceiptJson;
      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

      if (rawItems.length === 0) {
        throw new Error(
          "A IA leu a imagem, mas não identificou itens com preço. Tente tirar uma foto mais nítida e bem iluminada do cupom."
        );
      }

      let totalSum = 0;
      const items: ImportedReceiptItem[] = rawItems.map((it, idx) => {
        const desc = String(it.description || `Item ${idx + 1}`).trim();
        const qty = Number(it.quantity) > 0 ? Number(it.quantity) : 1;
        let unitPrice = Number(it.unitPrice) > 0 ? Number(it.unitPrice) : 0;
        let totalPrice = Number(it.totalPrice) > 0 ? Number(it.totalPrice) : 0;

        if (unitPrice <= 0 && totalPrice > 0) {
          unitPrice = Number((totalPrice / qty).toFixed(2));
        } else if (totalPrice <= 0 && unitPrice > 0) {
          totalPrice = Number((unitPrice * qty).toFixed(2));
        }
        totalSum += totalPrice;

        const match = matchItemWithCatalog(desc, catalog);
        return {
          id: `ocr-item-${Date.now()}-${idx}`,
          rawDescription: desc,
          quantity: qty,
          unit: String(it.unit || "UN").toUpperCase(),
          unitPrice: Number(unitPrice.toFixed(2)),
          totalPrice: Number(totalPrice.toFixed(2)),
          matchedQuotationId: match.matchedQuotationId,
          matchedIngredientName: match.matchedIngredientName,
          selected: true,
        };
      });

      const finalTotal =
        Number(parsed.totalValue) > 0 ? Number(parsed.totalValue) : Number(totalSum.toFixed(2));

      const result: ReceiptParsedResult = {
        storeName: String(parsed.storeName || "Supermercado / Cupom Fotografado").trim(),
        cnpj: parsed.cnpj ? String(parsed.cnpj).trim() : undefined,
        issueDate:
          parsed.issueDate && /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.issueDate))
            ? String(parsed.issueDate)
            : new Date().toISOString().split("T")[0],
        accessKey: parsed.accessKey ? String(parsed.accessKey).replace(/\D/g, "") : undefined,
        items,
        totalValue: Number(finalTotal.toFixed(2)),
      };

      return { result, previewDataUrl, modelUsed: targetModel };
    } catch (err: any) {
      const msg = err?.message || String(err);
      if (msg.includes("Chave da API do Gemini inválida") || msg.includes("não identificou itens")) {
        throw err;
      }
      lastError = msg;
    }
  }

  throw new Error(lastError);
}
