/**
 * Sesli özette bölüme atlama (kitap-reels `otomasyon/gelistirme/03-dokum-bolumler.md`).
 * `[data-ses-kok]` içindeki her `button[data-ses-git="<saniye>"]` o kökteki çaları o saniyeye götürür ve çalar.
 * - Çalma dokunuşun içinde başlar (iOS oynatmayı yalnız kullanıcı dokunuşunda başlatır).
 * - Ses daha inmemişse (preload="none") konum "varsayılan başlangıç" olur; üst veri gelince bir kez daha bakılır.
 * - Çalan bölümün düğmesi `aria-current="true"` taşır (yalnız `data-bolum` düğmeleri).
 * Dinleyiciler belge düzeyinde bir kez bağlanır: sayfa geçişinde birikmez, yeni sayfanın düğmelerine de yeter.
 *
 * Sesli özet kartının özel denetimleri de buradadır (components/mdx/Podcast.astro, `[data-podcast]`):
 * - `[data-ses-oynat]` oynatır ya da duraklatır; kartın `data-ses-durum` değeri durdu | yukleniyor | caliyor olur
 *   (ekolayzer, halkalar ve çerçeve hızı bu değere bakar).
 * - `[data-ses-konum]` (range) konumu değiştirir; ilerleme kartta `--ilerleme` (0..1) olarak durur.
 * - `[data-ses-atla="±sn"]` ileri geri sarar; `[data-ses-hiz]` oynatma hızını sırayla değiştirir.
 * Ses olayları (play, pause, timeupdate...) kabarmaz: belge düzeyinde yakalama evresinde dinlenir.
 */
import { sureMetni } from "@/lib/dokum.ts";

let bagli = false;

export const HIZLAR = [1, 1.25, 1.5, 2, 0.75];
export type SesDurumu = "durdu" | "yukleniyor" | "caliyor";

/** 1.25 -> "1,25×" */
export function hizMetni(hiz: number): string {
  return `${String(hiz).replace(".", ",")}×`;
}

/** Sıradaki hız; listede olmayan bir değerden (tarayıcı menüsü) 1'e döner. */
export function sonrakiHiz(hiz: number): number {
  const i = HIZLAR.indexOf(hiz);
  return i < 0 ? 1 : HIZLAR[(i + 1) % HIZLAR.length]!;
}

/** Sesin toplam süresi: üst veri geldiyse ondan, gelmediyse karttaki `data-ses-sure` değerinden. */
export function toplamSure(ses: HTMLMediaElement, kart: HTMLElement | null): number {
  if (Number.isFinite(ses.duration) && ses.duration > 0) return ses.duration;
  const yazili = Number(kart?.dataset.sesSure);
  return Number.isFinite(yazili) && yazili > 0 ? yazili : 0;
}

export function durumYaz(kart: HTMLElement, durum: SesDurumu) {
  if (kart.dataset.sesDurum === durum) return;
  kart.dataset.sesDurum = durum;
  kart.querySelector("[data-ses-oynat]")?.setAttribute("aria-label", durum === "durdu" ? "Oynat" : "Duraklat");
}

/** Geçen süre, toplam süre, konum çubuğu ve `--ilerleme`. */
export function konumYaz(kart: HTMLElement, ses: HTMLMediaElement) {
  const toplam = toplamSure(ses, kart);
  const gecen = Math.max(0, ses.currentTime || 0);
  kart.style.setProperty("--ilerleme", toplam ? Math.min(1, gecen / toplam).toFixed(4) : "0");
  const gecenEl = kart.querySelector("[data-ses-gecen]");
  if (gecenEl) gecenEl.textContent = sureMetni(gecen);
  const toplamEl = kart.querySelector("[data-ses-toplam]");
  if (toplamEl && toplam) toplamEl.textContent = sureMetni(toplam);
  const cubuk = kart.querySelector<HTMLInputElement>("[data-ses-konum]");
  if (cubuk) {
    if (toplam) cubuk.max = String(Math.floor(toplam));
    cubuk.value = String(Math.floor(gecen));
    cubuk.setAttribute("aria-valuetext", toplam ? `${sureMetni(gecen)} / ${sureMetni(toplam)}` : sureMetni(gecen));
  }
}

function hizYaz(kart: HTMLElement, hiz: number) {
  const dugme = kart.querySelector("[data-ses-hiz]");
  if (!dugme) return;
  dugme.textContent = hizMetni(hiz);
  dugme.setAttribute("aria-label", `Oynatma hızı: ${String(hiz).replace(".", ",")} kat`);
}

/** Kilit ekranı ve kulaklık düğmeleri: başlık ve 15 saniyelik sarma. */
function ortamOturumu(kart: HTMLElement, ses: HTMLMediaElement) {
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: kart.dataset.sesBaslik ?? document.title, artist: "yusufdeniz.com" });
    navigator.mediaSession.setActionHandler("seekbackward", () => konumla(ses as HTMLAudioElement, Math.max(0, ses.currentTime - 15)));
    navigator.mediaSession.setActionHandler("seekforward", () => konumla(ses as HTMLAudioElement, ses.currentTime + 15));
  } catch {
    // Desteklemeyen tarayıcı: çalar yine çalışır.
  }
}

const SES_OLAYLARI = ["play", "playing", "waiting", "pause", "ended", "error", "timeupdate", "loadedmetadata", "durationchange", "seeked", "ratechange"] as const;

function sesOlayi(e: Event) {
  const ses = e.target;
  if (!(ses instanceof HTMLAudioElement)) return;
  const kart = ses.closest<HTMLElement>("[data-podcast]");
  if (!kart) return;
  switch (e.type) {
    case "play":
      durumYaz(kart, ses.readyState >= 3 ? "caliyor" : "yukleniyor");
      ortamOturumu(kart, ses);
      break;
    case "playing":
      durumYaz(kart, "caliyor");
      break;
    case "waiting":
      if (!ses.paused) durumYaz(kart, "yukleniyor");
      break;
    case "pause":
    case "ended":
    case "error":
      durumYaz(kart, "durdu");
      break;
    case "ratechange":
      hizYaz(kart, ses.playbackRate);
      break;
    default:
      konumYaz(kart, ses);
  }
}

function konumla(ses: HTMLAudioElement, sn: number) {
  try {
    ses.currentTime = sn;
  } catch {
    // Çok eski tarayıcı üst veri gelmeden konuma izin vermez: aşağıdaki loadedmetadata düzeltir.
  }
}

export function sesiGotur(ses: HTMLAudioElement, sn: number) {
  const hedef = Math.max(0, sn);
  konumla(ses, hedef);
  if (ses.readyState < 1) {
    ses.addEventListener("loadedmetadata", () => {
      if (Math.abs(ses.currentTime - hedef) > 1) konumla(ses, hedef);
    }, { once: true });
  }
  ses.play()?.catch(() => {
    // Oynatma engellendiyse konum yine ayarlıdır; okur çalardan başlatır.
  });
}

function bolumuIsaretle(kok: Element, zaman: number) {
  const dugmeler = [...kok.querySelectorAll<HTMLElement>("[data-bolum][data-ses-git]")];
  let etkin: HTMLElement | undefined;
  for (const d of dugmeler) if (Number(d.dataset.sesGit) <= zaman + 0.25) etkin = d;
  for (const d of dugmeler) {
    if (d === etkin) d.setAttribute("aria-current", "true");
    else d.removeAttribute("aria-current");
  }
}

/** Karttaki özel denetimlere tıklama. Bir denetim işlendiyse true döner. */
function denetimTiklamasi(hedef: Element): boolean {
  const dugme = hedef.closest<HTMLElement>("[data-ses-oynat], [data-ses-atla], [data-ses-hiz]");
  if (!dugme) return false;
  const kart = dugme.closest<HTMLElement>("[data-podcast]");
  const ses = kart?.querySelector("audio");
  if (!kart || !ses) return false;
  if (dugme.hasAttribute("data-ses-oynat")) {
    if (ses.paused) {
      // Çalma dokunuşun içinde başlar (iOS). İnmemiş seste önce "yükleniyor" görünür.
      durumYaz(kart, ses.readyState >= 3 ? "caliyor" : "yukleniyor");
      ses.play()?.catch(() => durumYaz(kart, "durdu"));
    } else ses.pause();
  } else if (dugme.hasAttribute("data-ses-atla")) {
    const adim = Number(dugme.dataset.sesAtla);
    if (!Number.isFinite(adim)) return true;
    const toplam = toplamSure(ses, kart);
    const hedefSn = Math.max(0, ses.currentTime + adim);
    konumla(ses, toplam ? Math.min(hedefSn, Math.max(0, toplam - 1)) : hedefSn);
    konumYaz(kart, ses);
  } else {
    ses.playbackRate = sonrakiHiz(ses.playbackRate);
    hizYaz(kart, ses.playbackRate);
  }
  return true;
}

export function sesDugmeleriniBagla() {
  if (bagli) return;
  bagli = true;
  document.addEventListener("click", (e) => {
    const hedef = e.target as Element | null;
    if (!hedef?.closest) return;
    if (denetimTiklamasi(hedef)) return;
    const dugme = hedef.closest<HTMLElement>("[data-ses-git]");
    if (!dugme) return;
    const ses = dugme.closest("[data-ses-kok]")?.querySelector("audio");
    const sn = Number(dugme.dataset.sesGit);
    if (!ses || !Number.isFinite(sn)) return;
    e.preventDefault();
    sesiGotur(ses, sn);
    const kok = dugme.closest("[data-ses-kok]");
    if (kok) bolumuIsaretle(kok, sn);
  });
  // Konum çubuğu: sürüklerken ve klavyeyle. Ses inmemişse konum başlangıç noktası olur.
  document.addEventListener("input", (e) => {
    const cubuk = e.target;
    if (!(cubuk instanceof HTMLInputElement) || !cubuk.matches("[data-ses-konum]")) return;
    const kart = cubuk.closest<HTMLElement>("[data-podcast]");
    const ses = kart?.querySelector("audio");
    if (!kart || !ses) return;
    konumla(ses, Number(cubuk.value) || 0);
    konumYaz(kart, ses);
    const kok = ses.closest("[data-ses-kok]");
    if (kok) bolumuIsaretle(kok, ses.currentTime);
  });
  for (const olay of SES_OLAYLARI) document.addEventListener(olay, sesOlayi, { capture: true });
  // timeupdate kabarmaz; yakalama evresinde belge düzeyinde dinlenir.
  document.addEventListener(
    "timeupdate",
    (e) => {
      const ses = e.target;
      if (!(ses instanceof HTMLAudioElement)) return;
      const kok = ses.closest("[data-ses-kok]");
      if (kok) bolumuIsaretle(kok, ses.currentTime);
    },
    { capture: true },
  );
}
