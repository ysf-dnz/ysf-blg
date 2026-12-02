import { describe, expect, it } from "vitest";
import { dmGelisiMi, kampanyaAnahtari, olayGovdesi, olaySayilirMi, OLAY_ADRESI } from "@/lib/olcum.ts";

describe("kitap yazısı sayaçları (lib/olcum.ts)", () => {
  it("kampanya anahtarı Reel kodunun sade harfli hali (kitap-reels paketle.mjs ile aynı kural)", () => {
    expect(kampanyaAnahtari("GÖKDELEN")).toBe("GOKDELEN");
    expect(kampanyaAnahtari("SİSTEM")).toBe("SISTEM");
    expect(kampanyaAnahtari("ÇĞİÖŞÜ")).toBe("CGIOSU");
    expect(kampanyaAnahtari("CONTEXT")).toBe("CONTEXT");
    expect(kampanyaAnahtari(undefined)).toBeUndefined();
    expect(kampanyaAnahtari("")).toBeUndefined();
    expect(kampanyaAnahtari("A".repeat(25))).toBeUndefined();
  });
  it("gövde yalnız hesap, anahtar, tür ve dm işareti taşır; açılışta dm yok", () => {
    expect(JSON.parse(olayGovdesi("GOKDELEN", "acilis", true))).toEqual({ h: "yusufdeniz", a: "GOKDELEN", t: "acilis" });
    expect(JSON.parse(olayGovdesi("GOKDELEN", "indirme", true))).toEqual({ h: "yusufdeniz", a: "GOKDELEN", t: "indirme", dm: true });
    expect(JSON.parse(olayGovdesi("GOKDELEN", "katil", false))).toEqual({ h: "yusufdeniz", a: "GOKDELEN", t: "katil", dm: false });
    expect(new TextEncoder().encode(olayGovdesi("A".repeat(24), "indirme", true)).length).toBeLessThanOrEqual(256);
  });
  it("yalnız canlı alan adında ve GPC kapalıyken gönderilir", () => {
    expect(olaySayilirMi("yusufdeniz.com")).toBe(true);
    expect(olaySayilirMi("www.yusufdeniz.com")).toBe(true);
    expect(olaySayilirMi("yusufdeniz.com", true)).toBe(false);
    for (const a of ["localhost", "127.0.0.1", "ysf-blog-git-x-yusufdeniz-projects.vercel.app", "ysf-blog.vercel.app"]) expect(olaySayilirMi(a)).toBe(false);
    expect(OLAY_ADRESI).toBe("https://ig-yorum-dm.vercel.app/api/olay");
  });
  it("DM gelişi: #harita ve yeni gezinti; yenileme ve geri/ileri sayılmaz", () => {
    expect(dmGelisiMi("#harita", "navigate")).toBe(true);
    expect(dmGelisiMi("#harita", "push")).toBe(true);
    expect(dmGelisiMi("#harita", undefined)).toBe(true);
    for (const t of ["reload", "back_forward", "traverse"]) expect(dmGelisiMi("#harita", t)).toBe(false);
    expect(dmGelisiMi("", "navigate")).toBe(false);
    expect(dmGelisiMi("#yarin-sabah-ne-yapmali", "navigate")).toBe(false);
  });
});
