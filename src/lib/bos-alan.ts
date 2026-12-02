/**
 * Yönetim paneli (Keystatic) boş alanı "" / null, boş nesneyi {ad: "", ...}, boş diziyi [] yazar.
 * Kitap yazısı alanlarında bunlar "alan yok" sayılır: panelden kaydedilen sıradan yazı bozulmaz.
 */
export function bosuAt(v: unknown): unknown {
  if (v === "" || v === null) return undefined;
  if (Array.isArray(v)) {
    const dolu = v.map(bosuAt).filter((x) => x !== undefined);
    return dolu.length ? dolu : undefined;
  }
  if (typeof v === "object" && v !== null) {
    const girdiler = Object.entries(v)
      .map(([k, x]) => [k, bosuAt(x)] as const)
      .filter(([, x]) => x !== undefined);
    return girdiler.length ? Object.fromEntries(girdiler) : undefined;
  }
  return v;
}
