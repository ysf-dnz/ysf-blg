/**
 * Claude kullanım sınırı. Şema değişikliği istemesin diye sayaç `cron_runs` tablosunda tutulur (tek atış
 * kilitleriyle aynı (job, period_key) deseni): job "ai-istek", period_key "{TR günü}:{takma ad}:{rastgele}".
 * Sayım ve yazım danışma kilidi altında tek işlemde: paralel istekler sınırı aşamaz (kilit sınıfı 51).
 * Ziyaretçi ham IP'siyle değil, güne bağlı HMAC takma adıyla sayılır; ertesi günkü takma ad başkadır.
 * Sayaç çalışmazsa Claude'a GİDİLMEZ (kapalı kalır): sınırsız harcama riski alınmaz.
 */
import { randomUUID } from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db/client.ts";
import { kisaHash } from "@/lib/davet.ts";
import { gunKey } from "@/lib/rewards.ts";
import { sinirlar } from "./ayar.ts";

export const AI_ISTEK = "ai-istek";

export type KotaSonucu = "tamam" | "gunluk" | "kisi";

/** Bir Claude isteği için yer ayırır. "tamam" dışında hiçbir sonuçta Claude çağrılmaz. */
export async function kotaAl(ip: string, simdi: Date = new Date()): Promise<KotaSonucu> {
  const { gunluk, kisi } = sinirlar();
  const gun = gunKey(simdi);
  const takma = kisaHash(`${gun}|${ip}`, "a");
  const say = (onek: string) =>
    sql`(select count(*) from ${schema.cronRuns} where job = ${AI_ISTEK}::text and period_key like ${`${onek}%`}::text)`;
  const [, sonuc] = await db.batch([
    db.execute(sql`select pg_advisory_xact_lock(51, 0)`),
    db.execute(sql`
      with sayim as (select ${say(`${gun}:`)}::int as toplam, ${say(`${gun}:${takma}:`)}::int as kisi),
      yazim as (
        insert into ${schema.cronRuns} (job, period_key)
        select ${AI_ISTEK}::text, ${`${gun}:${takma}:${randomUUID()}`}::text from sayim
        where toplam < ${gunluk}::int and kisi < ${kisi}::int
        returning 1
      )
      select toplam, (select count(*) from yazim)::int as yazildi from sayim`),
  ]);
  const satir = sonuc.rows[0] as { toplam: number; yazildi: number };
  if (Number(satir.yazildi) === 1) return "tamam";
  return Number(satir.toplam) >= gunluk ? "gunluk" : "kisi";
}

/** Eski sayaç satırlarını siler (günlük cron; SAKLAMA_GUN.aiIstek) */
export async function kotaTemizle(gun: number, simdi: Date = new Date()): Promise<number> {
  const silinen = await db
    .delete(schema.cronRuns)
    .where(and(eq(schema.cronRuns.job, AI_ISTEK), lt(schema.cronRuns.ranAt, new Date(simdi.getTime() - gun * 864e5))))
    .returning({ id: schema.cronRuns.id });
  return silinen.length;
}
