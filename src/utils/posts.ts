import { getCollection, type CollectionEntry } from "astro:content";

export type PostEntry = CollectionEntry<"posts">;

export function formatDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function estimateReadingMinutes(body = ""): number {
  const cleaned = body.replace(/```[\s\S]*?```/g, (block) => block.slice(0, 400));
  const cjkChars = (cleaned.match(/[\u4e00-\u9fff]/g) || []).length;
  const latinWords = (cleaned.replace(/[\u4e00-\u9fff]/g, " ").match(/\S+/g) || []).length;
  const minutes = Math.ceil((cjkChars / 360) + (latinWords / 200));
  return Math.max(2, minutes);
}

export async function getPublishedPosts(): Promise<PostEntry[]> {
  const entries = await getCollection("posts", ({ data }) => !data.draft);
  return entries.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export function collectTagCounts(posts: PostEntry[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.data.tags) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
