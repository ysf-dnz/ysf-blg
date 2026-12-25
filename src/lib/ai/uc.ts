/** /api/ai/* uçlarının ortak parçaları: istek denetimi, önbellek, JSON çağrısı. */
import { createHash } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import type { APIContext } from "astro";
import { getCache } from "@vercel/functions";
import { claude, claudeVar, hataOzeti, model, yedekAyari } from "./ayar.ts";
import { kotaAl } from "./kota.ts";

/** Claude neden cevap yazmadı (okura söylenecek metin istemcide, yardimci.ts) */
export type Neden = "anahtar" | "gunluk" | "kisi" | "hata" | "yanit-yok";

const EN_COK_GOVDE = 4_000;

/**
 * Yalnız sitenin kendi sayfasından gelen küçük JSON gövdesi. Astro'nun köken denetimi form türlerine bakar;
 * application/json tarayıcıda ön uçuş ister, sec-fetch-site gönderen tarayıcıda ayrıca aynı köken istenir.
 */
export async function govdeOku(request: Request): Promise<Record<string, unknown> | null> {
  const koken = request.headers.get("sec-fetch-site");
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return null;
  if (koken !== null && koken !== "same-origin") return null;
  const ham = await request.text().catch(() => "");
  if (!ham || ham.length > EN_COK_GOVDE) return null;
  try {
    const v = JSON.parse(ham);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Tek satır düz metin: denetim ve yön değiştiren görünmez karakterler atılır */
export function temizMetin(x: unknown, enCok: number): string {
  if (typeof x !== "string") return "";
  return x
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, enCok);
}

export const json = (veri: unknown, status = 200) =>
  Response.json(veri, { status, headers: { "cache-control": "no-store" } });

/** Claude'a gidilebilir mi? Anahtar yoksa sayaç hiç çalışmaz; sayaç bozuksa kapalı kalır. */
export async function izinAl(context: Pick<APIContext, "clientAddress">): Promise<Neden | null> {
  if (!claudeVar()) return "anahtar";
  try {
    const k = await kotaAl(context.clientAddress);
    return k === "tamam" ? null : k;
  } catch (e) {
    console.error("ai kota:", e instanceof Error ? e.name : "hata");
    return "hata";
  }
}

const onbellek = () => getCache({ namespace: "ai" });
export const ozetle = (...p: string[]) => createHash("sha256").update(p.join("\u0000")).digest("hex").slice(0, 32);

export async function onbellektenOku<T>(anahtar: string): Promise<T | undefined> {
  return (await onbellek().get(anahtar).catch(() => undefined)) as T | undefined;
}
export async function onbellegeYaz(anahtar: string, deger: unknown, gun: number): Promise<void> {
  await onbellek().set(anahtar, deger, { ttl: gun * 86_400 }).catch(() => undefined);
}

/** Şemalı tek yanıt. Şemaya uymayan, kesilen ya da geri çevrilen yanıt null döner. */
export async function claudeJson(istek: { yonerge: string; metin: string; sema: object; enCok: number }): Promise<unknown> {
  const m = model();
  try {
    const y = await claude().beta.messages.create({
      model: m,
      max_tokens: istek.enCok,
      system: istek.yonerge,
      messages: [{ role: "user", content: istek.metin }],
      output_config: { effort: "low", format: { type: "json_schema", schema: istek.sema as Record<string, unknown> } },
      ...yedekAyari(m),
    });
    if (y.stop_reason !== "end_turn") {
      console.warn("ai json: kullanılamayan yanıt", y.stop_reason);
      return null;
    }
    return JSON.parse(y.content.flatMap((b: Anthropic.Beta.BetaContentBlock) => (b.type === "text" ? [b.text] : [])).join(""));
  } catch (e) {
    console.error("ai json:", hataOzeti(e));
    return null;
  }
}
