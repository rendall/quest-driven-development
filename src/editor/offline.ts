export async function offlineReady() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return false
  try {
    await navigator.serviceWorker.register('./sw.js')
    const { active } = await navigator.serviceWorker.ready
    if (!active) return false
    return await new Promise<boolean>((resolve) => {
      const channel = new MessageChannel()
      channel.port1.onmessage = ({ data }) => resolve(data === true)
      active.postMessage('ready', [channel.port2])
    })
  } catch {
    return false
  }
}
