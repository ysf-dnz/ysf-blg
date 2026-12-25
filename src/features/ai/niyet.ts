/** Ana sayfa kutusu ve arama penceresindeki "Kütüphaneye sor": soruyu /sor sayfasına taşır ve orada sorulmasını ister */
import { NIYET } from "./ortak.ts";

const birak = (soru: string) => {
  try {
    sessionStorage.setItem(NIYET, soru);
  } catch {
    /* depolama kapalı: /sor soruyu yalnız doldurur */
  }
};

document.addEventListener("submit", (e) => {
  const form = e.target as HTMLFormElement;
  if (!form.matches("[data-sor-ana]")) return;
  const soru = form.querySelector<HTMLInputElement>("[name=s]")!.value.trim();
  if (soru.length < 3) return void (e.preventDefault(), form.querySelector<HTMLInputElement>("[name=s]")!.focus());
  form.querySelector<HTMLInputElement>("[name=s]")!.value = soru.slice(0, 300);
  birak(soru.slice(0, 300));
}, true); // yakalama: ClientRouter gönderimi üstlenmeden önce

document.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-sor-git]");
  if (!a) return;
  const kaynak = a.dataset.sorGit ? document.querySelector<HTMLInputElement>(a.dataset.sorGit)?.value : a.textContent;
  const soru = (kaynak ?? "").trim().slice(0, 300);
  a.href = soru ? `/sor?s=${encodeURIComponent(soru)}` : "/sor";
  if (soru.length >= 3) birak(soru);
}, true);
