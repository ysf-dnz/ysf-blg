/** Yazı gövdesini (MDX) ve notları aranabilir düz metin parçalarına çevirir. Saf: birim sınanır. */

/** MDX → düz metin: bileşen etiketleri ve biçim işaretleri gider, içlerindeki metin kalır */
export function mdxDuzMetin(ham: string): string {
  return ham
    .replace(/^---\r?\n[\s\S]*?\r?\n---/, "")
    .split(/(```[\s\S]*?```)/)
    .map((p) =>
      p.startsWith("```")
        ? p.replace(/^```.*\n?/, "").replace(/```$/, "")
        : p
            .replace(/^(import|export)\s.*$/gm, "")
            .replace(/<\/?[A-Za-z][^>]*>/g, "")
            .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
            .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
            .replace(/^\s*\|?[\s:|-]{5,}\|?\s*$/gm, "")
            .replace(/^\s*\|(.*)\|\s*$/gm, (_, s: string) => s.split("|").map((h) => h.trim()).filter(Boolean).join(" · "))
            .replace(/(\*\*|__|`)/g, "")
            .replace(/(^|\s)\*(\S[^*]*)\*/g, "$1$2")
            .replace(/^>\s?/gm, ""),
    )
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Gövdeyi h2 bölümlerine ayırır (ilk bölümün başlığı yoktur) */
export function bolumlereBol(ham: string): { baslik?: string; metin: string }[] {
  const govde = ham.replace(/^---\r?\n[\s\S]*?\r?\n---/, "");
  const sonuc: { baslik?: string; satirlar: string[] }[] = [{ satirlar: [] }];
  let kod = false;
  for (const satir of govde.split("\n")) {
    if (satir.startsWith("```")) kod = !kod;
    const h = !kod && satir.match(/^##\s+(.+?)\s*$/);
    if (h) sonuc.push({ baslik: h[1]!, satirlar: [] });
    else sonuc.at(-1)!.satirlar.push(satir);
  }
  return sonuc
    .map((b) => ({ baslik: b.baslik, metin: mdxDuzMetin(b.satirlar.join("\n")) }))
    .filter((b) => b.metin.length > 0);
}

/** Uzun metni paragraf (gerekirse cümle) sınırından böler */
export function parcala(metin: string, enCok = 1400): string[] {
  const birimler = metin
    .split(/\n{2,}/)
    .flatMap((p) => (p.length <= enCok ? [p] : p.split(/(?<=[.!?…])\s+|\n/)))
    .map((p) => p.trim())
    .filter(Boolean);
  const sonuc: string[] = [];
  let simdi = "";
  for (const b of birimler) {
    if (simdi && simdi.length + b.length + 2 > enCok) {
      sonuc.push(simdi);
      simdi = "";
    }
    simdi = simdi ? `${simdi}\n\n${b}` : b.slice(0, enCok * 2);
  }
  if (simdi) sonuc.push(simdi);
  return sonuc;
}

/** Arama sonucunda gösterilecek kısa alıntı: sorgu sözcüğünün geçtiği yerden, sözcük bölmeden */
export function alinti(metin: string, kokler: string[], sade: (s: string) => string, uzunluk = 220): string {
  const duz = metin.replace(/^\s*[-*•·]\s+/gm, "").replace(/\s+/g, " ").trim();
  if (duz.length <= uzunluk) return duz;
  const s = sade(duz);
  // sadeleştirme harf sayısını korur (NFC + tek harfe tek harf); korunmadıysa baştan al
  const yerler = s.length === duz.length ? kokler.map((k) => s.indexOf(k.slice(0, 5))).filter((i) => i >= 0) : [];
  const ilk = yerler.length ? Math.min(...yerler) : 0;
  const cumle = Math.max(duz.lastIndexOf(". ", ilk) + 2, ilk - 90, 0);
  const bas = ilk < 90 ? 0 : cumle === ilk - 90 ? duz.indexOf(" ", cumle) + 1 : cumle;
  const son = duz.lastIndexOf(" ", bas + uzunluk);
  return `${bas > 0 ? "… " : ""}${duz.slice(bas, son > bas ? son : bas + uzunluk)}${son < duz.length - 1 ? " …" : ""}`;
}
