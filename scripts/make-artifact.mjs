// Re-packs the single-file build as page content (no <html>/<head>/<body>).
import { readFileSync, writeFileSync } from 'node:fs'

const html = readFileSync('dist/index.html', 'utf8')
const style = html.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]
const start = html.indexOf('>', html.indexOf('<script type="module"')) + 1
const script = html.slice(start, html.indexOf('</script>', start))
writeFileSync('artifact.html', [
  '<title>Yarnform studio</title>',
  '<meta name="claude:search" content="A crochet pattern editor and 3D yarn physics simulator. Type US crochet notation and see the piece form as yarn, a tension heatmap or a stitch graph. Includes amigurumi sphere, coral ruffle, ribbed beanie and granny square presets, multi-piece dolls with show/hide parts, and a tutorial on the notation. Dark CAD-style studio.">',
  `<style>${style}</style>`,
  '<div id="root"></div>',
  `<script type="module">${script}</script>`,
  '',
].join('\n'))
console.log('artifact.html written')
