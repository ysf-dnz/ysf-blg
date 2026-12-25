/**
 * Site içi anlam aramasının sade hâli: Türkçe için kök yerine ÖN EK eşleyen BM25 dizini. Saf modül
 * (astro:content yok, birim sınanır). Dış hizmet ve vektör veri tabanı yok: içerik birkaç MB, dizin sunucu
 * örneği başına bir kez bellekte kurulur (icerik.ts), sayfa görüntülemede hiç çalışmaz.
 *
 * Ön ek kuralı: Türkçe sondan eklemeli ("ajan", "ajanlar", "ajanların"). Uzun sözcük ilk 5 harfiyle dizine
 * girer; "ajan" gibi kısa kök de tutsun diye 4 harflik ön ek düşük ağırlıkla eklenir.
 */
export interface Parca {
  /** Kaynağın türü: kaynak kartında okura söylenir */
  tur: "yazi" | "dokum" | "kitap-notu" | "kitap";
  baslik: string;
  /** Kaynağın içindeki bölüm başlığı */
  bolum?: string;
  /** Site içi adres (varsa bölüm çapasıyla) */
  url: string;
  metin: string;
  /** Aynı kaynağın parçaları (çeşitlilik freni) */
  kaynakId: string;
}

export interface Bulgu {
  parca: Parca;
  puan: number;
  /** Sorgudaki anlamlı sözcüklerin (idf ağırlıklı) ne kadarı bu parçada geçiyor: 0..1 */
  kapsam: number;
}

const HARF: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

/** Karşılaştırma için sade biçim: küçük harf, aksansız */
export function sadelestir(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .normalize("NFC")
    .replace(/[çğıöşü]/g, (h) => HARF[h]!)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Kısa ama anlam taşıyan sözcükler (öbür 1-2 harfliler ek ya da bağlaçtır) */
const KISA = new Set(["ai", "go", "ml", "ux", "ui", "bi", "js", "c++", "c#", "r"]);

/** Soruyu soru yapan ama konuyu taşımayan sözcükler (sade biçimde) */
const DURAK = new Set(
  ("acaba ama ancak bana bazi belki ben beni benim bile bir biri birkac biz bize bizim bu buna bunda bundan bunlar bunu " +
    "bunun burada cok cunku daha dair defa degil diye dolayi en eger fakat falan filan gibi gore hakkinda hangi hangisi " +
    "hani hatta hem henuz hep hepsi her herhangi hic icin icinde ile ilgili ise iste kadar karsi kendi kez kim kime kimi " +
    "mi mu nasil nasildir ne neden nedir neler nelerdir nerede nereden nereye neyi nicin niye olan olarak oldu olmak olsa olur " +
    "onlar onu onun orada oysa pek sadece sana sanki sen seni senin siz sizin sonra sey seyi soyle su sunu tum tumu " +
    "uzere var ve veya ya yani yine yok zaten " +
    "anlat anlatir anlatiyor acikla aciklar soyler misin musun misiniz midir mudur lazim istiyorum isterim ister oner onerir " +
    "onerin onerirsin yapilir yapmali yapmaliyim yapabilirim yapmak yapilmali demek olabilir gerekir gerekiyor var merhaba selam nasilsin tesekkurler iyi kitap kitabi kitaplar kitabin yazi yazisi yaziyor diyor site sitede " +
    "the of and for with from what how why who which is are does").split(/\s+/),
);

/** Aynı kavramın iki yazımı: sorguya eklenir, dizine değil */
const ESLER: [RegExp, string][] = [
  [/\b(ai|yz)\b/, "yapay zeka"],
  [/\byapay zeka\b/, "ai"],
  [/\bmakine ogren/, "machine learning"],
  [/\bderin ogren/, "deep learning"],
  [/\bveri bilim/, "data science"],
  [/\bprompt/, "istem"],
  [/\bistem\b/, "prompt"],
  [/\b(ajan|agent)/, "ajan agent"],
];

export function sozcukler(metin: string): string[] {
  return (sadelestir(metin).match(/c\+\+|c#|[a-z0-9]+/g) ?? []).filter((w) => (w.length > 2 || KISA.has(w)) && !DURAK.has(w));
}

/** Sözcüğün dizin terimleri ve ağırlıkları */
function terimler(w: string): [string, number][] {
  if (w.length <= 3) return [[w, 1]];
  const kok = w.slice(0, 5);
  const kisa = w.slice(0, 4);
  return kok === kisa ? [[kok, 1]] : [[kok, 1], [kisa, 0.3]];
}

export interface Dizin {
  parcalar: Parca[];
  /** terim → [parça sırası, ağırlıklı sıklık] */
  liste: Map<string, [number, number][]>;
  uzunluk: number[];
  ortalama: number;
}

/** Başlıktaki sözcük gövdedekinden değerli */
const BASLIK_CARPANI = 3;
const BOLUM_CARPANI = 2;

export function dizinKur(parcalar: Parca[]): Dizin {
  const liste: Dizin["liste"] = new Map();
  const uzunluk: number[] = [];
  parcalar.forEach((p, i) => {
    const siklik = new Map<string, number>();
    const ekle = (metin: string, carpan: number) => {
      const ws = sozcukler(metin);
      for (const w of ws) for (const [t, a] of terimler(w)) siklik.set(t, (siklik.get(t) ?? 0) + a * carpan);
      return ws.length;
    };
    ekle(p.baslik, BASLIK_CARPANI);
    if (p.bolum) ekle(p.bolum, BOLUM_CARPANI);
    uzunluk.push(ekle(p.metin, 1) + 1);
    for (const [t, s] of siklik) {
      const l = liste.get(t);
      if (l) l.push([i, s]);
      else liste.set(t, [[i, s]]);
    }
  });
  return { parcalar, liste, uzunluk, ortalama: uzunluk.reduce((a, b) => a + b, 0) / Math.max(uzunluk.length, 1) };
}

const K1 = 1.4;
const B = 0.6;
/** Konuşma dökümü yazıdan daha dağınık: eşitlikte yazı öne geçsin */
const TUR_CARPANI: Record<Parca["tur"], number> = { yazi: 1, "kitap-notu": 0.95, kitap: 1, dokum: 0.75 };

export function ara(dizin: Dizin, sorgu: string, { adet = 8, kaynakBasi = 3 }: { adet?: number; kaynakBasi?: number } = {}): Bulgu[] {
  const asil = [...new Set(sozcukler(sorgu))];
  if (!asil.length) return [];
  const sade = sadelestir(sorgu);
  const ekler = [...new Set(ESLER.filter(([re]) => re.test(sade)).flatMap(([, e]) => sozcukler(e)))].filter((w) => !asil.includes(w));
  const N = dizin.parcalar.length;
  const idf = (t: string) => {
    const n = dizin.liste.get(t)?.length ?? 0;
    return Math.log(1 + (N - n + 0.5) / (n + 0.5));
  };
  const puan = new Map<number, number>();
  const tutan = new Map<number, number>();
  let toplam = 0;
  const say = (w: string, carpan: number, kapsamda: boolean) => {
    const ts = terimler(w);
    const agirlik = idf(ts[0]![0]);
    if (kapsamda) toplam += agirlik;
    const gorulen = new Map<number, number>();
    for (const [t, a] of ts) {
      const i = idf(t);
      for (const [p, s] of dizin.liste.get(t) ?? []) {
        const tf = (s * (K1 + 1)) / (s + K1 * (1 - B + (B * dizin.uzunluk[p]!) / dizin.ortalama));
        puan.set(p, (puan.get(p) ?? 0) + i * tf * a * carpan);
        gorulen.set(p, Math.max(gorulen.get(p) ?? 0, a === 1 ? 1 : 0.4));
      }
    }
    if (kapsamda) for (const [p, k] of gorulen) tutan.set(p, (tutan.get(p) ?? 0) + agirlik * k);
  };
  for (const w of asil) say(w, 1, true);
  for (const w of ekler) say(w, 0.4, false);

  const sirali = [...puan]
    .map(([p, s]): Bulgu => {
      const parca = dizin.parcalar[p]!;
      const kapsam = toplam ? (tutan.get(p) ?? 0) / toplam : 0;
      return { parca, kapsam, puan: s * TUR_CARPANI[parca.tur] * (0.5 + 0.5 * kapsam) };
    })
    .sort((a, b) => b.puan - a.puan);
  const sayac = new Map<string, number>();
  const sonuc: Bulgu[] = [];
  for (const b of sirali) {
    const n = sayac.get(b.parca.kaynakId) ?? 0;
    if (n >= kaynakBasi) continue;
    sayac.set(b.parca.kaynakId, n + 1);
    sonuc.push(b);
    if (sonuc.length >= adet) break;
  }
  return sonuc;
}

/**
 * Sorunun konusu sitede var mı? En iyi parçalar sorudaki anlamlı sözcüklerin yeterince büyük bölümünü
 * taşımıyorsa Claude'a hiç gidilmez: "bulamadım" denir (uydurma cevap ve boşa ücret olmasın).
 */
export const KAPSAM_ESIGI = 0.45;
export const konuVarMi = (b: Bulgu[]) => b.some((x) => x.kapsam >= KAPSAM_ESIGI);
