import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'

export const path = '/quest-driven-development/tools/index.html'
export const options = process.env.CHROMIUM
  ? { executablePath: process.env.CHROMIUM }
  : existsSync(chromium.executablePath())
    ? {}
    : { executablePath: '/usr/bin/chromium' }

export async function serve(root = 'dist', serveEditorPage) {
  const prefix = '/quest-driven-development/'
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2' }
  const server = createServer((req, res) => {
    try {
      if (!req.url.startsWith(prefix) || req.url.includes('..')) throw Error()
      const name = req.url.slice(prefix.length).split('?')[0]
      if (serveEditorPage && (name === 'tools/' || name === 'tools/index.html')) return serveEditorPage(req, res)
      const bytes = readFileSync(join(root, name))
      res.writeHead(200, { 'Content-Type': types[extname(name)] ?? 'application/octet-stream' })
      res.end(bytes)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: 'http://127.0.0.1:' + server.address().port + path,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve)
        server.closeAllConnections()
      }),
  }
}

export const launch = () => chromium.launch(options)
export function inspect(page, errors) {
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  return page
}
