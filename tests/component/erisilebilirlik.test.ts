import { readdirSync, readFileSync } from "node:fs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import PostCard from "@/features/posts/PostCard.astro";
import SearchModal from "@/features/search/SearchModal.astro";

const render = async (c: Parameters<AstroContainer["renderToString"]>[0], props: Record<string, unknown> = {}) =>
  (await AstroContainer.create()).renderToString(c, { props });
const kaynak = (yol: string) => readFileSync(new URL(`../../src/${yol}`, import.meta.url), "utf8");

const yazi = {
  id: "ornek-yazi",
  collection: "posts",
  body: "Bir iki üç dört beş.",
  data: {
    title: "Örnek yazı",
    description: "Kısa açıklama",
    pubDate: new Date("2026-12-01T00:00:00Z"),
    lang: "tr",
    category: "ai",
    tags: [],
  },
};

/** WCAG karşıtlık oranı: iki onaltılık renk arasında */
function karsitlik(a: string, b: string): number {
  const parlaklik = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [ust, alt] = [parlaklik(a), parlaklik(b)].sort((x, y) => y - x);
  return (ust + 0.05) / (alt + 0.05);
}

describe("Yazı kartı: başlık seviyesi", () => {
  it("varsayılan h3: kart bir h2 bölümünün altında durur (ana sayfa)", async () => {
    const html = await render(PostCard, { post: yazi });
    expect(html).toMatch(/<h3[^>]*>\s*<a href="\/yazilar\/ornek-yazi"/);
    expect(html).not.toContain("<h2");
  });
  it('baslik="h2": kart doğrudan h1\'in altındaysa seviye atlanmaz (arşiv, kategori)', async () => {
    const html = await render(PostCard, { post: yazi, baslik: "h2" });
    expect(html).toMatch(/<h2[^>]*>\s*<a href="\/yazilar\/ornek-yazi"/);
    expect(html).not.toContain("<h3");
  });
  it("arşiv görünümü kartları h2 ile basar", () => {
    expect(kaynak("features/posts/ArchiveView.astro")).toContain('<PostCard post={post} baslik="h2" />');
  });
});

describe("Vurgu yüzeyindeki metin: accent-strong", () => {
  const css = kaynak("styles/global.css");
  const renk = (ad: string) => css.match(new RegExp(`--color-${ad}:\\s*(#[0-9a-f]{6})`))![1];
  it("açık temada accent-soft üstünde AA karşıtlığı (4,5:1) tutar; accent tutmuyordu", () => {
    expect(css).toMatch(/:root \{[^}]*--accent-strong: var\(--color-cini-700\);/);
    expect(css).toContain("--color-accent-strong: var(--accent-strong);");
    expect(karsitlik(renk("cini-700"), renk("cini-100"))).toBeGreaterThanOrEqual(4.5);
    expect(karsitlik(renk("cini-600"), renk("cini-100"))).toBeLessThan(4.5);
  });
  it("koyu temada da tutar", () => {
    expect(css).toMatch(/\[data-theme="dark"\] \{[^}]*--accent-strong: var\(--color-cini-400\);/);
    expect(karsitlik(renk("cini-400"), renk("cini-950"))).toBeGreaterThanOrEqual(4.5);
  });
  it("seçili kategori hapı ve yazı sayfasındaki kategori etiketi bu rengi kullanır", () => {
    const arsiv = kaynak("features/posts/ArchiveView.astro");
    expect(arsiv.match(/bg-accent-soft font-semibold text-accent-strong"/g)?.length).toBe(2);
    expect(arsiv).not.toMatch(/bg-accent-soft font-semibold text-accent"/);
    expect(kaynak("layouts/PostLayout.astro")).toMatch(/bg-accent-soft[^"]*text-accent-strong"\s+data-pagefind-filter="kategori"/);
  });
});

describe("Arama düğmesi: erişilebilir ad", () => {
  it("ad içerikten gelir ve görünen kısayol ipucunu içerir; aria-label ile örtülmez", async () => {
    const html = await render(SearchModal);
    const dugme = html.match(/<button[^>]*id="search-open"[^>]*>[\s\S]*?<\/button>/)![0];
    expect(dugme).not.toMatch(/<button[^>]*aria-label=/);
    expect(dugme).toMatch(/<span class="sr-only"[^>]*>Ara\s*<\/span>/);
    const kbd = dugme.match(/<kbd[^>]*>/)![0];
    expect(kbd).toContain("data-search-kbd");
    expect(kbd).not.toContain("aria-hidden");
    expect(dugme).toContain("⌘K");
  });
});

describe("Bilgi kutusu: başlık rengi", () => {
  it("açık temada amber ve emerald başlık 700 tonunda: 600 kutunun zemininde AA karşıtlığını tutmuyor", () => {
    const callout = kaynak("components/mdx/Callout.astro");
    expect(callout).toContain('label: "text-amber-700 dark:text-amber-400"');
    expect(callout).toContain('label: "text-emerald-700 dark:text-emerald-400"');
    expect(callout).not.toMatch(/text-(amber|emerald)-600/);
  });
  it("kutunun içindeki bağlantı renkli zeminde accent-strong kullanır", () => {
    expect(kaynak("components/mdx/Callout.astro")).toContain("[&_a]:text-accent-strong");
  });
});

describe("Kitap çağrısı: vurgu yüzeyindeki çerçeveli düğme", () => {
  it('"Ücretsiz katıl" accent-soft kutunun içinde accent-strong ile yazılır', () => {
    expect(kaynak("features/posts/KitapCagri.astro")).toContain('"border border-accent text-accent-strong hover:bg-surface-raised"');
  });
});

describe("Kaynak taraması: accent-soft zemin üstünde accent yazı kalmasın", () => {
  // Aynı sınıf dizgisinde zemin accent-soft, yazı accent ise açık temada karşıtlık 4,17:1 kalır (AA 4,5).
  // Doğrusu text-accent-strong. Üzerine gelme durumu (hover:) için de aynı kural geçerli.
  const kok = new URL("../../src/", import.meta.url);
  const dosyalar = (readdirSync(kok, { recursive: true }) as string[]).filter((d) => /\.(astro|ts|tsx|js|mjs|mdx)$/.test(d));
  const dizgi = /"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`/g;
  const sabitZemin = /(?<![\w:/-])bg-accent-soft(\/\d+)?(?![\w-])/;
  const sabitYazi = /(?<![\w:/-])text-accent(?![\w-])/;
  const hoverYazi = /hover:text-accent(?![\w-])/;

  it("taranan dosya sayısı anlamlı", () => {
    expect(dosyalar.length).toBeGreaterThan(100);
  });
  it("hiçbir sınıf dizgisinde yasak çift yok (sabit ve hover)", () => {
    const bulunan: string[] = [];
    for (const d of dosyalar) {
      const satirlar = readFileSync(new URL(d, kok), "utf8").split("\n");
      satirlar.forEach((satir, i) => {
        for (const m of satir.matchAll(dizgi)) {
          const s = m[1] ?? m[2] ?? m[3] ?? "";
          const sabit = sabitZemin.test(s) && sabitYazi.test(s);
          const hover = s.includes("hover:bg-accent-soft") && hoverYazi.test(s);
          if (sabit || hover) bulunan.push(`${d}:${i + 1}`);
        }
      });
    }
    expect(bulunan).toEqual([]);
  });
  it("sesli özet çalarında çalan bölümün yazısı da accent-strong", () => {
    const podcast = kaynak("components/mdx/Podcast.astro");
    expect(podcast).toMatch(/\.bolum-dugmesi\[aria-current="true"\] \{\s*background: var\(--accent-soft\);\s*color: var\(--accent-strong\);/);
  });
});
