export const prerender = true;
/**
 * GEO: listedeki her yazının ham markdown'ı /yazilar/<slug>.md olarak yayınlanır.
 * AI crawler'lar için düşük sürtünmeli erişim; llms.txt bunlara link verir.
 */
import type { APIContext } from "astro";
import { getEntry } from "astro:content";
import { getListedPosts, postSlug } from "@/lib/posts.ts";
import { dokumMarkdown } from "@/lib/dokum.ts";

export async function getStaticPaths() {
  const posts = await getListedPosts("tr");
  return posts.map((post) => ({
    params: { slug: postSlug(post) },
    props: { post },
  }));
}

export async function GET(context: APIContext) {
  const { post } = context.props as {
    post: Awaited<ReturnType<typeof getListedPosts>>[number];
  };
  // Sesli özetin dökümü (varsa): yapay zekâ tarayıcıları için düz metin; HTML sayfası şişmesin diye orada yok
  const dokum = post.data.podcast ? await getEntry("dokumler", postSlug(post)) : undefined;
  const body = [
    `# ${post.data.title}`,
    "",
    `> ${post.data.description}`,
    "",
    `Yazar: Yusuf Deniz · Tarih: ${post.data.pubDate.toISOString().slice(0, 10)} · Kategori: ${post.data.category}`,
    "",
    post.body ?? "",
    ...(dokum ? ["", dokumMarkdown(dokum.data.paragraflar, post.data.podcast?.bolumler ?? [])] : []),
  ].join("\n");
  return new Response(body, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
