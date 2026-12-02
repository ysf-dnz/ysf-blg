/**
 * Sesli özetin bölümleri ve dökümü (kitap-reels `otomasyon/gelistirme/03-dokum-bolumler.md`).
 * Bölümler yazının `podcast.bolumler` alanından, döküm `src/content/dokumler/<slug>.json` dosyasından gelir.
 * Döküm yazının sayfasına konmaz (sayfayı şişirmesin): ayrı durağan sayfa `/yazilar/<slug>/dokum` ve listedeki
 * yazının ham markdown'ı (`/yazilar/<slug>.md`, llms.txt). Saf: birim sınanır.
 */
export interface Bolum {
  sn: number;
  baslik: string;
}
export interface Paragraf {
  sn: number;
  metin: string;
}

/** 83 -> "1:23", 3725 -> "1:02:05" */
export function sureMetni(sn: number): string {
  const s = Math.max(0, Math.floor(sn));
  const sa = Math.floor(s / 3600);
  const dk = Math.floor((s % 3600) / 60);
  const kalan = String(s % 60).padStart(2, "0");
  return sa ? `${sa}:${String(dk).padStart(2, "0")}:${kalan}` : `${dk}:${kalan}`;
}

/** 1465 -> "PT24M25S" (ISO 8601 süre; yapılandırılmış veri ve <time datetime>) */
export function isoSure(sn: number): string {
  const s = Math.max(0, Math.round(sn));
  const sa = Math.floor(s / 3600);
  const dk = Math.floor((s % 3600) / 60);
  return `PT${sa ? `${sa}H` : ""}${dk ? `${dk}M` : ""}${s % 60 || (!sa && !dk) ? `${s % 60}S` : ""}`;
}

/** Bölümler başlangıca göre sıralı, her biri bir sonrakinin başında (sonuncusu sesin sonunda) biter. */
export function bolumAraliklari(bolumler: Bolum[], sureSn?: number): (Bolum & { son: number | null })[] {
  const sirali = [...bolumler].sort((a, b) => a.sn - b.sn);
  return sirali.map((b, i) => ({ ...b, son: sirali[i + 1]?.sn ?? sureSn ?? null }));
}

/** Döküm paragraflarını bölümlere dağıtır. Bölüm yoksa tek grup (başlıksız). İlk bölümden önceki paragraflar ilk gruba girer. */
export function bolumlereAyir(paragraflar: Paragraf[], bolumler: Bolum[] = []): { bolum: Bolum | null; paragraflar: Paragraf[] }[] {
  if (!bolumler.length) return [{ bolum: null, paragraflar }];
  const sirali = [...bolumler].sort((a, b) => a.sn - b.sn);
  const gruplar = sirali.map((bolum) => ({ bolum: bolum as Bolum | null, paragraflar: [] as Paragraf[] }));
  for (const p of paragraflar) {
    let i = 0;
    while (i + 1 < sirali.length && p.sn >= sirali[i + 1]!.sn) i++;
    gruplar[i]!.paragraflar.push(p);
  }
  return gruplar;
}

/** schema.org AudioObject: sesli özet, bölümleri Clip olarak. */
export function sesNesnesi(o: {
  ad: string;
  url: string;
  sureSn?: number;
  dil: string;
  bolumler?: Bolum[];
  sayfa?: string;
  yazi?: { url: string; baslik: string };
}): Record<string, unknown> {
  const araliklar = o.bolumler?.length ? bolumAraliklari(o.bolumler, o.sureSn) : [];
  return {
    "@type": "AudioObject",
    name: o.ad,
    description: "NotebookLM ile üretilmiş sesli özet; kitabın yerine geçmez.",
    contentUrl: o.url,
    encodingFormat: "audio/mpeg",
    inLanguage: o.dil,
    ...(o.sureSn ? { duration: isoSure(o.sureSn) } : {}),
    ...(o.sayfa ? { url: o.sayfa } : {}),
    ...(o.yazi ? { isPartOf: { "@type": "BlogPosting", url: o.yazi.url, headline: o.yazi.baslik } } : {}),
    ...(araliklar.length
      ? {
          hasPart: araliklar.map((b) => ({
            "@type": "Clip",
            name: b.baslik,
            startOffset: b.sn,
            ...(b.son != null ? { endOffset: b.son } : {}),
          })),
        }
      : {}),
  };
}

/** Ham markdown (/yazilar/<slug>.md) için döküm bölümü: yapay zekâ tarayıcılarına düz metin. */
export function dokumMarkdown(paragraflar: Paragraf[], bolumler: Bolum[] = []): string {
  const satirlar = [
    "## Sesli özetin dökümü",
    "",
    "NotebookLM ile üretilmiş sesli özetin yazıya dökümüdür; konuşma tanıma ile çıkarıldı, kitabın yerine geçmez.",
    "",
  ];
  for (const g of bolumlereAyir(paragraflar, bolumler)) {
    if (g.bolum) satirlar.push(`### ${sureMetni(g.bolum.sn)} ${g.bolum.baslik}`, "");
    for (const p of g.paragraflar) satirlar.push(`[${sureMetni(p.sn)}] ${p.metin}`, "");
  }
  return satirlar.join("\n").trimEnd() + "\n";
}
