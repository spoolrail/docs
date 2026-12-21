import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";

import { renderDocMarkdown } from "../markdown";

export const getStaticPaths: GetStaticPaths = async () => {
  const entries = await getCollection(
    "docs",
    ({ data }) => import.meta.env.MODE !== "production" || !data.draft,
  );

  return entries.map((entry) => ({
    params: { slug: entry.id || "index" },
    props: { entry },
  }));
};

export const GET: APIRoute = ({ props }) => {
  const { entry } = props as { entry: CollectionEntry<"docs"> };

  return new Response(renderDocMarkdown(entry), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
};
