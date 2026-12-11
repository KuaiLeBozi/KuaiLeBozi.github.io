import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { SITE_META } from "../data/site";
import { getPublishedPosts } from "../utils/posts";

export async function GET(context: APIContext) {
  const posts = await getPublishedPosts();
  return rss({
    title: SITE_META.siteTitle,
    description: SITE_META.description,
    site: context.site ?? SITE_META.siteUrl,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.summary,
      pubDate: post.data.pubDate,
      categories: [post.data.category, ...post.data.tags],
      link: `/posts/${post.id}/`,
    })),
    customData: `<language>zh-CN</language>`,
  });
}
