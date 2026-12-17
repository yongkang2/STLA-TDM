import { apiFetch } from '../../api/client.ts'
import { downloadUrl, listUploadEntries, type UploadItem } from '../../api/uploads.ts'

// Check availability before navigating. A single directory uses its own ZIP endpoint.
export async function downloadItems(projectId: string, items: UploadItem[], path?: string): Promise<string[]> {
  if (!items.length) return []
  let url: string
  if (items.length === 1) {
    const id = items[0]!.itemId
    await listUploadEntries(projectId, id)
    url = downloadUrl(projectId, id, path)
  } else {
    const query = new URLSearchParams(items.map(item => ['item', item.itemId]))
    url = `/api/projects/${projectId}/uploads/batch-download?${query}`
    const { unavailable } = await apiFetch<{ unavailable: string[] }>(url + '&check=true')
    if (unavailable.length) return items.filter(item => unavailable.includes(item.itemId)).map(item => item.rootName)
  }
  const link = document.createElement('a')
  link.href = url
  link.download = ''
  document.body.append(link)
  link.click()
  link.remove()
  return []
}
