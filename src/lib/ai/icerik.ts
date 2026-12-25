/**
 * Claude'un ve site içi aramanın dayandığı içerik: listedeki yazılar, sesli özet dökümleri, kitap notları
 * (soru-cevap ve Türkçe özet; ikisi de kitap sayfasında herkese açık) ve kitap künyeleri.
 * GİRMEYENLER: liste dışı yazılar (lib/liste.ts), taslaklar, üye yazıları, üye verisi, Drive / NotebookLM
 * bağlantıları (kilidin ardında). Dizin sunucu örneği başına bir kez, İLK soruda kurulur.
 */
import { getCollection } from "astro:content";
import GithubSlugger from "github-slugger";
import { bolumlereAyir } from "@/lib/dokum.ts";
import { KATEGORILER } from "@/lib/kategorize.ts";
import { getListedPosts, getPublishedPosts, postPath, postSlug, type Post } from "@/lib/posts.ts";
import { R } from "@/lib/routes.ts";
import { dizinKur, type Dizin, type Parca } from "./dizin.ts";
import { bolumlereBol, mdxDuzMetin, parcala } from "./metin.ts";

export interface KitapKaydi {
  id: string;
  ad: string;
  asilAd: string;
  yazar?: string;
  alan: string;
  alanAdi: string;
  kapak?: string;
  url: string;
  /** Sitede bu kitabın içeriğine dair not ya da yazı var mı (yoksa yalnız künye biliniyor) */
  notVar: boolean;
}

const alanAdi = (key: string) => KATEGORILER.find((k) => k.key === key)?.ad ?? "Diğer";
const sadeAd = (s: string) => s.toLocaleLowerCase("tr").trim();

function yaziParcalari(post: Post): Parca[] {
  const url = postPath(post);
  const ortak = { tur: "yazi" as const, baslik: post.data.title, kaynakId: post.id };
  const capa = new GithubSlugger();
  const parcalar: Parca[] = [];
  for (const b of bolumlereBol(post.body ?? "")) {
    const yer = b.baslik ? `${url}#${capa.slug(b.baslik)}` : url;
    const metin = b.baslik ? b.metin : `${post.data.description}\n\n${b.metin}`;
    for (const m of parcala(metin)) parcalar.push({ ...ortak, bolum: b.baslik, url: yer, metin: m });
  }
  const sssYeri = `${url}#${new GithubSlugger().slug("Sık sorulan sorular")}`;
  for (const s of post.data.sss ?? []) parcalar.push({ ...ortak, bolum: s.soru, url: sssYeri, metin: `${s.soru}\n${s.cevap}` });
  return parcalar;
}

async function kur() {
  const [yazilar, dokumler, notlar, kitaplar] = await Promise.all([
    getListedPosts("tr"),
    getCollection("dokumler"),
    getCollection("booksQa"),
    getCollection("books"),
  ]);
  const kitapById = new Map(kitaplar.map((k) => [k.data.id, k.data]));
  const metinler: Parca[] = yazilar.flatMap(yaziParcalari);

  for (const post of yazilar) {
    const dokum = post.data.kitap && post.data.podcast ? dokumler.find((d) => d.id === postSlug(post)) : undefined;
    if (!dokum) continue;
    for (const g of bolumlereAyir(dokum.data.paragraflar, post.data.podcast?.bolumler ?? []))
      for (const m of parcala(g.paragraflar.map((p) => p.metin).join("\n\n")))
        metinler.push({
          tur: "dokum",
          baslik: `${post.data.kitap!.ad}: sesli özetin dökümü`,
          bolum: g.bolum?.baslik,
          url: `${postPath(post)}/dokum${g.bolum ? `#bolum-${g.bolum.sn}` : ""}`,
          metin: m,
          kaynakId: `dokum:${post.id}`,
        });
  }

  const notlu = new Set<string>();
  for (const { data } of notlar) {
    const kitap = kitapById.get(data.bookId);
    if (!kitap) continue; // raftan gizlenen kitap
    notlu.add(data.bookId);
    const ortak = {
      tur: "kitap-notu" as const,
      baslik: `${kitap.titleTr ?? kitap.title}: kitap notları`,
      url: R.kitap(kitap.id),
      kaynakId: `not:${kitap.id}`,
    };
    for (const b of data.bolumler)
      for (const s of b.sorular)
        for (const m of parcala(`${s.soru}\n\n${mdxDuzMetin(s.cevap)}`)) metinler.push({ ...ortak, bolum: s.soru, metin: m });
    for (const o of data.ozet ?? [])
      for (const m of parcala(mdxDuzMetin(o.icerik))) metinler.push({ ...ortak, bolum: o.baslik, metin: m });
  }

  const yaziliAdlar = yazilar.flatMap((p) => (p.data.kitap ? [sadeAd(p.data.kitap.ad)] : []));
  const kayitlar: KitapKaydi[] = kitaplar.map(({ data: k }) => {
    const alan = k.category ?? "diger";
    const ad = sadeAd(k.title);
    return {
      id: k.id,
      ad: k.titleTr ?? k.title,
      asilAd: k.title,
      yazar: k.author?.replace(/\s{2,}/g, ", "),
      alan,
      alanAdi: alanAdi(alan),
      kapak: k.cover,
      url: R.kitap(k.id),
      notVar: notlu.has(k.id) || yaziliAdlar.some((y) => ad === y || ad.startsWith(`${y}:`)),
    };
  });
  const raf: Parca[] = kayitlar.map((k) => ({
    tur: "kitap",
    baslik: k.ad,
    url: k.url,
    metin: [k.asilAd !== k.ad ? k.asilAd : "", k.yazar ?? "", k.alanAdi].filter(Boolean).join(" · "),
    kaynakId: k.id,
  }));

  return { metinler: dizinKur(metinler), raf: dizinKur(raf), kitaplar: new Map(kayitlar.map((k) => [k.id, k])) };
}

export interface Icerik {
  metinler: Dizin;
  raf: Dizin;
  kitaplar: Map<string, KitapKaydi>;
}

let bellek: Promise<Icerik> | undefined;
export function icerik(): Promise<Icerik> {
  bellek ??= kur().catch((e) => {
    bellek = undefined;
    throw e;
  });
  return bellek;
}

/** Yazı altı yardımcısı: okur zaten yazının sayfasında, bu yüzden liste dışı (ama yayında) yazı da olur */
export async function yaziMetni(slug: string): Promise<{ post: Post; metin: string } | undefined> {
  const post = (await getPublishedPosts("tr")).find((p) => postSlug(p) === slug);
  return post && { post, metin: `# ${post.data.title}\n\n${post.data.description}\n\n${mdxDuzMetin(post.body ?? "")}` };
}
