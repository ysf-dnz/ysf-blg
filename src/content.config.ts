import { defineCollection, z } from "astro:content";
import { glob, file } from "astro/loaders";
import { CATEGORIES, KAYNAK_TURLERI } from "./lib/types.ts";
import { modulSchema } from "./features/modules/schema.ts";
import { bosuAt } from "./lib/bos-alan.ts";
import kutuphanem from "./data/kutuphanem.json";
import booksOverrides from "./data/books-overrides.json";
import bookTitlesTr from "./data/book-titles-tr.json";
import booksManual from "./data/books-manual.json";

const bosOlabilir = <T extends z.ZodTypeAny>(t: T) => z.preprocess(bosuAt, t.optional());

const notebookIds = new Set(kutuphanem.notebooks.map((n) => n.id));

// id'ler uzantısız tutulur: tr/merhaba-dunya, hakkimda.tr
const stripExt = ({ entry }: { entry: string }) => entry.replace(/\.mdx$/, "");

const posts = defineCollection({
  loader: glob({
    pattern: "**/*.mdx",
    base: "./src/content/posts",
    generateId: stripExt,
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      description: z.string().min(1),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      category: z.enum(CATEGORIES),
      tags: z.array(z.string()).default([]),
      cover: image().optional(),
      draft: z.boolean().default(false),
      lang: z.enum(["tr", "en"]),
      translationOf: z.string().optional(),
      kaynaklar: z
        .array(
          z.object({
            baslik: z.string(),
            url: z.string().url(),
            tur: z.enum(KAYNAK_TURLERI).optional(),
          }),
        )
        .optional(),
      // Kitap yazısı (Reel → DM → yazı hattı; KOK/otomasyon/PLAN.md 7.4). Hepsi isteğe bağlı.
      // liste: false → adresinde açılır, noindex taşır; liste yüzeylerinde görünmez (lib/posts.ts listedeMi)
      liste: z.boolean().default(true),
      // Kod Reel'de söylenen sözcüktür ve Türkçe büyük harf taşıyabilir (GÖKDELEN, SİSTEM).
      kod: bosOlabilir(z.string().regex(/^[A-ZÇĞİÖŞÜ0-9]{2,30}$/)),
      reel: bosOlabilir(z.string().url().startsWith("https://")),
      kitap: bosOlabilir(
        z.object({
          ad: z.string().min(1),
          yazar: z.string().min(1),
          yayinevi: z.string().optional(),
          yil: z.number().int().optional(),
          resmiSayfa: z.string().url().startsWith("https://").optional(),
          // https adresi ya da public/ altında kök-göreli yol (/yazilar-medya/...)
          kapak: z.string().regex(/^(https:\/\/|\/)/).optional(),
          // Kuyruktaki öncelik sınıfı (1 yapay zekâ çekirdek, 2 yazılım ve mühendislik, 3 strateji ve kişisel gelişim,
          // 4 niş alan): ilgili yazılar ve sıradaki kitap kuralına girer (lib/ilgili.ts)
          sinif: z.number().int().min(1).max(4).optional(),
        }),
      ),
      teslimat: bosOlabilir(
        z.object({
          baslik: z.string().min(1),
          gorsel: z.string().regex(/^(https:\/\/|\/)/),
        }),
      ),
      podcast: bosOlabilir(
        z
          .object({
            url: z.string().regex(/^(https:\/\/|\/)/),
            sureSn: z.number().int().positive().optional(),
            // Bölümün Spotify bağlantısı (varsa kartta "Spotify'da dinle" çıkar). Çalar yine sitededir.
            spotify: z.string().url().startsWith("https://open.spotify.com/").optional(),
            // Sesli özetin bölümleri (kitap-reels yd-yazi, dökümden): dokununca çalar o saniyeye gider.
            bolumler: z
              .array(z.object({ sn: z.number().int().nonnegative(), baslik: z.string().min(1).max(80) }))
              .min(2)
              .max(12)
              .optional(),
          })
          .superRefine((p, ctx) => {
            const b = p.bolumler ?? [];
            for (let i = 1; i < b.length; i++) {
              if (b[i]!.sn <= b[i - 1]!.sn) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "podcast.bolumler başlangıca göre artan sırada olmalı" });
            }
            if (p.sureSn && b.some((x) => x.sn >= p.sureSn!)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "podcast.bolumler sesin süresi içinde olmalı" });
          }),
      ),
      // Kitabın tek sayfalık görsel özeti: NotebookLM'in ürettiği HTML, kitap-reels `araclar/cheatsheet.mjs`
      // ile temizlenip public/cheatsheet/<slug>.html olarak konur. `sayfa` yalnız sitenin kendi yoludur
      // (dış adres olamaz: sayfa güvenilmez kaynaktan gelir, temizlenmiş kopyası burada durur).
      cheatsheet: bosOlabilir(
        z.object({
          sayfa: z.string().regex(/^\/cheatsheet\/[a-z0-9]+(?:-[a-z0-9]+)*\.html$/),
          gorsel: z.string().regex(/^(https:\/\/|\/)/),
          baslik: z.string().min(1).optional(),
        }),
      ),
      slaytlar: bosOlabilir(z.array(z.string().regex(/^(https:\/\/|\/)/))),
      sss: bosOlabilir(z.array(z.object({ soru: z.string().min(1), cevap: z.string().min(1) }))),
      kutuphaneNode: z
        .string()
        .uuid()
        .optional()
        .superRefine((id, ctx) => {
          // Kırık yazı↔defter bağı build'i kırar
          if (id && !notebookIds.has(id)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `kutuphaneNode "${id}" kutuphanem.json'da yok — npm run sync:kutuphanem çalıştırın veya id'yi düzeltin`,
            });
          }
        }),
    }),
});

// Sesli özetin dökümü (kitap-reels araclar/dokum.mjs > dokum-site.json): dosya adı yazının slug'ı.
// Yazının sayfasına konmaz; /yazilar/<slug>/dokum sayfası ve listedeki yazının .md çıktısı okur.
const dokumler = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/dokumler", generateId: ({ entry }) => entry.replace(/\.json$/, "") }),
  schema: z.object({
    surum: z.number().int().optional(),
    dil: z.literal("tr"),
    sureSn: z.number().int().positive(),
    kaynak: z.string().min(1),
    olusturuldu: z.coerce.date(),
    paragraflar: z.array(z.object({ sn: z.number().int().nonnegative(), metin: z.string().min(1) })).min(1),
  }),
});

const singletons = defineCollection({
  loader: glob({
    pattern: "*.mdx",
    base: "./src/content/singletons",
    generateId: stripExt,
  }),
  schema: z.object({
    title: z.string(),
    lang: z.enum(["tr", "en"]),
  }),
});

const stories = defineCollection({
  loader: glob({
    pattern: "*.yaml",
    base: "./src/content/stories",
    generateId: ({ entry }) => entry.replace(/\.yaml$/, ""),
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      cover: image(),
      ringColor: z.string().optional(),
      targetUrl: z.string().url(),
      targetType: z.enum([
        "internal",
        "medium",
        "youtube",
        "instagram",
        "external",
      ]),
      // slides varsa site içi story viewer açılır; yoksa doğrudan targetUrl
      slides: z
        .array(
          z.object({
            image: image().optional(),
            title: z.string().optional(),
            text: z.string().optional(),
            durationMs: z.number().int().positive().default(5000),
            cta: z
              .object({ label: z.string(), url: z.string().url() })
              .optional(),
          }),
        )
        .optional(),
      publishedAt: z.coerce.date(),
      expiresAt: z.coerce.date().optional(),
      pinned: z.boolean().default(false),
      order: z.number().default(0),
    }),
});

const libraryCategories = defineCollection({
  loader: file("src/data/kutuphanem.json", {
    parser: (text) => JSON.parse(text).categories,
  }),
  schema: z.object({
    id: z.string(),
    name: z.string(),
    full: z.string().optional(),
    color: z.string(),
    notebookCount: z.number().int().nonnegative(),
  }),
});

const libraryNotebooks = defineCollection({
  loader: file("src/data/kutuphanem.json", {
    parser: (text) => JSON.parse(text).notebooks,
  }),
  schema: z.object({
    id: z.string().uuid(),
    name: z.string(),
    nameEn: z.string().optional(),
    category: z.string(),
    color: z.string(),
    sourceCount: z.number().int().nonnegative(),
    shared: z.boolean(),
    notebookUrl: z.string().url(),
  }),
});

const books = defineCollection({
  loader: file("src/data/books.json", {
    // Katmanlar: Drive sync + elle eklenenler → küratörlük ezmesi → TR başlık
    parser: (text) => {
      const raw = JSON.parse(text).books as { id: string }[];
      const manual = booksManual.books as { id: string }[];
      const overrideList = booksOverrides.overrides as {
        id: string;
        hidden?: boolean;
        order?: number;
        notebookId?: string;
        titleTr?: string;
      }[];
      const overrides = new Map(overrideList.map((o) => [o.id, o] as const));
      const titlesTr = bookTitlesTr as Record<string, string>;
      return [...raw, ...manual]
        .map((b) => {
          const o = overrides.get(b.id) ?? {};
          // Keystatic boş select/text'i "" yazar; boş değerler ezmesin
          const temiz = Object.fromEntries(
            Object.entries(o).filter(([, v]) => v !== "" && v !== undefined),
          );
          return {
            ...b,
            titleTr: titlesTr[b.id] ?? (b as { titleTr?: string }).titleTr,
            ...temiz,
          };
        })
        .filter((b) => !("hidden" in b && b.hidden));
    },
  }),
  schema: z.object({
    id: z.string(),
    title: z.string(),
    titleTr: z.string().optional(),
    author: z.string().optional(),
    format: z.enum(["pdf", "epub"]),
    // public/book-covers altında önceden küçültülmüş jpeg (sync üretir)
    cover: z.string().startsWith("/book-covers/").optional(),
      driveUrl: z.string().url(),
      sizeBytes: z.number().optional(),
      category: z.string().optional(),
      notebookId: z.string().uuid().optional(),
      order: z.number().optional(),
    }),
});

const booksQa = defineCollection({
  loader: glob({
    pattern: "*.yaml",
    base: "./src/content/books-qa",
    generateId: ({ entry }) => entry.replace(/\.yaml$/, ""),
  }),
  schema: z.object({
    bookId: z.string(),
    guncellenme: z.coerce.date(),
    bolumler: z
      .array(
        z.object({
          baslik: z.string(),
          sorular: z.array(
            z.object({
              soru: z.string(),
              cevap: z.string(), // markdown
            }),
          ),
        }),
      )
      .default([]),
    // NotebookLM'den bölüm bölüm Türkçe yeniden anlatım (kitap-ozet skill'i üretir)
    ozet: z
      .array(
        z.object({
          baslik: z.string(),
          icerik: z.string(), // markdown
        }),
      )
      .optional(),
  }),
});

const projeler = defineCollection({
  loader: glob({
    pattern: "*.yaml",
    base: "./src/content/projeler",
    generateId: ({ entry }) => entry.replace(/\.yaml$/, ""),
  }),
  schema: ({ image }) =>
    z.object({
      ad: z.string().min(1),
      aciklama: z.string().min(1),
      kapak: image().optional(),
      etiketler: z.array(z.string()).default([]),
      url: z.string().url().optional(),
      repoUrl: z.string().url().optional(),
      durum: z.enum(["aktif", "tamamlandi", "arsiv"]).default("aktif"),
      tarih: z.coerce.date(),
      order: z.number().default(0),
      oneCikan: z.boolean().default(false),
      icerik: z.string().optional(), // markdown gövde
      moduller: modulSchema,
    }),
});

// Kitap detay sayfasına panelden eklenen ek pencereler (id = Drive dosya id'si)
const bookExtras = defineCollection({
  loader: glob({
    pattern: "*.yaml",
    base: "./src/content/book-extras",
    generateId: ({ entry }) => entry.replace(/\.yaml$/, ""),
  }),
  schema: z.object({
    bookId: z.string(),
    moduller: modulSchema,
  }),
});

// Ana sayfa modülleri + footer sosyal linkleri (panelden yönetilir)
const siteConfig = defineCollection({
  loader: glob({
    pattern: "*.yaml",
    base: "./src/content/site",
    generateId: ({ entry }) => entry.replace(/\.yaml$/, ""),
  }),
  schema: z.object({
    moduller: modulSchema.optional(),
    // Kitap detay sayfası bölüm sırası (kitap-sayfa.yaml); listede olmayan
    // bölüm sayfada hiç görünmez
    sira: z
      .array(z.enum(["sorular", "ozet", "oku", "moduller", "planlar", "sohbet"]))
      .optional(),
    linkler: z
      .array(
        z.object({
          platform: z.enum([
            "github",
            "x",
            "linkedin",
            "instagram",
            "youtube",
            "medium",
            "mail",
            "whatsapp",
            "telegram",
            "rss",
            "website",
          ]),
          url: z.string().min(1),
          etiket: z.string().optional(),
        }),
      )
      .optional(),
  }),
});

export const collections = {
  dokumler,
  posts,
  singletons,
  stories,
  libraryCategories,
  libraryNotebooks,
  books,
  booksQa,
  projeler,
  bookExtras,
  siteConfig,
};
