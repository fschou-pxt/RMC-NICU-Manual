import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { docsLoader } from "@astrojs/starlight/loaders";
import { docsSchema } from "@astrojs/starlight/schema";
import { LEFT_OUT } from "./public-scope.mjs";

// Starlight's loader, minus the pages the public site leaves out
const docs = docsLoader();
const loader = { ...docs, load: async (ctx) => { await docs.load(ctx); for (const id of LEFT_OUT) ctx.store.delete(id); } };

export const collections = {
  docs: defineCollection({
    loader,
    // chapterId: the chapter's Quarto id (for @sec- links); source: the .qmd it was converted from
    schema: docsSchema({ extend: z.object({ chapterId: z.string().optional(), source: z.string().optional() }) }),
  }),
};
