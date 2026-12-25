/**
 * POST /api/ai/yazi {slug, is: "ozet"|"quiz"} — yazı altı yardımcısı. Sonuç herkes için aynıdır: yazı, model ve
 * yönerge değişmedikçe 30 gün önbellekten döner (kota harcamaz, yeni yayında da kalır).
 */
import type { APIRoute } from "astro";
import { model } from "@/lib/ai/ayar.ts";
import { yaziMetni } from "@/lib/ai/icerik.ts";
import { YAZI_SEMA, YAZI_YONERGE, yaziCoz, type YaziIsi } from "@/lib/ai/istem.ts";
import { claudeJson, govdeOku, izinAl, json, onbellegeYaz, onbellektenOku, ozetle } from "@/lib/ai/uc.ts";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const govde = await govdeOku(context.request);
  const is = govde?.is as YaziIsi;
  if (!govde || (is !== "ozet" && is !== "quiz") || typeof govde.slug !== "string") return json({ hata: "gecersiz" }, 400);
  const yazi = await yaziMetni(govde.slug);
  if (!yazi) return json({ hata: "yok" }, 404);

  const anahtar = `yazi:${is}:${ozetle(yazi.metin, model(), YAZI_YONERGE[is])}`;
  const hazir = yaziCoz(is, await onbellektenOku(anahtar));
  if (hazir) return json({ mod: "claude", [is]: hazir });

  const engel = await izinAl(context);
  if (engel) return json({ mod: "yok", neden: engel });
  const sonuc = yaziCoz(is, await claudeJson({ yonerge: YAZI_YONERGE[is], metin: `<yazi>\n${yazi.metin}\n</yazi>`, sema: YAZI_SEMA[is], enCok: 5_000 }));
  if (!sonuc) return json({ mod: "yok", neden: "yanit-yok" });
  await onbellegeYaz(anahtar, sonuc, 30);
  return json({ mod: "claude", [is]: sonuc });
};
