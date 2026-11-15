// Public site only: trims a page to the ## sections listed in ONLY_SECTIONS (src/public-scope.mjs).
// Imports and anything before the first ## stay; each kept section runs to the next ##.
import path from "node:path";
import { toString } from "mdast-util-to-string";
import { ONLY_SECTIONS } from "../public-scope.mjs";

export default function remarkPublic() {
  return (tree, file) => {
    const keep = ONLY_SECTIONS[path.basename(file.path || "", ".mdx")];
    if (!keep) return;
    let inKept = true;
    tree.children = tree.children.filter((node) => {
      if (node.type === "heading" && node.depth === 2) inKept = keep.some((t) => toString(node).trim().startsWith(t));
      return inKept || node.type === "mdxjsEsm" || node.type === "yaml";
    });
  };
}
