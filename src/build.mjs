// npm install && npm run build   ->  index.html (one self-contained file)
import { build } from 'esbuild'; import { readFileSync as r, writeFileSync as w } from 'node:fs';
const d = new URL('.', import.meta.url), nodePaths = process.env.NODE_PATH ? [process.env.NODE_PATH] : [];
const o = await build({ entryPoints: [new URL('main.js', d).pathname.replaceAll('%20', ' ')], bundle: true, minify: true, format: 'esm', write: false, nodePaths, legalComments: 'inline' });
const js = o.outputFiles[0].text.replaceAll('</script', '<\\/script');
w(new URL('../index.html', d), r(new URL('index.html', d), 'utf8').replace('__FONT__', () => r(new URL('label.woff2', d)).toString('base64')).replace('__JS__', () => js));
console.log('index.html', (js.length / 1024 | 0) + ' KB of script');
