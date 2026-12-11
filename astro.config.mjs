import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

/**
 * Remark plugin: transforms ```mermaid fenced blocks into raw <pre class="mermaid">
 * before Shiki runs, so client-side Mermaid can render clean architecture diagrams.
 */
function remarkMermaid() {
  return (tree) => {
    function walk(node) {
      if (!node || !Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        if (child && child.type === "code" && child.lang === "mermaid") {
          const escaped = String(child.value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
          node.children[i] = {
            type: "html",
            value: `<figure class="mermaid-figure"><pre class="mermaid">${escaped}</pre></figure>`,
          };
        } else {
          walk(child);
        }
      }
    }
    walk(tree);
  };
}

export default defineConfig({
  site: "https://kuailebozi.github.io",
  output: "static",
  trailingSlash: "ignore",
  integrations: [sitemap()],
  markdown: {
    remarkPlugins: [remarkMermaid, remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      theme: "night-owl",
      wrap: false,
    },
  },
});
