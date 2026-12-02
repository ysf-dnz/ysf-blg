import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ILGILI_ESIK, ilgiPuani, ilgiliYazilar, siradakiKitap, yazarlar } from "@/lib/ilgili.ts";

// Ortak örnek: kitap-reels araclar/bag.mjs aynı dosyanın kopyasıyla aynı sırayı bekler (kural iki yerde, kayma olmasın)
const ornek = JSON.parse(readFileSync(new URL("./veri/ilgili-ornek.json", import.meta.url), "utf8"));
type Y = { id: string; data: { lang: string; tags: string[]; pubDate: Date; category?: string; kitap?: { ad: string; yazar: string; sinif?: number } } };
const tarihli = (y: { id: string; data: Record<string, unknown> }): Y => ({ id: y.id, data: { ...(y.data as Y["data"]), pubDate: new Date(y.data.pubDate as string) } });
const ana = tarihli(ornek.ana);
const adaylar: Y[] = ornek.adaylar.map(tarihli);

describe("ilgili yazılar kuralı (lib/ilgili.ts)", () => {
  it("ortak örnek: sıra, puan ve nedenler", () => {
    const sonuc = ilgiliYazilar(ana, adaylar, 10);
    expect(sonuc.map((x) => x.yazi.id)).toEqual(ornek.beklenen.ilgili10);
    expect(ilgiliYazilar(ana, adaylar).map((x) => x.yazi.id)).toEqual(ornek.beklenen.ilgili3);
    for (const x of sonuc) {
      expect(x.puan).toBe(ornek.beklenen.puanlar[x.yazi.id]);
      expect(x.nedenler).toEqual(ornek.beklenen.nedenler[x.yazi.id]);
    }
    for (const id of ornek.beklenen.ilgiliDegil) expect(sonuc.some((x) => x.yazi.id === id)).toBe(false);
  });
  it("yalnız 'kitap' etiketini paylaşan iki kitap ilgili değildir (eşiğin altında)", () => {
    const a = { lang: "tr", tags: ["kitap", "x"], pubDate: new Date(), category: "ai", kitap: { ad: "A", yazar: "Y1" } };
    const b = { lang: "tr", tags: ["kitap", "y"], pubDate: new Date(), category: "kisisel", kitap: { ad: "B", yazar: "Y2" } };
    expect(ilgiPuani(a, b).puan).toBeLessThan(ILGILI_ESIK);
  });
  it("yazar adı: büyük-küçük harf ve Türkçe harf farkı gözetilmez, ortak yazar listeden bulunur", () => {
    expect(yazarlar("İlber Ortaylı ve Ken Kousen")).toEqual(["ilber ortayli", "ken kousen"]);
    const a = { lang: "tr", tags: [], pubDate: new Date(), kitap: { ad: "A", yazar: "İLBER ORTAYLI" } };
    const b = { lang: "tr", tags: [], pubDate: new Date(), kitap: { ad: "B", yazar: "Craig Walls, ilber ortaylı" } };
    expect(ilgiPuani(a, b)).toEqual({ puan: 5.5, nedenler: ["Aynı yazar: İLBER ORTAYLI"] });
  });
  it("sıradaki kitap yalnız kitap yazısından ve eşiği geçenden seçilir", () => {
    expect(siradakiKitap(ana, adaylar)?.yazi.id).toBe(ornek.beklenen.siradaki);
    expect(siradakiKitap(ana, adaylar.filter((x) => !x.data.kitap))).toBeUndefined();
    const zayif = adaylar.filter((x) => ["tr/yalniz-kitap", "tr/ayni-kategori"].includes(x.id));
    expect(siradakiKitap(ana, zayif)).toBeUndefined();
  });
  it("eşitlikte yeni yazı önce; kendisi ve başka dil hiç gelmez", () => {
    const sonuc = ilgiliYazilar(ana, adaylar, 10).map((x) => x.yazi.id);
    expect(sonuc.indexOf("tr/ayni-sinif")).toBeLessThan(sonuc.indexOf("tr/bir-etiket-yazi"));
    expect(sonuc).not.toContain("tr/ana");
    expect(sonuc).not.toContain("en/baska-dil");
  });
});
