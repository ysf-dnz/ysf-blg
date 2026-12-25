/**
 * POST /api/ai/oner {konu?, alan?, seviye} — "Bana kitap öner". Claude yalnız raftaki adaylardan seçer; seçim
 * sunucuda listeyle doğrulanır. Claude yazamazsa aynı adayların arama sıralaması döner (mod "arama").
 */
import type { APIRoute } from "astro";
import { adaylariSec } from "@/lib/ai/aday.ts";
import { icerik, type KitapKaydi } from "@/lib/ai/icerik.ts";
import { ONER_SEMA, ONER_YONERGE, SEVIYELER, onerCoz, onerMesaji, type Seviye } from "@/lib/ai/istem.ts";
import { claudeJson, govdeOku, izinAl, json, temizMetin, type Neden } from "@/lib/ai/uc.ts";
import { KATEGORILER } from "@/lib/kategorize.ts";

export const prerender = false;

const kart = (k: KitapKaydi, neden = "") => ({ ad: k.ad, yazar: k.yazar, alan: k.alanAdi, kapak: k.kapak, url: k.url, notVar: k.notVar, neden });

export const POST: APIRoute = async (context) => {
  const govde = await govdeOku(context.request);
  const konu = temizMetin(govde?.konu, 200);
  const alan = KATEGORILER.find((k) => k.key === govde?.alan);
  const seviye = (Object.hasOwn(SEVIYELER, String(govde?.seviye)) ? govde!.seviye : "baslangic") as Seviye;
  if (!govde || (konu.length < 2 && !alan)) return json({ hata: "gecersiz" }, 400);

  const { raf, kitaplar } = await icerik();
  const istek = { konu, alan: alan?.key, seviye };
  // Seçilen alanda konu hiç yoksa bütün rafa bakılır
  let adaylar = adaylariSec(raf, kitaplar, istek);
  if (!adaylar.length && konu && alan) adaylar = adaylariSec(raf, kitaplar, { ...istek, alan: undefined });
  if (!adaylar.length) return json({ mod: "arama", kitaplar: [] });

  const aramaya = (neden: Neden) => json({ mod: "arama", neden, kitaplar: adaylar.slice(0, 5).map((k) => kart(k)) });
  const engel = await izinAl(context);
  if (engel) return aramaya(engel);
  const sonuc = onerCoz(
    await claudeJson({
      yonerge: ONER_YONERGE,
      metin: onerMesaji({ konu, alan: alan?.ad, seviye }, adaylar),
      sema: ONER_SEMA,
      enCok: 4_000,
    }),
    adaylar,
  );
  if (!sonuc) return aramaya("yanit-yok");
  return json({ mod: "claude", not: sonuc.not, kitaplar: sonuc.yol.map((x) => kart(x.kitap, x.neden)) });
};
