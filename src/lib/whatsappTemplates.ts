/**
 * Templates padronizados de mensagens WhatsApp em formato Cupom / Bilhete
 * com ilustração de locomotiva em bloco monoespaçado (alinhado no celular)
 * e link oficial para pedidos online (www.estacaodaro.com.br).
 */

export const DEFAULT_STOREFRONT_URL = "https://www.estacaodaro.com.br";
export const DEFAULT_STOREFRONT_DISPLAY = "www.estacaodaro.com.br";

export const COUPON_DIVIDER = "--------------------------------";
export const COUPON_DOUBLE_DIVIDER = "================================";

/**
 * Desenho compacto da locomotiva (máx. 26 colunas) para renderizar
 * alinhado em qualquer tela de celular no WhatsApp dentro de bloco ```.
 */
export function buildLocomotiveArt(label = "ESTACAO DA RO"): string {
  const cleanLabel = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .trim()
    .slice(0, 14)
    .padEnd(14, " ");

  return [
    "```",
    "      o O o  ____",
    "    ___||___[____]___",
    `   | ${cleanLabel} |\\`,
    "   |________________|_\\_",
    "    (O) (O)    (O) (O)",
    "==========================",
    "```",
  ].join("\n");
}

export interface CouponMessageHeaderOptions {
  companyName: string;
  city?: string;
  title: string;
  isTematico?: boolean;
}

/**
 * Cabeçalho padronizado em formato Cupom / Bilhete da Estação.
 */
export function buildCouponHeader({
  companyName,
  city,
  title,
  isTematico = true,
}: CouponMessageHeaderOptions): string {
  const upperName = (companyName || "Estação da Rô").toUpperCase();
  const cityLine = city ? `\n📍 *${city.toUpperCase()}*` : "";

  if (isTematico) {
    return `${buildLocomotiveArt("ESTACAO DA RO")}\n🚂 *${upperName}*${cityLine}\n${COUPON_DOUBLE_DIVIDER}\n🎫 *${title}*\n${COUPON_DIVIDER}`;
  }

  return `${COUPON_DOUBLE_DIVIDER}\n🧾 *${upperName}*${cityLine}\n${COUPON_DOUBLE_DIVIDER}\n✨ *${title}*\n${COUPON_DIVIDER}`;
}

export interface CouponFooterOptions {
  siteUrl?: string;
  callToAction?: string;
  isTematico?: boolean;
}

/**
 * Rodapé padronizado com link clicável para pedidos online.
 */
export function buildCouponFooter({
  siteUrl = DEFAULT_STOREFRONT_URL,
  callToAction = "Faça seu pedido agora pelo nosso site:",
  isTematico = true,
}: CouponFooterOptions = {}): string {
  const icon = isTematico ? "🚂" : "🛒";
  return `${COUPON_DIVIDER}\n${icon} *${callToAction}*\n🌐 ${siteUrl}\n${COUPON_DOUBLE_DIVIDER}`;
}
