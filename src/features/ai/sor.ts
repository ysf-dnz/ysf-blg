/**
 * /sor sayfasının istemcisi: "Kütüphaneye sor" (satır satır JSON okur) ve "Bana kitap öner".
 * Delegasyon: ClientRouter gezintisinden sonra da çalışır; sayfa değişince süren istek kesilir.
 */
import { bloklaraAyir, type Akis, type Satir } from "./cevap.ts";
import { AI_ETIKETI, NIYET, baglanti, bekleme, el, nedenMetni, postala } from "./ortak.ts";

interface Kaynak { tur: string; baslik: string; bolum?: string; url: string; alinti?: string }
type Olay =
  | { t: "basla" | "sifirla" | "bitti" }
  | { t: "metin"; d: string }
  | { t: "atif"; no: number; kaynak?: Kaynak }
  | { t: "arama"; neden?: string; sonuclar: Kaynak[] };

const TUR: Record<string, string> = { yazi: "Yazı", dokum: "Sesli özetin dökümü", "kitap-notu": "Kitap notu", kitap: "Rafta, notu yok" };

const bul = <T extends HTMLElement>(s: string) => document.querySelector<T>(s);
let suren: AbortController | undefined;
let sonSoru = "";

function kaynakSatiri(k: Kaynak, no?: number): HTMLElement {
  const metin = el("span", "min-w-0 flex-1", el("span", "block font-medium text-ink group-hover:text-accent", k.baslik));
  if (k.bolum) metin.append(el("span", "block text-sm text-ink-muted", k.bolum));
  if (k.alinti) metin.append(el("span", "mt-1 block text-sm text-ink-muted", k.alinti));
  metin.append(el("span", "mt-1 block text-xs text-ink-muted", TUR[k.tur] ?? "Kaynak"));
  const ic = no === undefined ? [metin] : [el("span", "ai-no", String(no)), metin];
  return el("li", "", baglanti(k.url, "group flex items-start gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-accent", ...ic));
}

function satirCiz(satir: Satir, kaynaklar: Map<number, Kaynak>): Node[] {
  return satir.map((p) => {
    if ("metin" in p) return p.kalin ? el("strong", "", p.metin) : document.createTextNode(p.metin);
    const k = kaynaklar.get(p.no);
    const a = baglanti(k?.url, "ai-atif", String(p.no));
    a.setAttribute("aria-label", `Kaynak ${p.no}${k ? `: ${k.baslik}` : ""}`);
    return a;
  });
}

function cevapCiz(kutu: HTMLElement, akis: Akis[], kaynaklar: Map<number, Kaynak>) {
  kutu.replaceChildren(
    ...bloklaraAyir(akis).map((b) =>
      b.tur === "p"
        ? el("p", "", ...satirCiz(b.satir, kaynaklar))
        : el("ul", "list-disc space-y-1 pl-5", ...b.maddeler.map((m) => el("li", "", ...satirCiz(m, kaynaklar)))),
    ),
  );
}

const baslik = (metin: string) => el("h3", "text-sm font-semibold text-ink", metin);

function aramaCiz(kutu: HTMLElement, neden: string | undefined, sonuclar: Kaynak[]) {
  if (!sonuclar.length) {
    kutu.replaceChildren(
      el("p", "text-ink", neden ? nedenMetni(neden) : "Sitede bununla ilgili bir şey bulamadım."),
      el("p", "text-sm text-ink-muted", "Başka sözcüklerle deneyebilir ya da ", baglanti("/yazilar", "text-accent underline", "yazılara"), " ve ", baglanti("/kutuphane", "text-accent underline", "kitap rafına"), " göz atabilirsin."),
    );
    return;
  }
  kutu.replaceChildren(
    el("p", "text-ink", `${neden ? `${nedenMetni(neden)} ` : ""}Sitede sözcüklerine en yakın yerler:`),
    el("ul", "space-y-2", ...sonuclar.map((k) => kaynakSatiri(k))),
    el("p", "text-xs text-ink-muted", "Bu liste sitenin kendi aramasından geldi, yapay zekâ yazmadı."),
  );
}

async function sor(soru: string, onceki?: string) {
  const liste = bul("[data-sor-sonuc]");
  const durum = bul("[data-sor-durum]");
  if (!liste || !durum) return;
  suren?.abort();
  const kesici = (suren = new AbortController());
  sonSoru = soru;
  bul("[data-sor-devam]")!.hidden = true;
  if (!onceki) liste.replaceChildren();

  const govde = el("div", "ai-cevap space-y-3", bekleme("Sitedeki kaynaklara bakıyorum…"));
  const alt = el("div", "space-y-3");
  const kart = el(
    "article",
    "scroll-mt-28 space-y-4 rounded-2xl border border-line bg-surface-raised p-4 sm:p-6",
    el("h2", "font-display break-words text-lg font-semibold text-ink", soru),
    govde,
    alt,
  );
  liste.append(kart);
  durum.textContent = "Cevap hazırlanıyor.";
  kart.scrollIntoView({ block: "start" });

  let akis: Akis[] = [];
  const kaynaklar = new Map<number, Kaynak>();
  let kare = 0;
  let bitti = false;
  let claudeYazdi = false;
  const ciz = () => {
    cancelAnimationFrame(kare);
    kare = requestAnimationFrame(() => akis.length && cevapCiz(govde, akis, kaynaklar));
  };
  const isle = (o: Olay) => {
    if (o.t === "metin") {
      akis.push({ d: o.d });
      claudeYazdi = true;
      ciz();
    } else if (o.t === "atif") {
      if (o.kaynak) kaynaklar.set(o.no, o.kaynak);
      akis.push({ no: o.no });
      ciz();
    } else if (o.t === "sifirla") {
      cancelAnimationFrame(kare);
      akis = [];
      kaynaklar.clear();
      claudeYazdi = false;
      govde.replaceChildren(bekleme("Bir daha bakıyorum…"));
    } else if (o.t === "arama") {
      claudeYazdi = false;
      aramaCiz(govde, o.neden, o.sonuclar);
    } else if (o.t === "bitti") bitti = true;
  };

  try {
    const yanit = await postala("/api/ai/sor", { soru, onceki }, kesici.signal);
    if (!yanit.ok || !yanit.body) throw new Error(String(yanit.status));
    const okur = yanit.body.pipeThrough(new TextDecoderStream()).getReader();
    let kalan = "";
    for (;;) {
      const { done, value } = await okur.read();
      if (done) break;
      const satirlar = (kalan + value).split("\n");
      kalan = satirlar.pop()!;
      for (const s of satirlar) if (s) isle(JSON.parse(s) as Olay);
    }
    if (!bitti) throw new Error("yarım");
    cancelAnimationFrame(kare);
    if (claudeYazdi) {
      cevapCiz(govde, akis, kaynaklar);
      if (kaynaklar.size)
        alt.append(baslik("Kaynaklar"), el("ol", "space-y-2", ...[...kaynaklar].map(([no, k]) => kaynakSatiri(k, no))));
      alt.append(el("p", "text-xs text-ink-muted", `${AI_ETIKETI} Önemli bir konuda kaynağı aç.`));
      const devam = bul<HTMLFormElement>("[data-sor-devam]")!;
      devam.reset();
      devam.hidden = false;
    }
    durum.textContent = claudeYazdi ? "Cevap hazır." : "Arama sonuçları hazır.";
  } catch {
    if (kesici.signal.aborted) return;
    cancelAnimationFrame(kare);
    const yeniden = el("button", "min-h-11 cursor-pointer rounded-full border border-line px-4 text-sm font-medium text-accent hover:border-accent", "Yeniden dene");
    yeniden.type = "button";
    yeniden.addEventListener("click", () => {
      kart.remove();
      void sor(soru, onceki);
    });
    govde.replaceChildren(el("p", "text-ink", "Bağlantı koptu, cevap gelmedi."), yeniden);
    durum.textContent = "Cevap alınamadı.";
  }
}

interface OnerilenKitap { ad: string; yazar?: string; alan: string; kapak?: string; url: string; notVar: boolean; neden: string }

function kitapKarti(k: OnerilenKitap, no?: number): HTMLElement {
  const metin = el("span", "min-w-0 flex-1");
  if (no) metin.append(el("span", "block text-xs font-semibold text-accent", `${no}. adım`));
  metin.append(el("span", "block font-medium text-ink group-hover:text-accent", k.ad));
  if (k.yazar) metin.append(el("span", "block truncate text-sm text-ink-muted", k.yazar));
  if (k.neden) metin.append(el("span", "mt-1.5 block text-sm text-ink", k.neden));
  metin.append(el("span", "mt-1.5 block text-xs text-ink-muted", k.notVar ? `${k.alan} · Sitede notu ya da yazısı var` : k.alan));
  const kapak = el("span", "aspect-[3/4] w-16 shrink-0 self-start overflow-hidden rounded-md border border-line bg-accent-soft");
  if (k.kapak) {
    const img = el("img", "size-full object-cover object-top");
    Object.assign(img, { src: k.kapak, alt: "", loading: "lazy", width: 64, height: 85 });
    kapak.append(img);
  }
  return el("li", "", baglanti(k.url, "group flex h-full gap-4 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-accent", kapak, metin));
}

async function oner(form: HTMLFormElement) {
  const kutu = bul("[data-oner-sonuc]")!;
  const durum = bul("[data-oner-durum]")!;
  const uyari = bul("[data-oner-uyari]")!;
  const f = new FormData(form);
  const konu = String(f.get("konu") ?? "").trim();
  const alan = String(f.get("alan") ?? "");
  uyari.hidden = konu.length >= 2 || Boolean(alan);
  if (!uyari.hidden) return void form.querySelector<HTMLInputElement>("[name=konu]")?.focus();
  const dugme = form.querySelector<HTMLButtonElement>("[type=submit]")!;
  dugme.disabled = true;
  kutu.replaceChildren(bekleme("Rafa bakıyorum…"));
  durum.textContent = "Öneri hazırlanıyor.";
  try {
    const yanit = await postala("/api/ai/oner", { konu, alan: alan || undefined, seviye: f.get("seviye") });
    if (!yanit.ok) throw new Error(String(yanit.status));
    const v = (await yanit.json()) as { mod: string; neden?: string; not?: string; kitaplar: OnerilenKitap[] };
    if (!v.kitaplar.length) {
      kutu.replaceChildren(el("p", "text-ink", v.not || "Rafta buna uyan bir kitap bulamadım. Konuyu daha genel yaz ya da listeden bir alan seç."));
    } else {
      const claude = v.mod === "claude";
      kutu.replaceChildren(
        el("p", "text-ink", claude ? v.not || "Okuma yolun hazır." : `${nedenMetni(v.neden)} Raftan konuna en yakın kitaplar:`),
        el(claude ? "ol" : "ul", "grid grid-cols-1 gap-3 sm:grid-cols-2", ...v.kitaplar.map((k, i) => kitapKarti(k, claude ? i + 1 : undefined))),
        el("p", "text-xs text-ink-muted", claude ? `${AI_ETIKETI} Öneriler çoğunlukla kitabın adına ve alanına dayanır.` : "Bu liste kitap adlarındaki aramadan geldi, yapay zekâ seçmedi."),
      );
    }
    durum.textContent = `${v.kitaplar.length} kitap listelendi.`;
  } catch {
    kutu.replaceChildren(el("p", "text-ink", "Bağlantı koptu, öneri gelmedi. Yeniden dene."));
    durum.textContent = "Öneri alınamadı.";
  } finally {
    dugme.disabled = false;
  }
}

// Yakalama aşamasında: ClientRouter gönderimi üstlenip sayfayı yenilemeden önce
document.addEventListener("submit", (e) => {
  const form = e.target as HTMLFormElement;
  if (form.matches("[data-sor-form], [data-sor-devam]")) {
    e.preventDefault();
    const alan = form.querySelector<HTMLTextAreaElement | HTMLInputElement>("[name=s]")!;
    const soru = alan.value.trim();
    if (soru.length < 3) return void alan.focus();
    alan.blur(); // telefonda klavye kapansın, cevap görünsün
    void sor(soru, form.matches("[data-sor-devam]") ? sonSoru : undefined);
  } else if (form.matches("[data-oner-form]")) {
    e.preventDefault();
    void oner(form);
  }
}, true);

document.addEventListener("click", (e) => {
  const ornek = (e.target as HTMLElement).closest<HTMLElement>("[data-sor-ornek]");
  const alan = ornek && bul<HTMLTextAreaElement>("[data-sor-form] [name=s]");
  if (!alan) return;
  alan.value = ornek.textContent!.trim();
  void sor(alan.value);
});

// Enter gönderir, Shift+Enter satır açar (yazım yöntemi açıkken Enter harf seçer: isComposing)
document.addEventListener("keydown", (e) => {
  const alan = e.target as HTMLElement;
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && alan.matches?.("[data-sor-form] textarea")) {
    e.preventDefault();
    (alan as HTMLTextAreaElement).form!.requestSubmit();
  }
});

document.addEventListener("astro:before-swap", () => suren?.abort());
document.addEventListener("astro:page-load", () => {
  const alan = bul<HTMLTextAreaElement>("[data-sor-form] [name=s]");
  if (!alan) return;
  const soru = new URLSearchParams(location.search).get("s")?.trim().slice(0, 300) ?? "";
  if (soru) alan.value = soru;
  let niyet: string | null = null;
  try {
    niyet = sessionStorage.getItem(NIYET);
    sessionStorage.removeItem(NIYET);
  } catch {
    /* depolama kapalı: soru yalnız doldurulur */
  }
  if (soru.length >= 3 && niyet === soru) void sor(soru);
});
