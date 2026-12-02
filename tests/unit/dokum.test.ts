import { describe, expect, it } from "vitest";
import { bolumAraliklari, bolumlereAyir, dokumMarkdown, isoSure, sesNesnesi, sureMetni } from "@/lib/dokum.ts";

const bolumler = [
  { sn: 0, baslik: "Giriş" },
  { sn: 99, baslik: "İkinci" },
  { sn: 1248, baslik: "Son" },
];

describe("sesli özetin bölümleri ve dökümü (lib/dokum.ts)", () => {
  it("süre biçimleri", () => {
    expect(sureMetni(0)).toBe("0:00");
    expect(sureMetni(99)).toBe("1:39");
    expect(sureMetni(1465)).toBe("24:25");
    expect(sureMetni(3725)).toBe("1:02:05");
    expect(isoSure(1465)).toBe("PT24M25S");
    expect(isoSure(3600)).toBe("PT1H");
    expect(isoSure(60)).toBe("PT1M");
    expect(isoSure(0)).toBe("PT0S");
  });
  it("aralıklar: her bölüm sonrakinin başında, sonuncusu sesin sonunda biter", () => {
    expect(bolumAraliklari([bolumler[2]!, bolumler[0]!, bolumler[1]!], 1465).map((b) => [b.sn, b.son])).toEqual([[0, 99], [99, 1248], [1248, 1465]]);
    expect(bolumAraliklari(bolumler).at(-1)!.son).toBeNull();
  });
  it("paragraflar bölümlere dağılır; bölümsüzde tek grup", () => {
    const p = [{ sn: 0, metin: "a" }, { sn: 98, metin: "b" }, { sn: 99, metin: "c" }, { sn: 1300, metin: "d" }];
    expect(bolumlereAyir(p, bolumler).map((g) => [g.bolum?.sn, g.paragraflar.map((x) => x.metin).join("")])).toEqual([[0, "ab"], [99, "c"], [1248, "d"]]);
    expect(bolumlereAyir(p, [])).toEqual([{ bolum: null, paragraflar: p }]);
  });
  it("AudioObject: süre, dil, bölümler Clip olarak; yazıya bağ", () => {
    const s = sesNesnesi({ ad: "Kitap: sesli özet", url: "https://o.test/p.mp3", sureSn: 1465, dil: "tr", bolumler, sayfa: "https://o.test/yazilar/x/dokum", yazi: { url: "https://o.test/yazilar/x", baslik: "X" } });
    expect(s["@type"]).toBe("AudioObject");
    expect(s.duration).toBe("PT24M25S");
    expect(s.encodingFormat).toBe("audio/mpeg");
    expect(s.hasPart).toEqual([
      { "@type": "Clip", name: "Giriş", startOffset: 0, endOffset: 99 },
      { "@type": "Clip", name: "İkinci", startOffset: 99, endOffset: 1248 },
      { "@type": "Clip", name: "Son", startOffset: 1248, endOffset: 1465 },
    ]);
    expect(s.isPartOf).toEqual({ "@type": "BlogPosting", url: "https://o.test/yazilar/x", headline: "X" });
    expect(sesNesnesi({ ad: "a", url: "u", dil: "tr" })).not.toHaveProperty("hasPart");
  });
  it("ham markdown: başlık, üretim notu, bölümler ve zamanlı paragraflar", () => {
    const md = dokumMarkdown([{ sn: 0, metin: "Merhaba." }, { sn: 120, metin: "Sonra." }], bolumler.slice(0, 2));
    expect(md).toContain("## Sesli özetin dökümü");
    expect(md).toContain("kitabın yerine geçmez");
    expect(md).toContain("### 0:00 Giriş");
    expect(md).toContain("[2:00] Sonra.");
    expect(md.indexOf("### 1:39 İkinci")).toBeLessThan(md.indexOf("[2:00] Sonra."));
  });
});
