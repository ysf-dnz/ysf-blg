/** Telefon menüsü ve sayfa altının ortak bağlantı grupları. Topluluk sayfaları yalnız Türkçedir. */
import { localizePath, useTranslations, type Lang } from "@/lib/i18n/index.ts";
import { R } from "@/lib/routes.ts";

export interface MenuGrubu {
  baslik: string;
  linkler: { href: string; ad: string }[];
}

export function menuGruplari(lang: Lang): MenuGrubu[] {
  const t = useTranslations(lang);
  const site = [
    { href: localizePath("/yazilar", lang), ad: t("nav.yazilar") },
    { href: localizePath("/kutuphane", lang), ad: t("nav.kutuphane") },
    { href: localizePath("/projeler", lang), ad: t("nav.projeler") },
    { href: localizePath("/hakkimda", lang), ad: t("nav.hakkimda") },
  ];
  if (lang === "en") return [{ baslik: t("menu.kesfet"), linkler: [...site, { href: R.topluluk, ad: "Topluluk" }] }];
  return [
    { baslik: t("menu.kesfet"), linkler: [{ href: R.sor, ad: "Kütüphaneye sor" }, ...site, { href: R.kurslar, ad: "Kurslar" }] },
    {
      baslik: "Topluluk",
      linkler: [
        { href: R.topluluk, ad: "Akış" },
        { href: R.kulupler, ad: "Kulüpler" },
        { href: R.etkinlikler, ad: "Etkinlikler" },
        { href: R.gundem, ad: "Gündem" },
        { href: R.lider, ad: "Liderlik" },
        { href: R.harita, ad: "Harita" },
      ],
    },
    {
      baslik: "Üret",
      linkler: [
        { href: R.uye.yaz(), ad: "Yazı yaz" },
        { href: R.uye.quizOlustur, ad: "Quiz hazırla" },
        { href: R.uye.egitimOlustur, ad: "Kurs oluştur" },
      ],
    },
  ];
}
