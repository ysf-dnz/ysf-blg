/**
 * Build-çıktısı bekçisi: server-mode'a geçişte statik kalması gereken
 * varlıkların statik kaldığını doğrular ("endpoint λ'ya kaydı"
 * regresyonu daha önce canlıda yakalandı — bu script kalıcı korkuluk).
 * Ayrıca DEPLOY EDİLEN çıktıda iki kırmızı çizgiyi bekler:
 *   1) hiçbir client varlığında Clerk gizli anahtarı (sk_) olmayacak,
 *   2) hiçbir statik kitap sayfasında Drive dosya linki olmayacak.
 * Kullanım: build SONRASI `node scripts/check-build-output.mjs`
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const STATIK = ".vercel/output/static";
const beklenen = [
  `${STATIK}/index.html`,
  `${STATIK}/rss.xml`,
  `${STATIK}/yazilar/index.html`,
  `${STATIK}/kutuphane/index.html`,
  `${STATIK}/og`,
  `${STATIK}/pagefind`,
  `${STATIK}/llms.txt`,
];

let hata = 0;
for (const yol of beklenen) {
  if (!existsSync(yol)) {
    console.error(`✗ EKSİK statik çıktı: ${yol}`);
    hata++;
  }
}

/** Dizini gezip uzantısı eşleşen dosyaları toplar */
function dosyalar(kok, uzanti, biriktir = []) {
  if (!existsSync(kok)) return biriktir;
  for (const ad of readdirSync(kok)) {
    const yol = join(kok, ad);
    if (statSync(yol).isDirectory()) dosyalar(yol, uzanti, biriktir);
    else if (yol.endsWith(uzanti)) biriktir.push(yol);
  }
  return biriktir;
}

// 1) Sır bekçisi: tarayıcıya inen hiçbir JS'te gizli anahtar olmamalı.
// (@clerk/astro entegrasyon opsiyonlarını injectScript ile client'a
// serileştirir — secretKey oraya konursa açık metin sızar.)
const sirDesenleri = [/\bsk_(test|live)_[A-Za-z0-9]/, /postgres(ql)?:\/\/[^\s"']+:[^\s"']+@/];
for (const dosya of dosyalar(`${STATIK}/_astro`, ".js")) {
  const icerik = readFileSync(dosya, "utf8");
  for (const desen of sirDesenleri) {
    if (desen.test(icerik)) {
      console.error(`✗ SIR SIZINTISI: ${dosya} içinde ${desen} eşleşti`);
      hata++;
    }
  }
}

// 2) İçerik bekçisi: statik kitap sayfaları misafire de servis edilir;
// Drive dosya linki/kurgusu oraya asla yazılmamalı (erişim server island'da).
const kitapSayfalari = dosyalar(`${STATIK}/kutuphane/kitap`, ".html");
const sizanKitap = kitapSayfalari.filter((d) => {
  const icerik = readFileSync(d, "utf8");
  return icerik.includes("drive.google.com/file") || icerik.includes("drive.google.com/uc");
});
if (sizanKitap.length) {
  console.error(
    `✗ DRIVE SIZINTISI: ${sizanKitap.length}/${kitapSayfalari.length} statik kitap sayfasında Drive linki var`,
  );
  console.error(`  ilk örnek: ${sizanKitap[0]}`);
  hata++;
}

// 2b) Yazı bekçisi (kitap yazısı hattı): yazı sayfaları ve ham .md kopyaları Drive dosyasına
// ya da tek bir NotebookLM defterine bağlanmaz. NotebookLM ana sayfası (https://notebooklm.google.com) serbest.
const YAZI_YASAK = [/drive\.google\.com/, /notebooklm\.google\.com\/notebook\//, /notebook\.google\.com\/notebook\//];
const yaziDosyalari = ["yazilar", "en/yazilar"].flatMap((d) => [
  ...dosyalar(`${STATIK}/${d}`, ".html"),
  ...dosyalar(`${STATIK}/${d}`, ".md"),
]);
for (const d of yaziDosyalari) {
  const icerik = readFileSync(d, "utf8");
  const desen = YAZI_YASAK.find((r) => r.test(icerik));
  if (desen) {
    console.error(`✗ YAZI BAĞLANTISI: ${d} içinde yasak bağlantı (${desen})`);
    hata++;
  }
}

// 2c) Döküm sayfası bekçisi (/yazilar/<slug>/dokum, kitap-reels 03-dokum-bolumler.md): yazısıyla aynı liste kuralı.
// Yazı noindex ise döküm sayfası da noindex taşır ve site haritasına girmez; döküm aramaya (Pagefind) hiç girmez.
const noindexMi = (html) => /<meta[^>]+name=["']robots["'][^>]*noindex/i.test(html);
const dokumSayfalari = dosyalar(`${STATIK}/yazilar`, ".html").filter((d) => /\/yazilar\/[^/]+\/dokum\/index\.html$/.test(d));
const haritaMetni = existsSync(`${STATIK}/sitemap-0.xml`) ? readFileSync(`${STATIK}/sitemap-0.xml`, "utf8") : "";
for (const d of dokumSayfalari) {
  const dokum = readFileSync(d, "utf8");
  const yaziYolu = d.replace(/\/dokum\/index\.html$/, "/index.html");
  const yazi = existsSync(yaziYolu) ? readFileSync(yaziYolu, "utf8") : "";
  const yol = d.slice(STATIK.length).replace(/\/index\.html$/, "");
  if (noindexMi(yazi) && !noindexMi(dokum)) {
    console.error(`✗ DÖKÜM: ${yol} yazısı liste dışı ama döküm sayfası noindex taşımıyor`);
    hata++;
  }
  if (noindexMi(yazi) && haritaMetni.includes(`${yol}<`)) {
    console.error(`✗ DÖKÜM: liste dışı yazının döküm sayfası site haritasında (${yol})`);
    hata++;
  }
  if (/data-pagefind-body/.test(dokum)) {
    console.error(`✗ DÖKÜM: ${yol} aramaya giriyor (data-pagefind-body); sonuç yazıya gitmeli`);
    hata++;
  }
}

// 2d) Künye kapağı: Blob'daki resmî kapak derlemede küçültülür (astro.config image.remotePatterns). Asıl görsel
// (900+ px, ~160 KB) 72 px'lik kutuda mobilde ilk ekranın en büyük öğesi olup LCP'yi geciktiriyordu (ölçüldü).
for (const d of dosyalar(`${STATIK}/yazilar`, ".html")) {
  const kunyeKapagi = readFileSync(d, "utf8").match(/<img[^>]*kitabının kapağı[^>]*>/)?.[0];
  if (kunyeKapagi && /src="https:\/\/[^"]*blob\.vercel-storage\.com/.test(kunyeKapagi)) {
    console.error(`✗ KÜNYE: ${d.slice(STATIK.length)} kapağı küçültülmeden Blob'dan geliyor (image.remotePatterns)`);
    hata++;
  }
}

// 2e) İç bağlantı bekçisi (kitap-reels 04-kitaplar-arasi-bag.md): listedeki yazı sayfası liste dışı (noindex) ya da
// var olmayan bir yazıya bağlanamaz; liste dışı yazı böyle sızardı. Sayfalama (/yazilar/2) ve .md kopyaları hariç.
let icBaglanti = 0;
const yaziSayfalari = ["yazilar", "en/yazilar"].flatMap((k) =>
  dosyalar(`${STATIK}/${k}`, ".html").filter((d) => new RegExp(`/${k}/[^/]+/index\\.html$`).test(d) && !/\/\d+\/index\.html$/.test(d)),
);
for (const d of yaziSayfalari) {
  const html = readFileSync(d, "utf8");
  if (noindexMi(html)) continue;
  for (const m of html.matchAll(/href="(\/(?:en\/)?yazilar\/([^"#?/]+))(?:[#?][^"]*)?"/g)) {
    const [, yol, ad] = m;
    if (/^\d+$/.test(ad) || ad.endsWith(".md")) continue;
    icBaglanti++;
    const hedef = `${STATIK}${yol}/index.html`;
    if (!existsSync(hedef)) {
      console.error(`✗ İÇ BAĞLANTI: ${d.slice(STATIK.length)} var olmayan yazıya bağlanıyor (${yol})`);
      hata++;
    } else if (noindexMi(readFileSync(hedef, "utf8"))) {
      console.error(`✗ İÇ BAĞLANTI: ${d.slice(STATIK.length)} liste dışı yazıya bağlanıyor (${yol})`);
      hata++;
    }
  }
}

// 3) Sitemap bekçisi: üye alanı (/uye/*) sitemap'e girmez (/uyeler herkese açık, kalır);
// kurs sitemap'i index'te; /dersler → /kurslar 301 adapter rotasında.
const sitemap0 = `${STATIK}/sitemap-0.xml`;
if (existsSync(sitemap0) && /\/uye(\/|<)/.test(readFileSync(sitemap0, "utf8"))) {
  console.error("✗ SITEMAP: /uye/* üye alanı sitemap-0.xml'e sızdı (astro.config sitemap.filter)");
  hata++;
}
const sitemapIndex = `${STATIK}/sitemap-index.xml`;
for (const ozel of ["sitemap-kurslar.xml", "sitemap-etkinlikler.xml"]) {
  if (existsSync(sitemapIndex) && !readFileSync(sitemapIndex, "utf8").includes(ozel)) {
    console.error(`✗ SITEMAP: ${ozel} index'te yok (customSitemaps)`);
    hata++;
  }
}
const vercelConfig = ".vercel/output/config.json";
if (existsSync(vercelConfig)) {
  const routes = JSON.parse(readFileSync(vercelConfig, "utf8")).routes ?? [];
  const dersler = routes.find((r) => r.src === "^/dersler$" || r.src === "^/dersler/?$");
  if (!dersler || dersler.status !== 301) {
    console.error("✗ REDIRECT: /dersler → /kurslar 301 rotası adapter çıktısında yok");
    hata++;
  }
  // Büyük harf QR yolları (/D davet, /T bilet, /C dönen QR). Vercel kenarı deseni harf DUYARSIZ
  // eşleştirir: hedef, kaynağın küçük harfli hâliyle aynı desene uyarsa canlıda sonsuz 301 döngüsü.
  for (const [onek, hedefOnek] of [["D", "/d/q/"], ["T", "/t/q/"], ["C", "/c/q/"]]) {
    const r = routes.find((x) => x.status === 301 && typeof x.src === "string" && x.src.startsWith(`^/${onek}`));
    const hedef = r?.headers?.Location ?? "";
    if (!r || !hedef.startsWith(hedefOnek)) {
      console.error(`✗ REDIRECT: /${onek}/… → ${hedefOnek}… 301 rotası adapter çıktısında yok (bulunan hedef: ${hedef || "—"})`);
      hata++;
    } else if (new RegExp(r.src, "i").test(hedef.replace(/\$\d/g, "x"))) {
      console.error(`✗ REDIRECT: /${onek}/… hedefi (${hedef}) kendi desenine uyuyor → canlıda sonsuz yönlendirme döngüsü`);
      hata++;
    } else if (hedef.includes("[")) {
      console.error(`✗ REDIRECT: /${onek}/… hedefi çözülmemiş parametre taşıyor (${hedef}) — hedef sayfa dosyası yok`);
      hata++;
    }
  }
}

const fonksiyonlar = existsSync(".vercel/output/functions")
  ? readdirSync(".vercel/output/functions")
  : [];
if (fonksiyonlar.length === 0) {
  console.error("✗ SSR fonksiyonu yok — üye alanı çalışmaz");
  hata++;
}

// 4) Davet kartı bekçisi: /api/kart satori+resvg'yi ÇALIŞMA ZAMANINDA koşturur →
// fonksiyon paketinde 3 marka fontu (astro.config includeFiles) ve resvg native
// binary'si olmalı; yoksa canlıda kart 500 verir (ADR 0001 K3.1).
const renderFunc = ".vercel/output/functions/_render.func";
const ttf = dosyalar(renderFunc, ".ttf").length;
const resvgNode = dosyalar(renderFunc, ".node").filter((d) => /resvg/i.test(d)).length;
if (ttf < 3 || resvgNode < 1) {
  console.error(`✗ KART: ${renderFunc} içinde ${ttf}/3 .ttf ve ${resvgNode}/1 resvg .node var`);
  hata++;
}

if (hata) {
  console.error(`\nBuild çıktısı doğrulaması BAŞARISIZ (${hata} sorun).`);
  process.exit(1);
}
console.log(
  `✓ Build çıktısı doğrulandı: ${beklenen.length} statik varlık + ${fonksiyonlar.length} SSR fonksiyonu` +
    ` · sır sızıntısı yok · ${kitapSayfalari.length} kitap sayfası Drive linki içermiyor` +
    ` · ${yaziDosyalari.length} yazı dosyasında Drive/defter bağlantısı yok` +
    ` · ${dokumSayfalari.length} döküm sayfası yazısıyla aynı liste kuralında` +
    ` · listedeki yazılarda ${icBaglanti} yazı bağlantısı kırık ya da liste dışı değil`,
);
