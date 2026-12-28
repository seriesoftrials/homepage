import { access, cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { buildStoryPage } from "./story-page.mjs";
import { applicationPages } from "../content/application-pages.mjs";
import applications from "../content/applications.json" with { type: "json" };
import { applicationCopy } from "../grainy/src/application-copy.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = resolve(root, "grainy");
const output = resolve(root, "public/grainy");

await mkdir(output, { recursive: true });
execFileSync(process.execPath, [resolve(root, 'node_modules/@tailwindcss/cli/dist/index.mjs'), '-i', resolve(source, 'shadcn.css'), '-o', resolve(output, 'shadcn.css'), '--minify'], { cwd: root, stdio: 'inherit' });
await cp(resolve(source, "public"), output, { recursive: true });
const [template, intro, supportTemplate, live, japaneseFonts, siteCardStyles, keyboardFocus, css, sectionCaption] = await Promise.all([
  readFile(resolve(source, "index.html"), "utf8"),
  readFile(resolve(source, "intro.html"), "utf8"),
  readFile(resolve(source, "support.html"), "utf8"),
  readFile(resolve(source, "live.html"), "utf8"),
  readFile(resolve(source, "public/fonts/pretendard-jp/font-face.css"), "utf8"),
  readFile(resolve(source, "components/site-card.css"), "utf8"),
  readFile(resolve(source, "public/keyboard-focus.css"), "utf8"),
  readFile(resolve(source, "public/ver2.css"), "utf8"),
  readFile(resolve(source, "components/section-caption.html"), "utf8"),
]);
const article = intro.match(/<article class="manifesto">[\s\S]*?<\/article>/)?.[0];
if (!article || !template.includes("<!-- SPIRIT_ORIGIN_ARTICLE -->")) {
  throw new Error("The Spirit reader needs the original intro article.");
}
const html = template
  .replace(/<!-- SECTION_CAPTION ([a-zA-Z]+)( large)? \| ([^\r\n]+?) -->/g, (_, key, large, label) =>
    sectionCaption.trim()
      .replace("{{variant}}", large ? " section-caption--large" : "")
      .replace("{{key}}", key)
      .replace("{{label}}", () => label.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")))
  .replace("<!-- SPIRIT_ORIGIN_ARTICLE -->", article);
const recruitmentTemplate = await readFile(resolve(source, "components/application-recruitment.html"), "utf8");
const cohort = applications.current;
const recruitment = recruitmentTemplate
  .replaceAll("{{cohort}}", cohort)
  .replaceAll("{{opensAt}}", applications.cohorts[cohort].opensAt)
  .replace("{{title}}", applicationCopy(cohort).ko.recruitmentTitle);
const homepage = applications.homepageRecruitment ? html
  .replace('class="intro-pending"', 'class="home-recruitment"')
  .replace("<!-- HOME_RECRUITMENT_STYLES -->", '<link rel="stylesheet" href="/application.css?v=13" />')
  .replace(/<!-- HOME_HERO_START -->[\s\S]*?<!-- HOME_HERO_END -->/, () => recruitment.trim())
  : html;
const story = buildStoryPage(homepage, intro);
const header = template.match(/<header class="hero-header" data-page-nav>[\s\S]*?<\/header>/)?.[0];
if (!header || !supportTemplate.includes("<!-- SUPPORT_SITE_HEADER -->")) {
  throw new Error("The support page needs the shared header.");
}
const supportHeader = header
  .replace('href="#top"', 'href="/"')
  .replace('aria-label="SERIAL 맨 위로" data-i18n-aria="homeLabel"', 'aria-label="SERIAL 홈으로" data-i18n-aria="supportHomeLabel"')
  .replace(/^[ \t]*<nav class="hero-nav"[^>]*>[\s\S]*?<\/nav>\r?\n/m, "")
  .replace(/^[ \t]*<div class="mobile-menu"[^>]*>[\s\S]*?<\/nav>\s*<\/div>\r?\n/m, "");
const support = supportTemplate.replace("<!-- SUPPORT_SITE_HEADER -->", supportHeader);

const applicationTemplate = await readFile(resolve(source, "application.html"), "utf8");
const languageSwitcher = header.match(/<div class="language-switcher"[\s\S]*?<\/div>\s*<\/div>/)?.[0];
const themeToggle = header.match(/<button class="theme-toggle"[\s\S]*?<\/button>/)?.[0];
if (!languageSwitcher || !themeToggle) throw new Error("Missing application header.");
const applicationDocuments = new Map();
// The former recruitment menu now lives on the homepage.
await rm(resolve(output, "application", `${cohort}.html`), { force: true });
for (const { cohort, view, path } of applicationPages) {
  const copy = applicationCopy(cohort).ko;
  const titleKey = view === "edit" ? "editApplication" : "applicationTitle";
  const blocks = {
    ARCHIVE: view === "archive",
    FORM: view === "write" || view === "edit",
    RETURN: view === "write" || view === "edit",
    INFO: view === "write",
    VERIFY: view === "edit",
    EDIT_LINK: view === "write",
    REVERIFY: view === "edit",
  };
  const document = Object.entries(blocks).reduce((markup, [block, show]) => {
    const pattern = new RegExp(`<!-- APPLICATION_${block} -->([\\s\\S]*?)<!-- END_APPLICATION_${block} -->`);
    return markup.replace(pattern, (_, body) => show ? body : "");
  }, applicationTemplate);
  const page = document
    .replaceAll("{{cohort}}", cohort)
    .replaceAll("{{view}}", view)
    .replaceAll("{{path}}", path)
    .replaceAll("{{titleKey}}", titleKey)
    .replaceAll("{{title}}", copy[titleKey])
    .replace("<!-- LANGUAGE_SWITCHER -->", () => languageSwitcher)
    .replace("<!-- THEME_TOGGLE -->", () => themeToggle)
    .replace(/(data-i18n="(\w+)">)[^<]*/g, (html, attr, key) => copy[key] ? attr + copy[key] : html);
  applicationDocuments.set(path, page);
  const file = resolve(output, "." + path + ".html");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, page);
}
await Promise.all([
  writeFile(resolve(output, "index.html"), homepage),
  writeFile(resolve(output, "ver2.html"), html),
  writeFile(resolve(output, "intro.html"), story),
  writeFile(resolve(output, "support.html"), support),
  writeFile(resolve(output, "live.html"), live),
  writeFile(resolve(output, "ver2.css"), `${japaneseFonts}\n${siteCardStyles}\n${css}\n${keyboardFocus}`),
  build({
    entryPoints: ["ver2-hero", "support", "live", "application"].map(name => resolve(source, `src/${name}.js`)),
    outdir: output,
    bundle: true,
    format: "esm",
    splitting: true,
    chunkNames: "chunks/[name]-[hash]",
    define: { 'process.env.NODE_ENV': '"production"' },
    platform: "browser",
    target: "es2020",
    minify: true,
    legalComments: "eof",
  }),
]);

// Catch incomplete asset transfers before development or production starts.
const routes = new Set(["/", "/index.html", "/ver2", "/intro", "/support", "/login", "/live/manage", "/application", ...applicationDocuments.keys()]);
const references = new Set();
for (const page of [homepage, html, story, support, live, ...applicationDocuments.values()]) {
  for (const match of page.matchAll(/(?:src|href)=["'](\/[^"']*)["']/g)) {
    references.add(match[1]);
  }
  for (const match of page.matchAll(/data-spirit-frames="([^"]+)"/g)) {
    match[1].split(",").forEach((url) => references.add(url));
  }
}
async function checkCss(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await checkCss(path);
    else if (entry.name.endsWith(".css")) {
      const text = await readFile(path, "utf8");
      for (const match of text.matchAll(/url\(["']?(\/[^)"']+)["']?\)/g)) {
        references.add(match[1]);
      }
    }
  }
}
await checkCss(output);
for (const url of references) {
  const pathname = new URL(url, "http://localhost").pathname;
  if (!routes.has(pathname)) await access(resolve(output, `.${pathname}`));
}
console.log(`Grainy landing built; ${references.size} local references verified.`);
