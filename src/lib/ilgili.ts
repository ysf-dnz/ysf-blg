/**
 * İlgili yazılar: aynı dilde, kendisi hariç, en az bir etiketi paylaşan yazılar;
 * ortak etiket sayısına, eşitlikte yeniliğe göre. Çağıran listedeki yazıları verir
 * (liste dışı yazı başka yazının ilgili kutusunda da görünmez). Saf: birim sınanır.
 */
interface IlgiliAday {
  id: string;
  data: { lang: string; tags: string[]; pubDate: Date };
}

export function ilgiliYazilar<T extends IlgiliAday>(yazi: T, adaylar: T[], adet = 3): T[] {
  const etiketler = new Set(yazi.data.tags);
  return adaylar
    .filter((p) => p.id !== yazi.id && p.data.lang === yazi.data.lang)
    .map((p) => ({ p, ortak: p.data.tags.filter((t) => etiketler.has(t)).length }))
    .filter((x) => x.ortak > 0)
    .sort((a, b) => b.ortak - a.ortak || b.p.data.pubDate.valueOf() - a.p.data.pubDate.valueOf())
    .slice(0, adet)
    .map((x) => x.p);
}
