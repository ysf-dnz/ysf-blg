/** Yardımcı ekranlarının ortak parçaları: DOM (hep textContent: model çıktısı HTML olarak basılmaz), istek, metinler. */
export function el<K extends keyof HTMLElementTagNameMap>(ad: K, sinif = "", ...ic: (Node | string)[]): HTMLElementTagNameMap[K] {
  const d = document.createElement(ad);
  if (sinif) d.className = sinif;
  d.append(...ic);
  return d;
}

/** Yalnız site içi yol bağlantı olur ("/…"); başka her şey düz metin kalır */
export function baglanti(url: unknown, sinif: string, ...ic: (Node | string)[]): HTMLElement {
  if (typeof url !== "string" || !/^\/(?![/\\])/.test(url)) return el("span", sinif, ...ic);
  const a = el("a", sinif, ...ic);
  a.href = url;
  return a;
}

export const postala = (yol: string, govde: object, signal?: AbortSignal) =>
  fetch(yol, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(govde), signal });

/** Claude'un yazmadığı her durum okura olduğu gibi söylenir */
export const NEDEN: Record<string, string> = {
  anahtar: "Yapay zekâ henüz açık değil.",
  gunluk: "Sitenin bugünkü yapay zekâ hakkı doldu, yarın yenilenir.",
  kisi: "Bugün sorabileceğin kadar sordun, yarın yine bekleriz.",
  hata: "Yapay zekâ şu an cevap veremedi.",
  "yanit-yok": "Yapay zekâ buna cevap yazamadı.",
};
export const nedenMetni = (n?: string) => NEDEN[n ?? ""] ?? NEDEN.hata!;

export const AI_ETIKETI = "Yapay zekâ (Claude) yazdı, yanılabilir.";

/** Ana sayfadan ya da aramadan "sor" niyetiyle gelindi: /sor?s= bağlantısı tek başına istek başlatmaz (yalnız doldurur) */
export const NIYET = "ysf:sor-niyet";

export const bekleme = (metin: string) =>
  el("p", "flex items-center gap-2 text-sm text-ink-muted", el("span", "ai-nokta", el("i"), el("i"), el("i")), metin);
