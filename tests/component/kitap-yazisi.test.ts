import { readFileSync } from "node:fs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import Teslimat from "@/components/mdx/Teslimat.astro";
import Podcast from "@/components/mdx/Podcast.astro";
import CheatSheet from "@/components/mdx/CheatSheet.astro";
import Slaytlar from "@/components/mdx/Slaytlar.astro";
import SSS from "@/components/mdx/SSS.astro";
import YazarKutusu from "@/features/posts/YazarKutusu.astro";
import KitapCagri from "@/features/posts/KitapCagri.astro";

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
  it("DM bağlantısının çapası: kap id=harita, başlığın altına iner (scroll-margin)", async () => {
    const html = await render(Teslimat, { baslik: "Harita", gorsel: "/a/harita.webp" });
    expect(html.match(/id="harita"/g)?.length).toBe(1);
    expect(html).toMatch(/<figure[^>]*id="harita"[^>]*class="teslimat /);
    // Kapsamlı stil kapsayıcı çıktısına girmez: kaynağında yapışkan başlık payı aranır
    const kaynak = readFileSync(new URL("../../src/components/mdx/Teslimat.astro", import.meta.url), "utf8");
    expect(kaynak).toMatch(/\.teslimat \{\s*scroll-margin-top: calc\(var\(--header-h\)/);
  });
  it("indirme düğmesi görselden önce gelir: çapaya inen okur onu ilk ekranda görür", async () => {
    const html = await render(Teslimat, { baslik: "Harita", gorsel: "/a/harita.webp", indir: "/a/harita.png" });
    expect(html.indexOf("Haritayı indir")).toBeLessThan(html.indexOf("<img"));
    expect(html).toMatch(/href="\/a\/harita\.png"[^>]*download="harita\.png"/);
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('height="1350"');
    // Harita indirme anonim sayılır (features/posts/harita.ts): bağlantı işaretli
    expect(html).toMatch(/<a[^>]*download="harita\.png"[^>]*data-harita-indir/);
  });
});

describe("KitapCagri", () => {
  it('"Ücretsiz katıl" bağlantısı sayaç için işaretli, parametre taşımaz', async () => {
    const html = await render(KitapCagri, {});
    const a = html.match(/<a[^>]*data-katil[^>]*>/)?.[0] ?? "";
    expect(a).toContain('href="/uye/hosgeldin"');
    expect(a).not.toContain("?");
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
    expect(html).toContain("Kitabı dinle");
  });
  it("başlık süreyi dakikaya yuvarlar; üretim notu kartın içinde", async () => {
    const html = await render(Podcast, { url: "/p.mp3", sureSn: 1465 });
    expect(html).toContain("Kitabı 24 dakikada dinle");
    expect(html).toContain("24:25");
    expect(html).toContain("kitabın yerine geçmez");
  });
  it("Spotify bağlantısı yalnız verilince çıkar; çalar yine sitede", async () => {
    const yok = await render(Podcast, { url: "/p.mp3", sureSn: 600 });
    expect(yok).not.toContain("data-spotify");
    expect(yok).not.toContain("open.spotify.com");
    const var_ = await render(Podcast, { url: "/p.mp3", sureSn: 600, spotify: "https://open.spotify.com/episode/abc" });
    const a = var_.match(/<a[^>]*data-spotify[^>]*>/)?.[0] ?? "";
    expect(a).toContain('href="https://open.spotify.com/episode/abc"');
    expect(a).toMatch(/rel="[^"]*noopener[^"]*"/);
    expect(var_).toContain("<audio");
    expect(var_).not.toContain("<iframe");
  });
});

describe("Podcast bölümleri", () => {
  const bolumler = [
    { sn: 0, baslik: "Giriş" },
    { sn: 99, baslik: "Klavyeden yönetmenliğe" },
    { sn: 181, baslik: "Bakım vergisi" },
  ];
  it("bölümler gerçek düğme: saniye, görünen zaman ve başlık; liste adlı", async () => {
    const html = await render(Podcast, { url: "/p.mp3", sureSn: 1465, bolumler, dokum: "/yazilar/x/dokum" });
    const dugmeler = html.match(/<button[^>]*data-ses-git="\d+"[^>]*>/g) ?? [];
    expect(dugmeler).toHaveLength(3);
    expect(dugmeler.every((d) => d.includes('type="button"') && d.includes("data-bolum"))).toBe(true);
    expect(html).toMatch(/data-ses-git="99"[\s\S]*?1:39[\s\S]*?Klavyeden yönetmenliğe/);
    const id = html.match(/<ol[^>]*aria-labelledby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`id="${id}"`);
    expect(html).toMatch(/<a[^>]*href="\/yazilar\/x\/dokum"[^>]*data-dokum/);
    expect(html).toContain('preload="none"');
    expect(html).toMatch(/<figure[^>]*data-ses-kok/);
  });
  it("bölüm ve döküm yoksa liste ve bağlantı çıkmaz; döküm sayfasında kök dışarıda", async () => {
    const html = await render(Podcast, { url: "/p.mp3", sureSn: 600 });
    expect(html).not.toContain("data-bolumler");
    expect(html).not.toContain("data-dokum");
    const icte = await render(Podcast, { url: "/p.mp3", sureSn: 600, bolumler, sesKoku: false });
    expect(icte).not.toMatch(/<figure[^>]*data-ses-kok/);
    expect(icte).toContain("data-bolumler");
  });
});

describe("Podcast özel çalar", () => {
  it("oynat düğmesi, konum çubuğu, sarma ve hız düğmeleri; başlangıç durumu durdu", async () => {
    const html = await render(Podcast, { url: "/p.mp3", sureSn: 1465 });
    expect(html).toMatch(/<figure[^>]*data-podcast[^>]*data-ses-durum="durdu"/);
    expect(html).toMatch(/<figure[^>]*data-ses-sure="1465"/);
    expect(html).toMatch(/<button[^>]*data-ses-oynat[^>]*aria-label="Oynat"/);
    const cubuk = html.match(/<input[^>]*data-ses-konum[^>]*>/)?.[0] ?? "";
    expect(cubuk).toContain('type="range"');
    expect(cubuk).toContain('max="1465"');
    expect(cubuk).toContain("aria-label=");
    expect(html).toMatch(/<button[^>]*data-ses-atla="-15"[^>]*aria-label="15 saniye geri"/);
    expect(html).toMatch(/<button[^>]*data-ses-atla="15"[^>]*aria-label="15 saniye ileri"/);
    expect(html).toMatch(/<button[^>]*data-ses-hiz[^>]*>1×<\/button>/);
    // Sarma ve hız düğmeleri bölüm düğmesi değildir: bölüme atlama mantığına girmez
    expect(html).not.toMatch(/data-ses-atla[^>]*data-ses-git/);
    expect(html).not.toContain("data-bolum");
  });
  it("çalan yine tek bir audio öğesidir ve sayfa açılırken inmez; dalga deseni adrese göre değişir", async () => {
    const a = await render(Podcast, { url: "/a.mp3", sureSn: 600 });
    const b = await render(Podcast, { url: "/b.mp3", sureSn: 600 });
    expect(a.match(/<audio/g)?.length).toBe(1);
    expect(a).toContain('preload="none"');
    const desen = (h: string) => h.match(/--dalga:url\(([^)]*)\)/)?.[1];
    expect(desen(a)).toBeTruthy();
    expect(desen(a)).not.toBe(desen(b));
    expect(desen(a)).toBe(desen(await render(Podcast, { url: "/a.mp3", sureSn: 600 })));
  });
  it("süresizse konum çubuğu yine çalışır, toplam süre boş kalır", async () => {
    const html = await render(Podcast, { url: "/p.mp3" });
    expect(html).not.toContain("data-ses-sure");
    expect(html).toMatch(/<span[^>]*data-ses-toplam[^>]*><\/span>/);
  });
});

describe("CheatSheet", () => {
  const ozellik = { sayfa: "/cheatsheet/ornek-yazi.html", gorsel: "/cheatsheet/ornek-yazi.webp", kitapAdi: "Örnek Kitap" };
  it("önizleme tam sayfayı yeni sekmede açar; görselin boyutları belli, tembel yüklenir", async () => {
    const html = await render(CheatSheet, ozellik);
    const a = html.match(/<a[^>]*data-cheatsheet-ac[^>]*>/)?.[0] ?? "";
    expect(a).toContain('href="/cheatsheet/ornek-yazi.html"');
    expect(a).toContain('target="_blank"');
    expect(a).toMatch(/rel="[^"]*noopener[^"]*"/);
    const img = html.match(/<img[^>]*>/)?.[0] ?? "";
    expect(img).toContain('src="/cheatsheet/ornek-yazi.webp"');
    expect(img).toContain('width="1588"');
    expect(img).toContain('height="2246"');
    expect(img).toContain('loading="lazy"');
    expect(img).toMatch(/alt="Tek sayfada Örnek Kitap: [^"]+"/);
    expect(html).not.toContain("<iframe");
  });
  it("sabit çapa tek; başlık kitabın adından kurulur ya da verilen başlık kullanılır; görsel indirilebilir", async () => {
    const html = await render(CheatSheet, ozellik);
    expect(html.match(/id="cheatsheet"/g)?.length).toBe(1);
    expect(html).toContain("Tek sayfada Örnek Kitap");
    expect(html).toMatch(/<a[^>]*href="\/cheatsheet\/ornek-yazi\.webp"[^>]*download="ornek-yazi\.webp"[^>]*data-cheatsheet-indir/);
    const ozel = await render(CheatSheet, { ...ozellik, baslik: "Beceri klasörü tek sayfada" });
    expect(ozel).toContain("Beceri klasörü tek sayfada");
    expect(ozel).not.toContain("Tek sayfada Örnek Kitap");
  });
});

describe("Slaytlar", () => {
  const uc = ["/1.webp", "/2.webp", "/3.webp"];
  it("şeritte ilki dışında tembel yükler, boyutlar belli", async () => {
    const html = await render(Slaytlar, { gorseller: uc });
    const serit = html.split("<dialog")[0]!;
    expect(serit.match(/loading="lazy"/g)?.length).toBe(2);
    expect(serit.match(/loading="eager"/g)?.length).toBe(1);
    expect(serit.match(/width="1280"/g)?.length).toBe(3);
    expect(html).toContain("Slayt 3 / 3");
    expect(html).toContain("overflow-x-auto");
  });
  it("tam ekran: her slayt ve düğme pencereyi açar; penceredeki görseller açılmadan inmez", async () => {
    const html = await render(Slaytlar, { gorseller: uc });
    const [serit, pencere] = html.split("<dialog") as [string, string];
    expect(serit.match(/data-slayt-ac="\d+"/g)?.length).toBe(3);
    expect(serit).toMatch(/<button[^>]+data-slayt-ac="gorunen"[^>]*>[\s\S]*?Tam ekran/);
    expect(pencere.match(/<img/g)?.length).toBe(3);
    expect(pencere.match(/loading="lazy"/g)?.length).toBe(3);
    expect(pencere).not.toContain('loading="eager"');
    expect(pencere).toContain("1 / 3");
  });
  it("tam ekran penceresinin ve düğmelerinin erişilebilir adı var", async () => {
    const pencere = (await render(Slaytlar, { gorseller: uc })).split("<dialog")[1]!;
    expect(pencere).toContain('aria-label="Slaytlar, tam ekran, 3 görsel"');
    for (const ad of ["Tam ekranı kapat", "Önceki slayt", "Sonraki slayt"]) expect(pencere).toContain(`aria-label="${ad}"`);
  });
  it("boş listede hiçbir şey basmaz", async () => {
    const html = await render(Slaytlar, { gorseller: [] });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<dialog");
  });
});

describe("YazarKutusu", () => {
  it("logo çizimdir (baş harf değil): süs olarak işaretli, boyutları belli", async () => {
    const html = await render(YazarKutusu, {});
    const img = html.match(/<img[^>]*>/)?.[0] ?? "";
    expect(img).toContain("yusuf-deniz");
    expect(img).toContain('alt=""');
    expect(img).toContain('width="48"');
    expect(img).toContain('height="48"');
    expect(html).not.toMatch(/>\s*YD\s*</);
    expect(html).toContain('href="/hakkimda"');
  });
  it("WhatsApp adresi yoksa bağlantı çıkmaz", async () => {
    const html = await render(YazarKutusu, {});
    expect(html).not.toContain("data-whatsapp");
    expect(html).not.toContain("wa.me");
  });
  it("WhatsApp adresi verilince bağlantı yeni sekmede ve noopener ile çıkar", async () => {
    const html = await render(YazarKutusu, { whatsapp: "https://wa.me/ornekad" });
    const a = html.match(/<a[^>]*data-whatsapp[^>]*>/)?.[0] ?? "";
    expect(a).toContain('href="https://wa.me/ornekad"');
    expect(a).toContain('target="_blank"');
    expect(a).toMatch(/rel="[^"]*noopener[^"]*"/);
    expect(html).toMatch(/WhatsApp(&#39;|')tan yaz/);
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
