/**
 * Kitap yazısı sayaçları: DM bağlantısıyla açılış, harita indirme, "Ücretsiz katıl" dokunuşu
 * (kitap-reels `otomasyon/gelistirme/02-olcum.md`). Sayfa kişiyi tanımlamaz: çerez, depolama, kimlik yok;
 * DM servisine yalnız kampanyanın anahtarı ve olayın türü gider. Saf kurallar: birim sınanır.
 */
export const OLAY_ADRESI = "https://ig-yorum-dm.vercel.app/api/olay";
export const OLAY_HESABI = "yusufdeniz";
/** Yalnız canlı alan adında sayılır: yerel geliştirme ve Vercel önizlemeleri canlı sayaçlara yazmaz. */
export const OLAY_ALAN_ADLARI = ["yusufdeniz.com", "www.yusufdeniz.com"];
export const HARITA_CAPASI = "#harita";

export type OlayTuru = "acilis" | "indirme" | "katil";

const SADE: Record<string, string> = { Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" };

/** Reel kodunun sade harfli hali = DM kampanyasının anahtarı (kitap-reels `paketle.mjs` sadeHarf ile aynı kural). */
export function kampanyaAnahtari(kod?: string | null): string | undefined {
  if (!kod) return undefined;
  const anahtar = kod.replace(/[ÇĞİÖŞÜ]/g, (h) => SADE[h] ?? h);
  return /^[A-Za-z0-9_-]{1,24}$/.test(anahtar) ? anahtar : undefined;
}

/** DM servisine giden gövde (`POST /api/olay`). Açılış her zaman DM'dendir; öbürlerinde `dm` işareti taşınır. */
export function olayGovdesi(anahtar: string, tur: OlayTuru, dm: boolean): string {
  return JSON.stringify(tur === "acilis" ? { h: OLAY_HESABI, a: anahtar, t: tur } : { h: OLAY_HESABI, a: anahtar, t: tur, dm });
}

/** Bu sayfada olay gönderilir mi: canlı alan adı ve tarayıcıda Küresel Gizlilik Denetimi (GPC) kapalı. */
export function olaySayilirMi(alanAdi: string, gpc?: boolean): boolean {
  return !gpc && OLAY_ALAN_ADLARI.includes(alanAdi);
}

/**
 * Sayfa DM bağlantısıyla mı açıldı: çapa `#harita` ve yeni bir gezinti (yenileme, geri/ileri değil).
 * `gezinti`: ilk yüklemede Navigation Timing türü (`navigate`, `reload`, `back_forward`), sayfa geçişinde
 * Astro'nun `navigationType` değeri (`push`, `replace`, `traverse`).
 */
export function dmGelisiMi(hash: string, gezinti?: string): boolean {
  return hash === HARITA_CAPASI && !["reload", "back_forward", "traverse"].includes(gezinti ?? "");
}
