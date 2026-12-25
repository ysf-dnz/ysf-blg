/** Kitap önerisi için aday seçimi ve Claude'suz sıralama. Saf: birim sınanır. */
import { ara, sadelestir, type Dizin } from "./dizin.ts";
import type { KitapKaydi } from "./icerik.ts";
import type { Seviye } from "./istem.ts";

const GIRIS = /\b(introduc|intro\b|beginner|giris|baslangic|head first|dummies|first principles|fundamental|temel|learning|crash course|bootcamp|hands on|ilk adim|ogrenme|101|up and running|quick start|essentials?)\b|giris|baslangic|temel/;
const ILERI = /\b(advanced|ileri|deep|internals|architect\w*|mastering|expert|professional|ustalas\w*|optimi[sz]\w*|at scale|in depth|patterns?)\b/;

/** Kitabın adından okunan düzey ipucu (kesin değil: yalnız sıralamada kullanılır) */
export function duzeyIpucu(k: Pick<KitapKaydi, "ad" | "asilAd">): Seviye {
  const s = sadelestir(`${k.asilAd} ${k.ad}`);
  if (GIRIS.test(s)) return "baslangic";
  return ILERI.test(s) ? "ileri" : "orta";
}

/**
 * Konu ve alana uyan adaylar, en uygunu önce. Konu yazıldıysa arama puanı, yazılmadıysa alanın rafı temel alınır;
 * düzeye uyan ve sitede notu olan kitap öne geçer.
 */
export function adaylariSec(
  raf: Dizin,
  kitaplar: Map<string, KitapKaydi>,
  istek: { konu: string; alan?: string; seviye: Seviye },
  enCok = 40,
): KitapKaydi[] {
  const puanla = (k: KitapKaydi, temel: number) =>
    temel * (duzeyIpucu(k) === istek.seviye ? 1.35 : 1) * (k.notVar ? 1.25 : 1) * (istek.alan && k.alan === istek.alan ? 1.3 : 1);
  const adaylar = istek.konu
    ? ara(raf, istek.konu, { adet: 120, kaynakBasi: 1 })
        .filter((b) => b.kapsam >= 0.34)
        .map((b) => ({ k: kitaplar.get(b.parca.kaynakId)!, p: b.puan }))
        .filter(({ k }) => k && (!istek.alan || k.alan === istek.alan))
    : [...kitaplar.values()].filter((k) => k.alan === istek.alan).map((k) => ({ k, p: 1 }));
  return adaylar
    .map(({ k, p }) => ({ k, p: puanla(k, p) }))
    .sort((a, b) => b.p - a.p || a.k.ad.localeCompare(b.k.ad, "tr"))
    .slice(0, enCok)
    .map(({ k }) => k);
}
