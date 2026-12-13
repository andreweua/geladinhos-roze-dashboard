/**
 * Pix BR Code (EMV QRCPS-MPM standard) Payload Generator
 * Conforms to the official specifications from Banco Central do Brasil (BACEN)
 */

export interface PixPayloadParams {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  txId?: string;
  description?: string;
}

/**
 * Formats a single EMV TLV (Type-Length-Value) segment
 * ID (2 chars) + Length (2 chars) + Value
 */
export function formatEMV(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

/**
 * Normalizes text to ASCII uppercase alphanumeric without accents (standard EMV requirement)
 */
export function normalizeEMVText(text: string, maxLength: number): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .trim()
    .slice(0, maxLength);
}

/**
 * Normalizes Pix description (field 26-02) keeping ASCII printable chars including '#' and '-'
 */
export function normalizeEMVDescription(text: string, maxLength: number): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 #\-]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Gera o padrão oficial de código de venda e txid BACEN:
 * - Código visual / Descrição Pix (26-02): #AAAAMMDD-local-SEQ (ex: #20261213-pa-001, #20261213-pv-001, #20261213-s-001)
 * - Identificador txid BACEN (62-05): AAAAMMDDLOCAL001 (alfanumérico, ex: 20261213PA001)
 */
export function buildDailySaleCode(
  origin: "pa" | "pv" | "s",
  dailySeq: number,
  refDate: Date = new Date()
): { orderCode: string; txId: string; pixDescription: string } {
  const yyyy = String(refDate.getFullYear());
  const mm = String(refDate.getMonth() + 1).padStart(2, "0");
  const dd = String(refDate.getDate()).padStart(2, "0");
  const seqStr = String(Math.max(1, dailySeq)).padStart(3, "0");
  const orderCode = `#${yyyy}${mm}${dd}-${origin}-${seqStr}`;
  const txId = `${yyyy}${mm}${dd}${origin.toUpperCase()}${seqStr}`;
  const pixDescription = `Pedido ${orderCode}`;
  return { orderCode, txId, pixDescription };
}

/**
 * Monta uma descrição compacta para o campo 26-02 do Pix BACEN contendo
 * o código da venda + resumo dos itens vendidos (ex: "#20261213-pa-001 1x Nutella 2x Pudim"),
 * respeitando sempre o limite máximo de caracteres do bloco 26 (EMVCo <= 99 chars).
 */
export function buildPixOrderDescription(
  orderCode: string,
  items: Array<{ nome: string; quantidade: number }>,
  maxLength = 52
): string {
  const prefix = normalizeEMVDescription(orderCode, 22);
  if (!items || items.length === 0) return prefix;

  const shortFlavor = (raw: string): string => {
    const clean = normalizeEMVDescription(raw, 18)
      .replace(/\b(com|de|da|do|gourmet|150ml)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    return clean.slice(0, 14) || "Item";
  };

  let desc = prefix;
  let added = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const part = `${it.quantidade}x ${shortFlavor(it.nome)}`;
    const remainingAfter = items.length - (i + 1);
    const suffixReserve = remainingAfter > 0 ? ` +${remainingAfter}` : "";
    if (`${desc} ${part}${suffixReserve}`.length <= maxLength) {
      desc = `${desc} ${part}`;
      added++;
    } else {
      const remaining = items.length - added;
      if (remaining > 0 && `${desc} +${remaining}it`.length <= maxLength) {
        desc = `${desc} +${remaining}it`;
      }
      break;
    }
  }
  return desc.slice(0, maxLength).trim();
}

/**
 * Computes the 16-bit CRC (CCITT polynomial 0x1021, initial 0xFFFF) required by EMV BR Code
 */
export function computeCRC16(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Normaliza chave Pix para o padrão aceito pelo BACEN:
 * - E-mail ou Chave Aleatória (EVP/UUID): mantém como está (trimmed)
 * - Telefone com +55 ou máscara/espaços (ex: "+55 35 9714-7481", "(14) 99815-3792"): converte para E.164 "+55..."
 * - CPF (11 dígitos sem +55) / CNPJ (14 dígitos): mantém apenas dígitos
 */
export function normalizePixKey(rawKey: string): string {
  const trimmed = String(rawKey || "").trim();
  if (!trimmed) return "";

  // E-mail
  if (trimmed.includes("@")) return trimmed.toLowerCase();

  // Chave aleatória UUID (EVP)
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  // Telefone já prefixado com + ou com parênteses/espaços de telefone
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") || trimmed.includes("(") || trimmed.includes(" ")) {
    const noCountry = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
    if (noCountry.length === 10 || noCountry.length === 11) {
      return `+55${noCountry}`;
    }
    return `+${digits}`;
  }

  // CNPJ (14 dígitos) ou CPF (11 dígitos)
  if (digits.length === 14 || digits.length === 11) {
    return digits;
  }

  // Telefone brasileiro com 55 (12 ou 13 dígitos)
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return `+${digits}`;
  }

  return trimmed;
}

/**
 * Generates an official Pix Copy and Paste (Copia e Cola) string / QR Code payload
 */
export function generatePixPayload(params: PixPayloadParams): {
  payload: string;
  txId: string;
  cleanKey: string;
} {
  const cleanKey = normalizePixKey(params.pixKey);
  const now = new Date();
  const defaultTxId = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}${String(now.getTime()).slice(-4)}`;
  const rawTxId = params.txId ? params.txId.replace(/[^A-Za-z0-9]/g, "") : defaultTxId;
  const txId = (rawTxId || "***").slice(0, 25);

  const cleanName = normalizeEMVText(params.merchantName || "PEREIRALABS PDV", 25) || "PEREIRALABS PDV";
  const cleanCity = normalizeEMVText(params.merchantCity || "JAU", 15) || "JAU";

  // ID 00: Payload Format Indicator (01)
  const part00 = formatEMV("00", "01");

  // ID 26: Merchant Account Information - Pix (GUI minúsculo conforme manual BACEN; bloco 26 <= 99 chars)
  let sub26 = formatEMV("00", "br.gov.bcb.pix") + formatEMV("01", cleanKey);
  if (params.description) {
    const maxDescLen = Math.max(0, 99 - sub26.length - 4);
    const cleanDesc = maxDescLen > 0 ? normalizeEMVDescription(params.description, Math.min(55, maxDescLen)) : "";
    if (cleanDesc) sub26 += formatEMV("02", cleanDesc);
  }
  const part26 = formatEMV("26", sub26);

  // ID 52: Merchant Category Code (0000 = default)
  const part52 = formatEMV("52", "0000");

  // ID 53: Transaction Currency (986 = BRL)
  const part53 = formatEMV("53", "986");

  // ID 54: Transaction Amount (padrão BACEN: omitir campo 54 se valor <= 0)
  const part54 = params.amount > 0 ? formatEMV("54", params.amount.toFixed(2)) : "";

  // ID 58: Country Code (BR)
  const part58 = formatEMV("58", "BR");

  // ID 59: Merchant Name
  const part59 = formatEMV("59", cleanName);

  // ID 60: Merchant City
  const part60 = formatEMV("60", cleanCity);

  // ID 62: Additional Data Field Template (TxId)
  const sub62 = formatEMV("05", txId);
  const part62 = formatEMV("62", sub62);

  // ID 63: CRC16 prefix (04 characters to follow)
  const rawPayload = `${part00}${part26}${part52}${part53}${part54}${part58}${part59}${part60}${part62}6304`;
  const crc = computeCRC16(rawPayload);

  return {
    payload: `${rawPayload}${crc}`,
    txId,
    cleanKey,
  };
}
