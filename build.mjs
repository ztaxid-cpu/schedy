// Build helpers for Podio Lite.
//
// The GitHub Pages site is the repository root itself — no build step. This
// script only produces two optional artefacts:
//   public/  — a copy of the site (used by the legacy Cloudflare Worker deploy)
//   dist/    — the single-file offline build (Podio-Lite.html)
//
// Run `bun scripts/configure.mjs` first if you want the Supabase URL and anon
// key baked into src/supabase-config.js.
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

rmSync('public', { recursive: true, force: true });
rmSync('dist', { recursive: true, force: true });
mkdirSync('public', { recursive: true });
mkdirSync('dist', { recursive: true });

copyFileSync('styles.css', 'public/styles.css');
copyFileSync('auth.css', 'public/auth.css');
copyFileSync('index.html', 'public/index.html');
copyFileSync('404.html', 'public/404.html');
cpSync('src', 'public/src', { recursive: true });

// --- standalone single file (offline / double-click) ------------------------
// Local CSS and scripts are inlined; remote scripts (the Supabase CDN build)
// are dropped so the file works with no network at all.
let standalone = readFileSync('index.html', 'utf8');

standalone = standalone.replace(/<script src="https?:\/\/[^"]+"><\/script>\s*/g, '');
standalone = standalone.replace(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/g, function (_match, href) {
  return '<style>\n' + readFileSync(href, 'utf8') + '\n</style>';
});
standalone = standalone.replace(/<script src="([^"]+)"><\/script>/g, function (_match, src) {
  return '<script>\n' + readFileSync(src, 'utf8') + '\n</script>';
});

if (/<script src=|<link rel="stylesheet"/.test(standalone)) {
  throw new Error('standalone build still references external files');
}

writeFileSync('dist/podio-lite-standalone.html', standalone);

console.log('built public/ and dist/podio-lite-standalone.html');
