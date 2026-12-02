/**
 * Kitap yazısının istemci tarafı: DM'den haritaya iniş ve anonim sayaçlar.
 *
 * 1. Haritaya iniş (#harita; kitap-reels `otomasyon/gelistirme/01-haritaya-inis.md`). Tarayıcı ilk kaydırmayı
 *    kendisi yapar; sonradan gelen yazı tipi, görsel ya da başlık yüksekliği hedefi kaydırabilir. Chrome ve Firefox
 *    bunu kaydırma çapasıyla düzeltir; Safari'de (Instagram'ın iOS içi tarayıcısı dahil) bu destek yok ya da yeni.
 *    Ölçüldü (2 Aralık 2026, çapasız benzetim, yazı tipi geç): harita başlığın 16 px altına giriyordu. Okur kendisi
 *    kaydırmadıkça ilk 5 saniye hedef yeniden hizalanır. Geri/ileri ve yenilemede tarayıcının hatırladığı konuma
 *    dokunulmaz. Betiksiz tarayıcıda yerel çapa yeter.
 * 2. Sayaçlar (`02-olcum.md`): DM bağlantısıyla açılış, "Haritayı indir" ve "Ücretsiz katıl" dokunuşu DM servisine
 *    `sendBeacon` ile gider. Kişi tanımlanmaz; yalnız canlı alan adında ve GPC kapalıyken (lib/olcum.ts).
 *
 * Teslimat ve KitapCagri bileşenleri bu modülü çağırır; Astro modülü bir kez çalıştırır, `haritaIzle` de
 * dinleyicileri bir kez bağlar (sayfa geçişlerinde birikmez).
 */
import { OLAY_ADRESI, dmGelisiMi, olayGovdesi, olaySayilirMi, type OlayTuru } from "@/lib/olcum.ts";

declare global {
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

let bagli = false;
let gezinti: string | undefined;
let dmGelis = false;

function olayGonder(tur: OlayTuru) {
  const anahtar = document.querySelector<HTMLElement>("[data-kampanya]")?.dataset.kampanya;
  if (!anahtar || !olaySayilirMi(location.hostname, navigator.globalPrivacyControl)) return;
  try {
    navigator.sendBeacon?.(OLAY_ADRESI, new Blob([olayGovdesi(anahtar, tur, dmGelis)], { type: "text/plain" }));
  } catch {
    // Sayaç uğruna sayfa bozulmaz.
  }
}

function haritayaHizala(hedef: HTMLElement) {
  const olaylar = ["wheel", "touchstart", "keydown", "pointerdown"];
  let gozlemci: ResizeObserver | undefined;
  let bitti = false;
  let kare = 0;
  const bitir = () => {
    bitti = true;
    gozlemci?.disconnect();
    for (const o of olaylar) removeEventListener(o, bitir);
  };
  const hizala = () => {
    kare = 0;
    if (bitti || !hedef.isConnected) return;
    const pay = parseFloat(getComputedStyle(hedef).scrollMarginTop) || 0;
    if (Math.abs(hedef.getBoundingClientRect().top - pay) > 2) hedef.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const iste = () => {
    if (!kare) kare = requestAnimationFrame(hizala);
  };
  for (const o of olaylar) addEventListener(o, bitir, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    gozlemci = new ResizeObserver(iste);
    gozlemci.observe(document.body);
    const baslik = document.querySelector(".site-header");
    if (baslik) gozlemci.observe(baslik);
  }
  document.fonts?.ready.then(iste);
  iste();
  setTimeout(bitir, 5000);
}

export function haritaIzle() {
  if (bagli) return;
  bagli = true;
  document.addEventListener("astro:before-preparation", (e) => {
    gezinti = (e as Event & { navigationType?: string }).navigationType;
  });
  document.addEventListener("astro:page-load", () => {
    const tur = gezinti ?? (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
    gezinti = undefined;
    dmGelis = dmGelisiMi(location.hash, tur);
    if (!dmGelis) return;
    const hedef = document.getElementById("harita");
    if (hedef) haritayaHizala(hedef);
    olayGonder("acilis");
  });
  // Dokunuşlar: belge düzeyinde tek dinleyici (sayfa geçişinde değişen öğelere de yeter).
  document.addEventListener(
    "click",
    (e) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a) return;
      if (a.hasAttribute("data-harita-indir")) olayGonder("indirme");
      else if (a.hasAttribute("data-katil")) olayGonder("katil");
    },
    { capture: true },
  );
}
