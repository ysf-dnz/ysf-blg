/** Kitap rafını yazdıkça süzer: ad, asıl ad (kapağın alt metni) ve yazar. Türkçe harf ve aksan farkı gözetilmez. */
import { sadelestir } from "@/lib/ai/dizin.ts";

interface Kitap { li: HTMLElement; metin: string }
let raflar: { raf: HTMLDetailsElement; kitaplar: Kitap[]; acikti: boolean }[] | undefined;

const kur = () =>
  [...document.querySelectorAll<HTMLDetailsElement>("details[id^='kat-']")].map((raf) => ({
    raf,
    acikti: raf.open,
    kitaplar: [...raf.querySelectorAll<HTMLElement>("li")].map((li) => ({
      li,
      metin: sadelestir(`${li.textContent} ${li.querySelector("img")?.alt ?? ""}`),
    })),
  }));

function suz(alan: HTMLInputElement) {
  const durum = document.getElementById("raf-suz-durum")!;
  const sozcukler = sadelestir(alan.value).split(/\s+/).filter(Boolean);
  if (!sozcukler.length) {
    for (const r of raflar ?? []) {
      r.raf.hidden = false;
      r.raf.open = r.acikti;
      for (const k of r.kitaplar) k.li.hidden = false;
    }
    raflar = undefined;
    durum.textContent = "";
    return;
  }
  raflar ??= kur();
  let toplam = 0;
  for (const r of raflar) {
    let n = 0;
    for (const k of r.kitaplar) {
      const uyar = sozcukler.every((s) => k.metin.includes(s));
      if (k.li.hidden === uyar) k.li.hidden = !uyar;
      if (uyar) n++;
    }
    r.raf.hidden = !n;
    r.raf.open = n > 0;
    toplam += n;
  }
  durum.textContent = toplam ? `${toplam} ${alan.dataset.sonuc}` : alan.dataset.yok!;
}

let bekleyen = 0;
document.addEventListener("input", (e) => {
  const alan = e.target as HTMLInputElement;
  if (alan.id !== "raf-suz") return;
  clearTimeout(bekleyen);
  bekleyen = window.setTimeout(() => suz(alan), 120);
});
document.addEventListener("astro:before-swap", () => (raflar = undefined));
