import { describe, expect, it } from "vitest";
import { hamYaziListedeMi, listedeMi } from "@/lib/liste.ts";
import { bosuAt } from "@/lib/bos-alan.ts";
import { ilgiliYazilar } from "@/lib/ilgili.ts";

describe("listedeMi (liste dışı yayının tek kapısı)", () => {
  it("alan yoksa ya da true ise listede", () => {
    expect(listedeMi({})).toBe(true);
    expect(listedeMi({ liste: true })).toBe(true);
  });
  it("liste: false listede değil", () => {
    expect(listedeMi({ liste: false })).toBe(false);
    expect(listedeMi({ liste: "false" })).toBe(false);
  });
});

describe("hamYaziListedeMi (site haritası ve llms.txt için ham frontmatter)", () => {
  const yazi = (fm: string) => `---\ntitle: "X"\n${fm}\n---\n\nGövde\nliste: false\n`;
  it("liste: false satırını okur", () => {
    expect(hamYaziListedeMi(yazi("liste: false"))).toBe(false);
    expect(hamYaziListedeMi(yazi('liste: "false"'))).toBe(false);
  });
  it("alan yoksa ya da true ise listede; gövdedeki metin sayılmaz", () => {
    expect(hamYaziListedeMi(yazi("draft: false"))).toBe(true);
    expect(hamYaziListedeMi(yazi("liste: true"))).toBe(true);
  });
  it("girintili (iç nesnedeki) liste anahtarı üst düzey sayılmaz", () => {
    expect(hamYaziListedeMi(yazi("kitap:\n  liste: false"))).toBe(true);
  });
});

describe("bosuAt (yönetim panelinin boş değerleri)", () => {
  it("boş metin, null, boş nesne ve boş dizi yok sayılır", () => {
    expect(bosuAt("")).toBeUndefined();
    expect(bosuAt(null)).toBeUndefined();
    expect(bosuAt({ ad: "", yazar: "", yil: null })).toBeUndefined();
    expect(bosuAt([])).toBeUndefined();
    expect(bosuAt([{ soru: "", cevap: "" }])).toBeUndefined();
  });
  it("dolu alanlar korunur, boş olanlar düşer", () => {
    expect(bosuAt({ ad: "Kitap", yazar: "Y", yayinevi: "" })).toEqual({ ad: "Kitap", yazar: "Y" });
    expect(bosuAt("CONTEXT")).toBe("CONTEXT");
    expect(bosuAt(false)).toBe(false);
  });
});

describe("ilgiliYazilar", () => {
  const y = (id: string, tags: string[], gun: number, lang = "tr") => ({
    id,
    data: { lang, tags, pubDate: new Date(2026, 0, gun) },
  });
  it("kendisini ve başka dili atar; yalnız genel 'kitap' etiketi ilgili saymaz (2 Aralık 2026 kuralı, lib/ilgili.ts)", () => {
    const ana = y("a", ["kitap", "llm"], 1);
    const adaylar = [ana, y("b", ["kitap"], 5), y("c", ["kitap", "llm"], 2), y("d", ["diger"], 9), y("e", ["kitap"], 7), y("f", ["kitap"], 6), y("g", ["kitap", "llm"], 8, "en")];
    expect(ilgiliYazilar(ana, adaylar).map((p) => p.yazi.id)).toEqual(["c"]);
  });
});
