import { readFile, readdir, writeFile, copyFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const root = 'dist/tools/'
await copyFile('LICENSE', root + 'license.txt')
await copyFile('node_modules/svelte/LICENSE.md', root + 'svelte-license.txt')
for (const font of ['lora', 'dm-sans']) {
  await copyFile('node_modules/@fontsource-variable/' + font + '/LICENSE', root + font + '-license.txt')
}
await copyFile('node_modules/@lucide/svelte/LICENSE', root + 'icons-license.txt')
const files = ['index.html', ...(await readdir(root + 'assets')).sort().map((f) => 'assets/' + f)]
const source = await readFile('src/editor/worker.js', 'utf8')
const hash = createHash('sha256').update(source)
for (const file of files) hash.update(file).update(await readFile(root + file))
const code =
  'const version = "' + hash.digest('hex').slice(0, 16) + '"\nconst files = ' + JSON.stringify(files) + '\n'
await writeFile(root + 'sw.js', code + source)
