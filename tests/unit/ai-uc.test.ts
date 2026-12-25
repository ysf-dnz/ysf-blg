/** /api/ai/* uçları: anahtarsız, sınır dolu ve bozuk istek hâlleri; Claude ve veri tabanı sahtedir (ağa çıkılmaz). */
import type { APIContext } from "astro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ kota: vi.fn(), akim: vi.fn(), yarat: vi.fn(), onbellek: new Map<string, unknown>() }));
vi.mock("@/lib/ai/kota.ts", () => ({ kotaAl: h.kota }));
vi.mock("@vercel/functions", () => ({ getCache: () => ({ get: async (k: string) => h.onbellek.get(k), set: async (k: string, v: unknown) => void h.onbellek.set(k, v) }) }));
vi.mock("@/lib/ai/ayar.ts", async (asil) => ({
  ...(await asil<typeof import("@/lib/ai/ayar.ts")>()),
  claude: () => ({ beta: { messages: { stream: h.akim, create: h.yarat } } }),
}));
vi.mock("@/lib/ai/icerik.ts", async () => {
  const { dizinKur } = await import("@/lib/ai/dizin.ts");
  const k = { id: "k1", ad: "Python'a Giriş", asilAd: "Python'a Giriş", alan: "yazilim", alanAdi: "Yazılım", url: "/kutuphane/kitap/k1", notVar: false };
  return {
    icerik: async () => ({
      metinler: dizinKur([
        { tur: "yazi", baslik: "Övgü", url: "/yazilar/ovgu", metin: "Çocuğa çabası için övgü vermek gerekir.", kaynakId: "o" },
        { tur: "yazi", baslik: "RAG", url: "/yazilar/rag", metin: "Belgeyi parçalara böl.", kaynakId: "r" },
      ]),
      raf: dizinKur([{ tur: "kitap", baslik: k.ad, url: k.url, metin: "Yazılım", kaynakId: "k1" }]),
      kitaplar: new Map([["k1", k]]),
    }),
    yaziMetni: async (slug: string) => (slug === "var" ? { metin: "# Yazı" } : undefined),
  };
});

import { POST as sor } from "@/pages/api/ai/sor.ts";
import { POST as oner } from "@/pages/api/ai/oner.ts";
import { POST as yazi } from "@/pages/api/ai/yazi.ts";
import { NEDEN } from "@/features/ai/ortak.ts";

const cagir = async (uc: typeof sor, govde: unknown, basliklar: Record<string, string> = {}) =>
  uc({
    clientAddress: "203.0.113.7",
    request: new Request("https://yusufdeniz.com/api/ai/x", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...basliklar }, body: typeof govde === "string" ? govde : JSON.stringify(govde) }),
  } as unknown as APIContext) as Promise<Response>;
const satirlar = async (r: Response) => (await r.text()).trim().split("\n").map((s) => JSON.parse(s));

beforeEach(() => {
  h.onbellek.clear();
  h.kota.mockReset().mockResolvedValue("tamam");
  h.akim.mockReset();
  h.yarat.mockReset();
  vi.stubEnv("ANTHROPIC_API_KEY", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("istek denetimi", () => {
  it("form gövdesi, başka köken, bozuk ve şişkin JSON 400 alır; Claude'a ve sayaca gidilmez", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sahte");
    for (const r of [
      cagir(sor, { soru: "övgü nasıl" }, { "content-type": "text/plain" }),
      cagir(sor, { soru: "övgü nasıl" }, { "sec-fetch-site": "cross-site" }),
      cagir(sor, "{"),
      cagir(sor, { soru: "övgü ".repeat(2000) }),
      cagir(sor, { soru: "a" }),
      cagir(oner, { seviye: "orta" }),
      cagir(yazi, { slug: "var", is: "sil" }),
    ])
      expect((await r).status).toBe(400);
    expect((await cagir(yazi, { slug: "yok", is: "ozet" })).status).toBe(404);
    expect(h.kota).not.toHaveBeenCalled();
  });
});

describe("Claude yazmadığında site dürüstçe aramaya döner", () => {
  it("anahtar yok: sayaç hiç çalışmaz, gerçek arama sonucu ve nedeni gelir", async () => {
    const o = await satirlar(await cagir(sor, { soru: "Çocuğuma nasıl övgü vermeliyim?" }));
    expect(o[0]).toMatchObject({ t: "arama", neden: "anahtar", sonuclar: [{ baslik: "Övgü", url: "/yazilar/ovgu" }] });
    expect(o.at(-1)).toEqual({ t: "bitti" });
    expect(await (await cagir(oner, { konu: "python", seviye: "baslangic" })).json()).toMatchObject({ mod: "arama", neden: "anahtar", kitaplar: [{ ad: "Python'a Giriş" }] });
    expect(await (await cagir(yazi, { slug: "var", is: "quiz" })).json()).toEqual({ mod: "yok", neden: "anahtar" });
    expect(h.kota).not.toHaveBeenCalled();
  });
  it("sınır dolu ya da sayaç bozuk: Claude çağrılmaz", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sahte");
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.kota.mockResolvedValueOnce("gunluk").mockResolvedValueOnce("kisi").mockRejectedValueOnce(new Error("db"));
    for (const neden of ["gunluk", "kisi", "hata"]) {
      expect((await satirlar(await cagir(sor, { soru: "çocuğa övgü vermek" })))[0]).toMatchObject({ t: "arama", neden });
      expect(NEDEN[neden]).toBeTruthy();
    }
    expect(h.akim).not.toHaveBeenCalled();
  });
  it("konu sitede yoksa sınırdan düşmez, Claude'a gidilmez", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sahte");
    expect((await satirlar(await cagir(sor, { soru: "Bitcoin kaç lira" })))[0]).toEqual({ t: "arama", sonuclar: [] });
    expect(h.kota).not.toHaveBeenCalled();
  });
});

describe("Claude'un akışı", () => {
  const olaylar = [
    { type: "content_block_start", content_block: { type: "text" } },
    { type: "content_block_delta", delta: { type: "text_delta", text: "Çabasını öv." } },
    { type: "content_block_delta", delta: { type: "citations_delta", citation: { type: "search_result_location", search_result_index: 0 } } },
    { type: "content_block_stop" },
  ];
  const akim = (o: object[], stop_reason = "end_turn") => ({ async *[Symbol.asyncIterator]() { yield* o; }, finalMessage: async () => ({ stop_reason }), abort: vi.fn() });
  beforeEach(() => vi.stubEnv("ANTHROPIC_API_KEY", "sahte"));

  it("metin ve künyeli atıf satır satır gelir; IP isteğe konmaz", async () => {
    h.akim.mockReturnValue(akim(olaylar));
    const o = await satirlar(await cagir(sor, { soru: "çocuğa övgü vermek" }));
    expect(o).toEqual([
      { t: "basla", mod: "claude" },
      { t: "metin", d: "Çabasını öv." },
      { t: "atif", no: 1, kaynak: { tur: "yazi", baslik: "Övgü", url: "/yazilar/ovgu" } },
      { t: "bitti" },
    ]);
    expect(JSON.stringify(h.akim.mock.calls)).not.toContain("203.0.113.7");
  });
  it("örnek soru ikinci kez önbellekten döner, sınırdan düşmez", async () => {
    h.akim.mockReturnValue(akim(olaylar));
    const ilk = await satirlar(await cagir(sor, { soru: "Çocuğuma nasıl övgü vermeliyim?" }));
    expect(await satirlar(await cagir(sor, { soru: "Çocuğuma nasıl övgü vermeliyim?" }))).toEqual(ilk);
    expect(h.akim).toHaveBeenCalledTimes(1);
    expect(h.kota).toHaveBeenCalledTimes(1);
  });
  it("geri çevrilen yanıtın yarım metni silinir, arama gelir", async () => {
    h.akim.mockReturnValue(akim(olaylar.slice(0, 2), "refusal"));
    const o = await satirlar(await cagir(sor, { soru: "çocuğa övgü vermek" }));
    expect(o.slice(-3).map((x) => x.t)).toEqual(["sifirla", "arama", "bitti"]);
    expect(o.at(-2).neden).toBe("yanit-yok");
  });
  it("özet bir kez üretilir, sonra önbellekten döner; şemaya uymayan yanıt saklanmaz", async () => {
    h.yarat.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: '{"ana":1}' }] });
    expect(await (await cagir(yazi, { slug: "var", is: "ozet" })).json()).toEqual({ mod: "yok", neden: "yanit-yok" });
    h.yarat.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: '{"ana":"A","maddeler":["b"],"yarin":""}' }] });
    for (let i = 0; i < 2; i++) expect(await (await cagir(yazi, { slug: "var", is: "ozet" })).json()).toEqual({ mod: "claude", ozet: { ana: "A", maddeler: ["b"], yarin: "" } });
    expect(h.yarat).toHaveBeenCalledTimes(2);
  });
});
