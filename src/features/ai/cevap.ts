/** Akan cevabı ekrana dizilecek bloklara çevirir. Saf (DOM yok): birim sınanır. HTML üretmez. */
export type Akis = { d: string } | { no: number };
export type Satir = ({ metin: string; kalin?: boolean } | { no: number })[];
export type Blok = { tur: "p"; satir: Satir } | { tur: "ul"; maddeler: Satir[] };

// Kaynak numarası metnin içinde tek özel karakter olarak taşınır; modelin yazdığı aynı aralık atılır
const TABAN = 0xe000;
const OZEL = /[\ue000-\uf8ff]/g;

function satirIci(ham: string): Satir {
  const satir: Satir = [];
  let kalin = false;
  for (const p of ham.split(/(\*\*|[\ue000-\uf8ff])/)) {
    if (!p) continue;
    if (p === "**") kalin = !kalin;
    else if (p.length === 1 && p >= "\ue000" && p <= "\uf8ff") {
      const no = p.charCodeAt(0) - TABAN;
      const son = satir.at(-1);
      if (!(son && "no" in son && son.no === no)) satir.push({ no });
    } else satir.push(kalin ? { metin: p, kalin } : { metin: p });
  }
  return satir;
}

export function bloklaraAyir(akis: Akis[]): Blok[] {
  const metin = akis
    .map((a) => ("no" in a ? String.fromCharCode(TABAN + a.no) : a.d.replace(OZEL, "")))
    .join("")
    // Atıf, bloğun sonundaki satır sonundan sonra gelir: ait olduğu cümlenin satırına geri alınır
    .replace(/(\s+)([\ue000-\uf8ff]+)/g, "$2$1");
  const bloklar: Blok[] = [];
  let bosluk = true;
  for (const ham of metin.split("\n")) {
    const s = ham.trim();
    if (!s) {
      bosluk = true;
      continue;
    }
    const madde = s.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/);
    const son = bloklar.at(-1);
    if (madde) {
      if (son?.tur === "ul") son.maddeler.push(satirIci(madde[1]!));
      else bloklar.push({ tur: "ul", maddeler: [satirIci(madde[1]!)] });
    } else {
      const duz = s.replace(/^#{1,6}\s+/, "");
      if (!bosluk && son?.tur === "p") son.satir.push({ metin: " " }, ...satirIci(duz));
      else bloklar.push({ tur: "p", satir: satirIci(duz) });
    }
    bosluk = false;
  }
  return bloklar;
}
