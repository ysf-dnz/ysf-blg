/**
 * İlgili yazılar ve sıradaki kitap (kitap-reels `otomasyon/gelistirme/04-kitaplar-arasi-bag.md`).
 * Puan: aynı yazar +5, ortak özel etiket (genel `kitap` etiketi sayılmaz) her biri +2, aynı kitap sınıfı +1,5,
 * aynı kategori +1, ikisi de kitap yazısı +0,5. Eşik 2: yalnız `kitap` etiketini paylaşan iki kitap ilgili değildir.
 * Eşitlikte yeni yazı önce. Çağıran listedeki yazıları verir (liste dışı yazı başka yazının kutusunda görünmez).
 * Aynı kural kitap-reels `araclar/bag.mjs` içinde (yazının içinden bağ adayları); iki taraf aynı yapay yazılarla
 * (`tests/unit/veri/ilgili-ornek.json`) aynı sırayı bekler. Saf: birim sınanır.
 */
interface IlgiliAday {
  id: string;
  data: {
    lang: string;
    tags: string[];
    pubDate: Date;
    category?: string;
    kitap?: { ad: string; yazar: string; sinif?: number };
  };
}

export interface IlgiliSonuc<T> {
  yazi: T;
  puan: number;
  nedenler: string[];
}

export const ILGILI_ESIK = 2;
const GENEL_ETIKETLER = new Set(["kitap"]);
/** Etiket kısa adla yazılır (yapay-zeka); okura görünen ad sitenin yazımıyla */
const ETIKET_ADLARI: Record<string, string> = { "yapay-zeka": "yapay zekâ" };
const etiketAdi = (t: string) => ETIKET_ADLARI[t] ?? t.replace(/-/g, " ");
/** Kuyruktaki öncelik sınıfının okura görünen adı */
export const SINIF_ADLARI: Record<number, string> = {
  1: "yapay zekâ",
  2: "yazılım ve mühendislik",
  3: "strateji ve kişisel gelişim",
  4: "uzmanlık alanları",
};

const sade = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (h) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[h]!)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** "Ken Kousen, Craig Walls" -> ["ken kousen", "craig walls"] (karşılaştırma için sade) */
export function yazarlar(yazar?: string): string[] {
  if (!yazar) return [];
  return yazar
    .split(/\s*(?:,|&|\bve\b|\band\b)\s*/i)
    .map(sade)
    .filter(Boolean);
}

/** İki yazının ilgi puanı ve okura görünen nedenler. */
export function ilgiPuani(a: IlgiliAday["data"], b: IlgiliAday["data"]): { puan: number; nedenler: string[] } {
  let puan = 0;
  const nedenler: string[] = [];
  const bYazarlari = new Set(yazarlar(b.kitap?.yazar));
  const ortakYazar = yazarlar(a.kitap?.yazar).filter((y) => bYazarlari.has(y));
  if (ortakYazar.length) {
    puan += 5;
    const gorunen = a.kitap!.yazar.split(/\s*(?:,|&|\bve\b|\band\b)\s*/i).find((y) => sade(y) === ortakYazar[0]) ?? ortakYazar[0];
    nedenler.push(`Aynı yazar: ${gorunen}`);
  }
  const bEtiketleri = new Set(b.tags);
  const ortakEtiket = a.tags.filter((t) => !GENEL_ETIKETLER.has(t) && bEtiketleri.has(t));
  if (ortakEtiket.length) {
    puan += 2 * ortakEtiket.length;
    nedenler.push(`Ortak konu: ${ortakEtiket.map(etiketAdi).join(", ")}`);
  }
  const sinif = a.kitap?.sinif;
  if (sinif && sinif === b.kitap?.sinif) {
    puan += 1.5;
    nedenler.push(`Aynı alan: ${SINIF_ADLARI[sinif] ?? `sınıf ${sinif}`}`);
  }
  if (a.category && a.category === b.category) puan += 1;
  if (a.kitap && b.kitap) puan += 0.5;
  return { puan, nedenler };
}

/** Eşiği geçen ilgili yazılar: aynı dilde, kendisi hariç; puana, eşitlikte yeniliğe göre. */
export function ilgiliYazilar<T extends IlgiliAday>(yazi: T, adaylar: T[], adet = 3): IlgiliSonuc<T>[] {
  return adaylar
    .filter((p) => p.id !== yazi.id && p.data.lang === yazi.data.lang)
    .map((p) => ({ yazi: p, ...ilgiPuani(yazi.data, p.data) }))
    .filter((x) => x.puan >= ILGILI_ESIK)
    .sort((a, b) => b.puan - a.puan || b.yazi.data.pubDate.valueOf() - a.yazi.data.pubDate.valueOf())
    .slice(0, adet);
}

/** Sıradaki kitap: eşiği geçen, en yüksek puanlı kitap yazısı (yoksa undefined). */
export function siradakiKitap<T extends IlgiliAday>(yazi: T, adaylar: T[]): IlgiliSonuc<T> | undefined {
  return ilgiliYazilar(
    yazi,
    adaylar.filter((p) => p.data.kitap),
    1,
  )[0];
}
