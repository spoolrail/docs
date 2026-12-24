import { docsSchema } from "@astrojs/starlight/schema";
import { glob } from "astro/loaders";
import { defineCollection } from "astro:content";

export const collections = {
  docs: defineCollection({
    // Rendered pages are not cached, since Astro would keep serving them after
    // a change to the code block settings in ec.config.mjs.
    loader: glob({
      base: "./src/content/docs",
      pattern: "**/[^_]*.{md,mdx}",
      deferRender: true,
    }),
    schema: docsSchema(),
  }),
};
