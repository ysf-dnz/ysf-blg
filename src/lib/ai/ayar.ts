/**
 * Claude API ayarları. Anahtar YALNIZ sunucuda, `ANTHROPIC_API_KEY` adıyla Vercel ortam değişkenindedir;
 * istemci betiğine, günlüğe ya da yanıta yazılmaz. Anahtar yoksa, sınır dolduysa ya da Claude cevap
 * veremiyorsa uçlar hata vermez: site içi arama sonucuna döner ve bunu okura söyler.
 *
 * Panelden değişebilenler (redeploy ister): CLAUDE_MODEL, AI_GUNLUK_SINIR, AI_KISI_SINIRI.
 */
import Anthropic from "@anthropic-ai/sdk";

const MODELLER = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"] as const;
type Model = (typeof MODELLER)[number];

const tamsayi = (deger: string | undefined, varsayilan: number) => {
  const n = Number(deger);
  return deger?.trim() && Number.isInteger(n) && n >= 0 ? n : varsayilan;
};

export function model(): Model {
  const m = process.env.CLAUDE_MODEL?.trim() as Model;
  return MODELLER.includes(m) ? m : "claude-opus-5-6";
}

/** Siteye gelen herkes için toplam ve ziyaretçi başına, TR günü içinde Claude'a giden istek sınırı */
export const sinirlar = () => ({
  gunluk: tamsayi(process.env.AI_GUNLUK_SINIR, 40),
  kisi: tamsayi(process.env.AI_KISI_SINIRI, 8),
});

export const claudeVar = () => !!process.env.ANTHROPIC_API_KEY?.trim();

let _istemci: Anthropic | undefined;
export function claude(): Anthropic {
  // 45 sn: okur beklerken yeter; SDK geçici hatayı bir kez yeniden dener
  _istemci ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
  return _istemci;
}

/**
 * Güvenlik sınıflandırıcısı zararsız bir soruyu da (ör. siber güvenlik kitapları) çevirebilir → Anthropic'in
 * önerdiği yedek model aynı çağrıda dener. Haiku'nun sunucu tarafı yedeği yok, orada alan gönderilmez.
 */
export function yedekAyari(m: Model) {
  return m === "claude-haiku-5-5"
    ? {}
    : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };
}

/** Hatanın günlüğe yazılacak kısa hâli: soru metni ve anahtar GİRMEZ */
export function hataOzeti(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "claude: anahtar geçersiz (401)";
  if (e instanceof Anthropic.PermissionDeniedError) return "claude: yetki yok (403)";
  if (e instanceof Anthropic.RateLimitError) return "claude: hız sınırı (429)";
  if (e instanceof Anthropic.APIConnectionError) return "claude: bağlantı kurulamadı";
  if (e instanceof Anthropic.APIError) return `claude: ${e.status ?? "?"} ${e.type ?? ""}`.trim();
  return e instanceof Error ? e.name : "bilinmeyen hata";
}
