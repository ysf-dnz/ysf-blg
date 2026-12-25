/** Yazı altı yardımcısı: kısa özet ve dört soruluk quiz. Quiz sonucu saklanmaz, puan vermez. */
import { AI_ETIKETI, bekleme, el, nedenMetni, postala } from "./ortak.ts";

interface Ozet { ana: string; maddeler: string[]; yarin: string }
interface Soru { soru: string; secenekler: string[]; dogru: number; aciklama: string }
type Yanit = { mod: "claude"; ozet?: Ozet; quiz?: { sorular: Soru[] } } | { mod: "yok"; neden: string };

const etiket = () => el("p", "text-xs text-ink-muted", AI_ETIKETI);
const DUGME = "min-h-11 cursor-pointer rounded-full bg-accent px-5 text-sm font-medium text-surface";

function ozetCiz(kutu: HTMLElement, o: Ozet) {
  kutu.replaceChildren(
    el("p", "text-lg font-medium text-ink", o.ana),
    el("ul", "list-disc space-y-1.5 pl-5 text-ink", ...o.maddeler.map((m) => el("li", "", m))),
    ...(o.yarin ? [el("p", "rounded-xl bg-accent-soft p-3 text-ink", el("strong", "", "İlk adım: "), o.yarin)] : []),
    etiket(),
  );
}

function quizCiz(kutu: HTMLElement, sorular: Soru[]) {
  let dogru = 0;
  const goster = (i: number) => {
    const s = sorular[i];
    if (!s) {
      const son = el("p", "font-display text-xl font-semibold text-ink", `${sorular.length} sorunun ${dogru} tanesini bildin.`);
      son.tabIndex = -1;
      const yeniden = el("button", DUGME, "Baştan çöz");
      yeniden.type = "button";
      yeniden.addEventListener("click", () => {
        dogru = 0;
        goster(0);
      });
      kutu.replaceChildren(son, yeniden, etiket());
      son.focus({ preventScroll: true });
      return;
    }
    const baslik = el("p", "font-medium text-ink", s.soru);
    baslik.tabIndex = -1;
    const sonuc = el("div", "space-y-3");
    sonuc.setAttribute("aria-live", "polite");
    const dugmeler = s.secenekler.map((metin, j) => {
      const b = el("button", "ai-secenek", metin);
      b.type = "button";
      b.addEventListener("click", () => {
        const bildi = j === s.dogru;
        if (bildi) dogru++;
        dugmeler.forEach((d, n) => {
          d.disabled = true;
          if (n === s.dogru) d.dataset.durum = "dogru";
          else if (n === j) d.dataset.durum = "yanlis";
        });
        const ileri = el("button", DUGME, i + 1 < sorular.length ? "Sonraki soru" : "Sonucu gör");
        ileri.type = "button";
        ileri.addEventListener("click", () => goster(i + 1));
        sonuc.append(
          el("p", "text-ink", el("strong", "", bildi ? "Doğru. " : `Doğru cevap: ${s.secenekler[s.dogru]}. `), s.aciklama),
          ileri,
        );
      });
      return b;
    });
    kutu.replaceChildren(
      el("p", "text-sm text-ink-muted", `Soru ${i + 1} / ${sorular.length}`),
      baslik,
      el("div", "grid grid-cols-1 gap-2", ...dugmeler),
      sonuc,
      ...(i === 0 ? [etiket()] : []),
    );
    if (i) baslik.focus({ preventScroll: true });
  };
  goster(0);
}

async function calistir(is: "ozet" | "quiz") {
  const alan = document.querySelector<HTMLElement>("[data-yazi-yardimci]");
  const kutu = alan?.querySelector<HTMLElement>("[data-yazi-sonuc]");
  if (!alan || !kutu || kutu.getAttribute("aria-busy") === "true") return;
  for (const b of alan.querySelectorAll<HTMLElement>("button[data-yazi-is]")) b.setAttribute("aria-pressed", String(b.dataset.yaziIs === is));
  kutu.hidden = false;
  kutu.setAttribute("aria-busy", "true");
  kutu.replaceChildren(bekleme(is === "ozet" ? "Yazıyı özetliyorum…" : "Soruları hazırlıyorum…"));
  try {
    const yanit = await postala("/api/ai/yazi", { slug: alan.dataset.yaziYardimci, is });
    if (!yanit.ok) throw new Error(String(yanit.status));
    const v = (await yanit.json()) as Yanit;
    if (v.mod === "claude" && v.ozet) ozetCiz(kutu, v.ozet);
    else if (v.mod === "claude" && v.quiz) quizCiz(kutu, v.quiz.sorular);
    else {
      const basliklar = alan.querySelector<HTMLElement>("[data-yazi-basliklar]")?.cloneNode(true) as HTMLElement | undefined;
      if (basliklar) basliklar.hidden = false;
      const neden = nedenMetni(v.mod === "yok" ? v.neden : undefined);
      kutu.replaceChildren(
        el("p", "text-ink", basliklar ? `${neden} Yazının bölümleri burada, istediğine atla:` : neden),
        ...(basliklar ? [basliklar] : []),
      );
    }
  } catch {
    kutu.replaceChildren(el("p", "text-ink", "Bağlantı koptu. Yeniden dokunursan bir daha denerim."));
  } finally {
    kutu.removeAttribute("aria-busy");
  }
}

document.addEventListener("click", (e) => {
  const d = (e.target as HTMLElement).closest<HTMLElement>("[data-yazi-is]");
  if (d) void calistir(d.dataset.yaziIs as "ozet" | "quiz");
});
