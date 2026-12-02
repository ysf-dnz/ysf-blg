/**
 * Liste dışı yayının TEK kapısı (kitap yazısı hattı, KOK/otomasyon/PLAN.md 7.4).
 * `liste: false` yazı adresinde açılır ve noindex taşır; ama yazı listesi, ana sayfa,
 * kategori, RSS, site haritası, önceki/sonraki, llms.txt, arama (Pagefind) ve kütüphane
 * defter sayfasında görünmez. Saf modül: astro:content içe aktarmaz, çünkü
 * astro.config.mjs (site haritası) ve scripts/generate-llms-txt.ts de buradan geçer.
 */
export function listedeMi(data: { liste?: boolean | string }): boolean {
  return data.liste !== false && data.liste !== "false";
}

/** Ham MDX'in frontmatter'ından aynı kararı verir (koleksiyona erişemeyen yerler için). */
export function hamYaziListedeMi(ham: string): boolean {
  const fm = ham.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const deger = fm.match(/^liste:\s*["']?(\w+)["']?\s*$/m)?.[1];
  return listedeMi({ liste: deger === "false" ? false : true });
}
