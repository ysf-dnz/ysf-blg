import { expect, test, type Page } from "@playwright/test";

// Yatay taşma bekçisi (2026-10-14, Yusuf'un iPhone görüntüleri): belge görünümden genişse iOS sayfayı uzaklaştırıp
// "orantısız genişlik" gösterir (/kutuphane 320–375 px'te 577 px'e açılıyordu). Taşan, kırpılmamış öğeler mesajda;
// düzeltme o öğede (grid-cols-1, min-w-0, flex-wrap, break-words) — body'ye overflow-x: hidden DEĞİL.
const KITAP = "1E9H87IkhEepEAO0KddTg2NzO_JoUZUJ2"; // pdf: kilit kartında önizleme paneli var
const SAYFALAR = ["/", "/sor", "/kutuphane", `/kutuphane/kitap/${KITAP}`, "/topluluk", "/kurslar", "/etkinlikler", "/kulupler", "/harita", "/lider", "/uyeler", "/gundem", "/u/elif-celik",
  // Kitap yazısı (Instagram DM bağlantısından telefonla gelinir): tablo, kopyala bloğu, künye, harita
  "/yazilar/context-engineering"];

const tasanlar = (page: Page) =>
  page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    if (sw <= W + 1) return [];
    const kirpik = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true;
      return false;
    };
    const ad = (e: Element) => `<${e.tagName.toLowerCase()} class="${e.getAttribute("class") ?? ""}"> ${(e.textContent ?? "").trim().slice(0, 40)}`;
    const tasan = [...document.querySelectorAll("body *")].filter(
      (e) => e.getBoundingClientRect().right > W + 1 && getComputedStyle(e).position !== "fixed" && !kirpik(e),
    );
    return [`scrollWidth ${sw} > ${W}`, ...tasan.slice(0, 5).map(ad)];
  });

test.describe("320 px'te yatay taşma yok (misafir)", () => {
  test.use({ viewport: { width: 320, height: 700 } });
  for (const yol of SAYFALAR)
    test(yol, async ({ page }) => {
      await page.route("**/tile.openstreetmap.org/**", (r) => r.abort()); // OSMF karo sunucusunu testte yorma
      await page.route("**/api/kitap-onizleme**", (r) => r.abort()); // panelin yerleşimi yeter, Drive'dan PDF çekme
      await page.goto(yol, { waitUntil: "load" });
      if (yol.startsWith("/kutuphane/kitap/")) {
        const onizleme = page.locator("details[data-onizleme]"); // OkumaKapisi server island'ı
        await onizleme.waitFor();
        await onizleme.evaluate((d) => ((d as HTMLDetailsElement).open = true));
      }
      expect(await tasanlar(page)).toEqual([]);
    });
});

// Tablet: menü bağlantıları 640 px'te (sm) açılınca başlık sığmıyordu (misafir 640'ta 642, girişli 640–880 px'te
// 852–883) → bağlantılar lg'den itibaren. Başlık her sayfada aynı: iki sayfa yeter.
// 390 ve 420 px (2026-12-02): başlığa logo eklendi; logo + ad misafirde 411 px ister, ad 420 px'in altında gizlenir
// (motion.css .brand-name). 390 adın gizli olduğu, 420 göründüğü ilk genişlik: ikisi de taşmamalı.
for (const width of [390, 420, 640, 768])
  test.describe(`${width} px'te yatay taşma yok (misafir başlığı)`, () => {
    test.use({ viewport: { width, height: 900 } });
    for (const yol of ["/", "/topluluk"])
      test(yol, async ({ page }) => {
        await page.goto(yol, { waitUntil: "load" });
        expect(await tasanlar(page)).toEqual([]);
      });
  });

// Yüzen "Kütüphaneye sor" düğmesi bir ekran kaydırınca belirir ve main'e alt boşluk verir; kapatılınca kalkar
test("yüzen düğme görünürken içeriğin sonunda boşluk var, kapatınca kalkar (375 px)", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/", { waitUntil: "load" });
  const altBosluk = () => page.locator("main#icerik").evaluate((m) => parseFloat(getComputedStyle(m).paddingBottom));
  await expect(page.locator("#nudge-sor")).toBeHidden();
  await page.evaluate(() => scrollTo({ top: innerHeight * 1.5, behavior: "instant" }));
  await expect(page.locator("#nudge-sor")).toBeVisible();
  expect(await altBosluk()).toBeGreaterThanOrEqual(80);
  // dispatchEvent: dev araç çubuğu (<astro-dev-toolbar>) 375 px'te kapat düğmesinin tıklamasını yutuyor
  await page.locator("#nudge-sor [data-nudge-kapat]").dispatchEvent("click");
  await expect.poll(altBosluk).toBeLessThan(80);
});

// Kitap yazısı 375 px (Instagram uygulama içi tarayıcısı): tablo kendi kabında kayar, sayfa yana taşmaz
test.describe("375 px'te kitap yazısı taşmıyor", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("/yazilar/context-engineering", async ({ page }) => {
    await page.goto("/yazilar/context-engineering", { waitUntil: "load" });
    await expect(page.locator("[data-kunye]")).toBeVisible();
    await expect(page.locator("[data-teslimat]")).toBeVisible();
    await expect(page.locator("[data-sss]")).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
    expect(await tasanlar(page)).toEqual([]);
  });
});
