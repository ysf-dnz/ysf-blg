import { describe, expect, it } from "vitest";
import { HIZLAR, hizMetni, sonrakiHiz, toplamSure } from "@/features/posts/ses.ts";

const ses = (duration: number) => ({ duration }) as HTMLMediaElement;
const kart = (sesSure?: string) => ({ dataset: sesSure === undefined ? {} : { sesSure } }) as unknown as HTMLElement;

describe("sesli özet çaları: saf parçalar", () => {
  it("hız metni Türkçe ondalıkla yazılır", () => {
    expect(hizMetni(1)).toBe("1×");
    expect(hizMetni(1.25)).toBe("1,25×");
    expect(hizMetni(0.75)).toBe("0,75×");
  });
  it("hız sırayla döner; listede olmayan değerden 1'e gelir", () => {
    expect(HIZLAR[0]).toBe(1);
    const tur = [1];
    for (let i = 0; i < HIZLAR.length; i++) tur.push(sonrakiHiz(tur.at(-1)!));
    expect(tur).toEqual([1, 1.25, 1.5, 2, 0.75, 1]);
    expect(sonrakiHiz(3)).toBe(1);
  });
  it("toplam süre: üst veri geldiyse sesten, gelmediyse karttan; ikisi de yoksa 0", () => {
    expect(toplamSure(ses(1465.3), kart("1245"))).toBe(1465.3);
    expect(toplamSure(ses(NaN), kart("1245"))).toBe(1245);
    expect(toplamSure(ses(Infinity), kart("1245"))).toBe(1245);
    expect(toplamSure(ses(0), kart())).toBe(0);
    expect(toplamSure(ses(NaN), null)).toBe(0);
    expect(toplamSure(ses(NaN), kart("bozuk"))).toBe(0);
  });
});
