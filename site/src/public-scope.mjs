// What the public site (npm run build:public, PUBLIC=1) leaves out. The password-protected preview has everything.
// Left-out pages are not built at all, so they are absent from the menu, search, Ask's knowledge file and the page list.
export const PUBLIC = process.env.PUBLIC === "1";
export const LEFT_OUT = PUBLIC ? ["telemedicine", "phone-numbers"] : []; // internal numbers and remote-session steps
// pages trimmed to some of their top-level (##) sections, by heading text
export const ONLY_SECTIONS = PUBLIC ? { operations: ["Interdepartmental Agreements"] } : {};
