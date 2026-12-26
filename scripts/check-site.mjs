// Static site check: runs in CI on every pull request (no dependencies).
//
// For every .html page it checks that
//   - each local link, script, stylesheet and image points to a file that exists
//     (clean URLs like /about are matched to about.html or about/index.html),
//   - the page has a <title>, a lang attribute and a meta description,
//   - every <img> has an alt attribute (alt="" is fine for decoration),
//   - every JSON-LD block is valid JSON.
// It also checks that sitemap.xml, manifest.json and sw.js only name files that
// exist. Exits with an error listing every problem found.
//
// Usage: node scripts/check-site.mjs [site folder, default "."]

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";

const root = resolve(process.argv[2] || ".");
const SKIP_DIRS = new Set([".git", "node_modules", ".github", "_studio"]);
const problems = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith(".html")) out.push(full);
  }
  return out;
}

function siteFileExists(urlPath) {
  const clean = decodeURIComponent(urlPath.split("#")[0].split("?")[0]);
  if (!clean || clean === "/") return existsSync(join(root, "index.html"));
  const target = join(root, clean);
  if (existsSync(target) && statSync(target).isFile()) return true;
  if (existsSync(target + ".html")) return true;
  if (existsSync(join(target, "index.html"))) return true;
  return false;
}

function isLocal(url) {
  return url && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{|\$)/i.test(url) && !url.includes("${");
}

const pages = walk(root);
for (const page of pages) {
  const rel = relative(root, page);
  const html = readFileSync(page, "utf8");
  // Ignore anything inside <script> and comments when looking for links, so
  // template strings in JavaScript don't count as broken links.
  const markup = html.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "");

  for (const match of markup.matchAll(/\s(?:href|src)\s*=\s*["']([^"']+)["']/gi)) {
    const url = match[1].trim();
    if (!isLocal(url)) continue;
    const sitePath = url.startsWith("/") ? url : "/" + relative(root, resolve(dirname(page), url));
    if (!siteFileExists(sitePath)) problems.push(`${rel}: link to missing file ${url}`);
  }
  for (const match of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    const url = match[1].trim();
    if (!isLocal(url)) continue;
    const sitePath = url.startsWith("/") ? url : "/" + relative(root, resolve(dirname(page), url));
    if (!siteFileExists(sitePath)) problems.push(`${rel}: script ${url} is missing`);
  }

  const isRedirectStub = /http-equiv=["']refresh["']/i.test(html);
  const isNoindex = /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html);
  if (!isRedirectStub) {
    if (!/<title>[^<]+<\/title>/i.test(html)) problems.push(`${rel}: no <title>`);
    if (!/<html[^>]*\slang=/i.test(html)) problems.push(`${rel}: <html> has no lang attribute`);
    // Pages kept out of search (noindex) don't need a description.
    if (!isNoindex && !/<meta[^>]+name=["']description["']/i.test(html)) problems.push(`${rel}: no meta description`);
  }
  for (const match of markup.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\salt\s*=/i.test(match[0])) problems.push(`${rel}: image without alt: ${match[0].slice(0, 90)}`);
  }
  for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      JSON.parse(match[1]);
    } catch (err) {
      problems.push(`${rel}: JSON-LD is not valid JSON (${err.message})`);
    }
  }
}

const sitemap = join(root, "sitemap.xml");
if (existsSync(sitemap)) {
  for (const match of readFileSync(sitemap, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = new URL(match[1].trim()).pathname;
    if (!siteFileExists(path)) problems.push(`sitemap.xml: ${match[1]} has no matching page`);
  }
}

const manifest = join(root, "manifest.json");
if (existsSync(manifest)) {
  try {
    const data = JSON.parse(readFileSync(manifest, "utf8"));
    for (const icon of data.icons || []) {
      if (isLocal(icon.src) && !siteFileExists(icon.src.startsWith("/") ? icon.src : "/" + icon.src)) {
        problems.push(`manifest.json: icon ${icon.src} is missing`);
      }
    }
  } catch (err) {
    problems.push(`manifest.json is not valid JSON (${err.message})`);
  }
}

const sw = join(root, "sw.js");
if (existsSync(sw)) {
  const list = readFileSync(sw, "utf8").match(/ASSETS\s*=\s*\[([\s\S]*?)\]/);
  for (const match of (list?.[1] || "").matchAll(/["']([^"']+)["']/g)) {
    if (!siteFileExists(match[1])) problems.push(`sw.js: cached file ${match[1]} is missing (the service worker won't install)`);
  }
}

if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join("\n"));
  console.error(`\n${problems.length} problem(s) in ${pages.length} pages`);
  process.exit(1);
}
console.log(`All checks passed for ${pages.length} pages`);
