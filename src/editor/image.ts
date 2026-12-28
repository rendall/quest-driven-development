import { download } from './download.ts'
import { bounds, type Route } from './routes.ts'
import { titleOf, type Story } from './model.ts'

export async function exportImage(svg: SVGSVGElement, story: Story, edges: Route[]) {
  const box = bounds(story.scenes, edges, true)
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.querySelector('[data-camera]')?.removeAttribute('transform')
  copy.querySelectorAll('[data-edge-label]').forEach((label) => label.removeAttribute('display'))
  const width = Math.ceil(box.width + 90),
    height = Math.ceil(box.height + 90)
  const scale = Math.min(2, 8192 / Math.max(width, height), Math.sqrt(32000000 / (width * height)))
  copy.setAttribute('viewBox', [box.left - 45, box.top - 45, width, height].join(' '))
  copy.setAttribute('width', String(width))
  copy.setAttribute('height', String(height))
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' })
  )
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(width * scale)
    canvas.height = Math.ceil(height * scale)
    const context = canvas.getContext('2d')!
    context.fillStyle = '#f9f9fc'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
    if (!png) throw Error('Could not render the map.')
    download(png, titleOf(story) + '.png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
