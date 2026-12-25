/**
 * POST /api/ai/sor {soru, onceki?} — "Kütüphaneye sor". Yanıt satır satır JSON (NDJSON):
 *   {t:"basla", mod:"claude"}            cevap yazılıyor
 *   {t:"metin", d} · {t:"atif", no, kaynak?}  metin parçası · kaynak numarası (ilk geçişte künyesiyle)
 *   {t:"sifirla"}                         yarım kalan metin atılır (geri çevirme / yedek model)
 *   {t:"arama", neden?, sonuclar}         Claude yazmadı: sitedeki en ilgili yerler
 *   {t:"bitti"}
 * Soru metni kaydedilmez ve günlüğe yazılmaz. Konu sitede yoksa Claude'a gidilmez.
 */
import type { APIRoute } from "astro";
import { ara, konuVarMi, sadelestir, sozcukler, type Bulgu, type Parca } from "@/lib/ai/dizin.ts";
import { alinti } from "@/lib/ai/metin.ts";
import { claude, hataOzeti, model, yedekAyari } from "@/lib/ai/ayar.ts";
import { icerik } from "@/lib/ai/icerik.ts";
import { SOR_YONERGE, sorMesaji } from "@/lib/ai/istem.ts";
import { ORNEK_SORULAR } from "@/lib/ai/ornekler.ts";
import { govdeOku, izinAl, json, onbellegeYaz, onbellektenOku, ozetle, temizMetin, type Neden } from "@/lib/ai/uc.ts";

export const prerender = false;

const kunye = (p: Parca) => ({ tur: p.tur, baslik: p.baslik, bolum: p.bolum, url: p.url });

function aramaSonucu(bulgular: Bulgu[], soru: string) {
  const kokler = sozcukler(soru);
  const gorulen = new Set<string>();
  return bulgular
    .filter(({ kapsam, parca: { url } }) => {
      const sayfa = url.split("#")[0]!; // aynı sayfanın iki bölümü listeyi doldurmasın
      return kapsam >= 0.3 && !gorulen.has(sayfa) && gorulen.add(sayfa);
    })
    .map(({ parca: p }) => ({ ...kunye(p), alinti: p.tur === "kitap" ? p.metin : alinti(p.metin, kokler, sadelestir) }));
}

export const POST: APIRoute = async (context) => {
  const govde = await govdeOku(context.request);
  const soru = temizMetin(govde?.soru, 300);
  const onceki = temizMetin(govde?.onceki, 300);
  if (soru.length < 3) return json({ hata: "gecersiz" }, 400);

  const { metinler, raf } = await icerik();
  // Takip sorusu ("peki nasıl başlarım?") tek başına konu taşımaz: önceki soruyla birlikte aranır
  const sorgu = onceki ? `${soru} ${onceki}` : soru;
  const bulgular = ara(metinler, sorgu, { adet: 8 });
  const kitaplar = ara(raf, sorgu, { adet: 6, kaynakBasi: 1 }).filter((b) => b.kapsam >= 0.4);
  const hepsi = [...bulgular, ...kitaplar];
  const aramaya = (neden?: Neden) => ({ t: "arama", neden, sonuclar: [...aramaSonucu(bulgular, sorgu).slice(0, 4), ...aramaSonucu(kitaplar, sorgu).slice(0, 3)] });

  const kodla = new TextEncoder();
  let iptal: (() => void) | undefined;
  const akis = new ReadableStream<Uint8Array>({
    async start(kanal) {
      let acik = true;
      const yaz = (o: unknown) => {
        if (acik) kanal.enqueue(kodla.encode(`${JSON.stringify(o)}\n`));
      };
      iptal = () => (acik = false);
      const bitir = (son?: object) => {
        if (son) yaz(son);
        yaz({ t: "bitti" });
        if (acik) kanal.close();
        acik = false;
      };

      if (!konuVarMi(hepsi)) return bitir({ t: "arama", sonuclar: [] });

      const ornek = !onceki && (ORNEK_SORULAR as readonly string[]).includes(soru);
      const anahtar = ornek ? `sor:${ozetle(soru, model(), SOR_YONERGE, String(metinler.parcalar.length))}` : "";
      const hazir = ornek ? await onbellektenOku<object[]>(anahtar) : undefined;
      if (hazir) {
        yaz({ t: "basla", mod: "claude" });
        hazir.forEach(yaz);
        return bitir();
      }

      const engel = await izinAl(context);
      if (engel) return bitir(aramaya(engel));

      const giden: object[] = [];
      const gonder = (o: { t: string }) => {
        if (o.t === "sifirla") giden.length = 0;
        else giden.push(o);
        yaz(o);
      };
      yaz({ t: "basla", mod: "claude" });
      const m = model();
      try {
        const akim = claude().beta.messages.stream({
          model: m,
          max_tokens: 4_000,
          system: SOR_YONERGE,
          messages: sorMesaji(soru, hepsi, onceki || undefined),
          output_config: { effort: "low" },
          ...yedekAyari(m),
        });
        iptal = () => {
          acik = false;
          akim.abort();
        };
        const numara = new Map<number, number>();
        let atiflar = new Set<number>();
        for await (const o of akim) {
          if (o.type === "content_block_start" && o.content_block.type === "fallback") {
            numara.clear();
            atiflar = new Set();
            gonder({ t: "sifirla" });
          } else if (o.type === "content_block_delta" && o.delta.type === "text_delta") {
            gonder({ t: "metin", d: o.delta.text } as { t: string });
          } else if (o.type === "content_block_delta" && o.delta.type === "citations_delta") {
            const a = o.delta.citation;
            if (a.type === "search_result_location" && hepsi[a.search_result_index]) atiflar.add(a.search_result_index);
          } else if (o.type === "content_block_stop") {
            // Aynı sayfanın iki parçası tek kaynaktır: okur aynı adresi iki numarayla görmesin
            for (const i of atiflar) {
              const url = hepsi[i]!.parca.url;
              const ayni = [...numara].find(([j]) => hepsi[j]!.parca.url === url)?.[1];
              const no = ayni ?? new Set(numara.values()).size + 1;
              numara.set(i, no);
              gonder({ t: "atif", no, ...(ayni ? {} : { kaynak: kunye(hepsi[i]!.parca) }) } as { t: string });
            }
            atiflar = new Set();
          }
        }
        const son = await akim.finalMessage();
        if (son.stop_reason === "refusal" || !giden.length) {
          yaz({ t: "sifirla" });
          return bitir(aramaya("yanit-yok"));
        }
        if (son.stop_reason === "max_tokens") yaz({ t: "metin", d: " …" });
        else if (ornek) await onbellegeYaz(anahtar, giden, 7);
        bitir();
      } catch (e) {
        if (!acik) return;
        console.error("ai sor:", hataOzeti(e));
        yaz({ t: "sifirla" });
        bitir(aramaya("hata"));
      }
    },
    cancel() {
      iptal?.();
    },
  });

  return new Response(akis, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
};
