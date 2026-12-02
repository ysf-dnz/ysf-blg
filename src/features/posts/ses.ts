/**
 * Sesli özette bölüme atlama (kitap-reels `otomasyon/gelistirme/03-dokum-bolumler.md`).
 * `[data-ses-kok]` içindeki her `button[data-ses-git="<saniye>"]` o kökteki çaları o saniyeye götürür ve çalar.
 * - Çalma dokunuşun içinde başlar (iOS oynatmayı yalnız kullanıcı dokunuşunda başlatır).
 * - Ses daha inmemişse (preload="none") konum "varsayılan başlangıç" olur; üst veri gelince bir kez daha bakılır.
 * - Çalan bölümün düğmesi `aria-current="true"` taşır (yalnız `data-bolum` düğmeleri).
 * Dinleyiciler belge düzeyinde bir kez bağlanır: sayfa geçişinde birikmez, yeni sayfanın düğmelerine de yeter.
 */
let bagli = false;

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

export function sesDugmeleriniBagla() {
  if (bagli) return;
  bagli = true;
  document.addEventListener("click", (e) => {
    const dugme = (e.target as Element | null)?.closest?.<HTMLElement>("[data-ses-git]");
    if (!dugme) return;
    const ses = dugme.closest("[data-ses-kok]")?.querySelector("audio");
    const sn = Number(dugme.dataset.sesGit);
    if (!ses || !Number.isFinite(sn)) return;
    e.preventDefault();
    sesiGotur(ses, sn);
    const kok = dugme.closest("[data-ses-kok]");
    if (kok) bolumuIsaretle(kok, sn);
  });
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
