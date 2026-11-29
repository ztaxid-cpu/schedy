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

let standalone = readFileSync('index.html', 'utf8');
standalone = standalone.replace(/<script src="https?:\/\/[^"]+"><\/script>\s*/g, '');
standalone = standalone.replace(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/g, function (_m, href) {
  return '<style>\n' + readFileSync(href, 'utf8') + '\n</style>';
});
standalone = standalone.replace(/<script src="([^"]+)"><\/script>/g, function (_m, src) {
  return '<script>\n' + readFileSync(src, 'utf8') + '\n</script>';
});
if (/<script src=|<link rel="stylesheet"/.test(standalone)) throw new Error('standalone build has external refs');
writeFileSync('dist/schedy-standalone.html', standalone);
console.log('built public/ and dist/schedy-standalone.html');
