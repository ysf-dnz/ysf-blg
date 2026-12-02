import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import Teslimat from "@/components/mdx/Teslimat.astro";
import Podcast from "@/components/mdx/Podcast.astro";
import Slaytlar from "@/components/mdx/Slaytlar.astro";
import SSS from "@/components/mdx/SSS.astro";

const render = async (c: Parameters<AstroContainer["renderToString"]>[0], props: Record<string, unknown>) =>
  (await AstroContainer.create()).renderToString(c, { props });

describe("Teslimat", () => {
  it("görsel, başlık ve indirme bağlantısı; boyutlar belli", async () => {
    const html = await render(Teslimat, { baslik: "Harita", gorsel: "/a/harita.webp" });
    expect(html).toContain('src="/a/harita.webp"');
    expect(html).toContain('alt="Harita"');
    expect(html).toMatch(/download="harita\.webp"/);
    expect(html).toContain('width="1080"');
    expect(html).toContain("Haritayı indir");
  });
});

describe("Podcast", () => {
  it("ses dosyası sayfa açılırken inmez, süre mm:ss", async () => {
    const html = await render(Podcast, { url: "https://x.test/p.mp3", sureSn: 612 });
    expect(html).toContain('preload="none"');
    expect(html).toContain("10:12");
    expect(html).toContain('datetime="PT612S"');
  });
  it("süresiz de çalışır", async () => {
    const html = await render(Podcast, { url: "/p.mp3" });
    expect(html).toContain("<audio");
    expect(html).not.toContain("Süre:");
  });
});

describe("Slaytlar", () => {
  it("ilki dışında tembel yükler, boyutlar belli", async () => {
    const html = await render(Slaytlar, { gorseller: ["/1.webp", "/2.webp", "/3.webp"] });
    expect(html.match(/loading="lazy"/g)?.length).toBe(2);
    expect(html.match(/width="1280"/g)?.length).toBe(3);
    expect(html).toContain("Slayt 3 / 3");
    expect(html).toContain("overflow-x-auto");
  });
  it("boş listede hiçbir şey basmaz", async () => {
    expect(await render(Slaytlar, { gorseller: [] })).not.toContain("<img");
  });
});

describe("SSS", () => {
  it("soruları basar ve FAQPage yapılandırılmış verisi üretir", async () => {
    const html = await render(SSS, { sorular: [{ soru: "Kimin için?", cevap: "Mühendisler için." }] });
    expect(html).toContain("<details");
    expect(html).toContain("Kimin için?");
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]!);
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity[0].acceptedAnswer.text).toBe("Mühendisler için.");
  });
  it("metin </script> ile bloktan kaçamaz", async () => {
    const html = await render(SSS, { sorular: [{ soru: "x", cevap: "</script><b>kac</b>" }] });
    expect(html).not.toContain("</script><b>");
    expect(html).toContain("\\u003c/script>");
  });
});
