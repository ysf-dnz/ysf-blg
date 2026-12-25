import { describe, expect, it } from "vitest";
import { bloklaraAyir } from "@/features/ai/cevap.ts";
import { adaylariSec, duzeyIpucu } from "@/lib/ai/aday.ts";
import { ara, dizinKur, konuVarMi, sadelestir, type Parca } from "@/lib/ai/dizin.ts";
import type { KitapKaydi } from "@/lib/ai/icerik.ts";
import { onerCoz, onerMesaji, sorMesaji, yaziCoz } from "@/lib/ai/istem.ts";
import { alinti, bolumlereBol, mdxDuzMetin, parcala } from "@/lib/ai/metin.ts";

const parca = (kaynakId: string, metin: string, ek: Partial<Parca> = {}): Parca => ({ tur: "yazi", baslik: kaynakId, url: `/yazilar/${kaynakId}`, metin, kaynakId, ...ek });
const dizin = dizinKur([
  parca("ovgu", "Çocuğa zekâsı için değil, gösterdiği çaba için övgü ver. Övgünün türü çocuğun davranışını değiştirir."),
  parca("ajan", "Yapay zekâ ajanlarının yetkileri dar tutulur. Ajan her adımda günlüğe yazar."),
  parca("rag", "RAG sistemi belgeyi parçalara böler. Parça kötü bölünürse belge bulunamaz."),
  parca("rag", "RAG sisteminde ikinci neden sorgunun belgeden farklı sözcükler kullanmasıdır."),
  parca("rag", "RAG sistemi için üçüncü neden eski dizindir."),
]);

describe("dizin: Türkçe ön ek araması", () => {
  it("ekli ve aksansız yazım aynı kökü bulur", () => {
    expect(ara(dizin, "ovguler")[0]!.parca.kaynakId).toBe("ovgu");
    expect(ara(dizin, "AJANLARINDAN")[0]!.parca.kaynakId).toBe("ajan");
    expect(sadelestir("İSTANBUL ığdır ŞÖÇÜ")).toBe("istanbul igdir socu");
  });
  it("sitede olmayan konu bulunmuş sayılmaz: Claude'a hiç gidilmez", () => {
    for (const s of ["Bitcoin fiyatı", "merhaba nasılsın", "fenerbahçe maçı", ""]) expect(konuVarMi(ara(dizin, s)), s).toBe(false);
    expect(konuVarMi(ara(dizin, "RAG sistemi belgeyi neden böler?"))).toBe(true);
  });
  it("aynı kaynaktan en çok `kaynakBasi` parça gelir", () => {
    expect(ara(dizin, "RAG sistemi", { kaynakBasi: 2 }).filter((b) => b.parca.kaynakId === "rag")).toHaveLength(2);
  });
});

describe("metin: MDX → düz metin", () => {
  it("bileşen, bağlantı ve biçim işaretleri gider, metin kalır", () => {
    expect(mdxDuzMetin('import X from "y";\n<Callout tip="not">**Kalın** ve [bağ](https://a.b)</Callout>')).toBe("Kalın ve bağ");
  });
  it("h2 bölümleri ayrılır; kod bloğundaki ## başlık sayılmaz", () => {
    const b = bolumlereBol("giriş\n\n## Bir\nmetin\n```md\n## kod\n```\n## İki\nson");
    expect(b.map((x) => x.baslik)).toEqual([undefined, "Bir", "İki"]);
  });
  it("parça sınırı aşılmaz ve metin kaybolmaz", () => {
    const uzun = Array.from({ length: 60 }, (_, i) => `Cümle ${i} burada biter.`).join(" ");
    const p = parcala(uzun, 200);
    expect(Math.max(...p.map((x) => x.length))).toBeLessThanOrEqual(200);
    expect(p.join(" ").match(/Cümle \d+/g)).toHaveLength(60);
  });
  it("alıntı aranan sözcüğün çevresinden alınır", () => {
    const m = `${"Dolgu cümlesi burada. ".repeat(20)}Aranan övgü tam burada geçiyor. ${"Sonrası uzar. ".repeat(20)}`;
    const a = alinti(m, ["ovgu"], sadelestir);
    expect(a).toContain("övgü");
    expect(a.length).toBeLessThan(240);
  });
});

const kitap = (id: string, ad: string, ek: Partial<KitapKaydi> = {}): KitapKaydi => ({ id, ad, asilAd: ad, alan: "yazilim", alanAdi: "Yazılım", url: `/kutuphane/kitap/${id}`, notVar: false, ...ek });

describe("kitap önerisi", () => {
  const liste = [kitap("a", "Python'a Giriş"), kitap("b", "Python Internals"), kitap("c", "Zihniyet", { alan: "gelisim", alanAdi: "Gelişim", notVar: true })];
  const raf = dizinKur(liste.map((k) => parca(k.id, k.alanAdi, { tur: "kitap", baslik: k.ad, url: k.url })));
  const harita = new Map(liste.map((k) => [k.id, k]));
  it("düzeye uyan kitap öne geçer", () => {
    expect(duzeyIpucu(liste[0]!)).toBe("baslangic");
    expect(adaylariSec(raf, harita, { konu: "python", seviye: "baslangic" }).map((k) => k.id)).toEqual(["a", "b"]);
    expect(adaylariSec(raf, harita, { konu: "python", seviye: "ileri" }).map((k) => k.id)).toEqual(["b", "a"]);
    expect(adaylariSec(raf, harita, { konu: "", alan: "gelisim", seviye: "orta" }).map((k) => k.id)).toEqual(["c"]);
  });
  it("modelin uydurduğu ya da yinelediği numara düşer", () => {
    const v = onerCoz({ yol: [{ no: 2, neden: "x" }, { no: 9, neden: "yok" }, { no: 2, neden: "yine" }, { no: 1.5, neden: "z" }], not: "n" }, liste)!;
    expect(v.yol.map((x) => x.kitap.id)).toEqual(["b"]);
    expect(onerCoz({ yol: "bozuk" }, liste)).toBeNull();
    expect(onerCoz(null, liste)).toBeNull();
  });
  it("istek mesajında yalnız künye vardır", () => {
    const m = onerMesaji({ konu: "python", seviye: "orta" }, liste);
    expect(m).toContain("1. Python'a Giriş · Yazılım");
    expect(m).toContain("3. Zihniyet · Gelişim · sitede notu ya da yazısı var");
    expect(m).not.toContain("/kutuphane/");
  });
});

describe("soru mesajı ve yanıt denetimi", () => {
  it("her kaynak atıf açık search_result bloğudur; künye kaydı öyle etiketlenir", () => {
    const [m] = sorMesaji("soru?", [{ parca: parca("x", "metin"), puan: 1, kapsam: 1 }, { parca: parca("k", "Yazılım", { tur: "kitap" }), puan: 1, kapsam: 1 }], "önceki?");
    const b = m!.content as { type: string; title?: string; citations?: object; text?: string }[];
    expect(b.map((x) => x.type)).toEqual(["search_result", "search_result", "text"]);
    expect(b.slice(0, 2).every((x) => JSON.stringify(x.citations) === '{"enabled":true}')).toBe(true);
    expect(b[1]!.title).toContain("yalnız künye kaydı");
    expect(b[2]!.text).toContain("önceki?");
  });
  it("quiz: dört ayrı seçeneği ve geçerli cevabı olmayan soru düşer, iki sorudan az kalırsa yanıt sayılmaz", () => {
    const s = (ek = {}) => ({ soru: "S", secenekler: ["a", "b", "c", "d"], dogru: 1, aciklama: "n", ...ek });
    expect(yaziCoz("quiz", { sorular: [s(), s(), s({ dogru: 4 }), s({ secenekler: ["a", "a", "b", "c"] })] })).toEqual({ sorular: [s(), s()] });
    expect(yaziCoz("quiz", { sorular: [s()] })).toBeNull();
    expect(yaziCoz("ozet", { ana: "A", maddeler: ["b", " "], yarin: "" })).toEqual({ ana: "A", maddeler: ["b"], yarin: "" });
    expect(yaziCoz("ozet", undefined)).toBeNull();
  });
});

describe("cevap: akan metin → blok", () => {
  it("paragraf, madde, kalın ve atıf ayrılır; atıf cümlesinin satırında kalır", () => {
    expect(bloklaraAyir([{ d: "İlk **önemli** cümle.\n\n" }, { no: 1 }, { d: "- bir\n- iki" }, { no: 2 }])).toEqual([
      { tur: "p", satir: [{ metin: "İlk " }, { metin: "önemli", kalin: true }, { metin: " cümle." }, { no: 1 }] },
      { tur: "ul", maddeler: [[{ metin: "bir" }], [{ metin: "iki" }, { no: 2 }]] },
    ]);
  });
  it("etiket metin olarak kalır, art arda aynı atıf bir kez yazılır", () => {
    expect(bloklaraAyir([{ d: "<img src=x>" }, { no: 1 }, { no: 1 }])).toEqual([{ tur: "p", satir: [{ metin: "<img src=x>" }, { no: 1 }] }]);
    expect(bloklaraAyir([])).toEqual([]);
  });
});
