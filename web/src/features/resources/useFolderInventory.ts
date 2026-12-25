import { useCallback, useEffect, useRef, useState } from 'react'
import { listUploads, type UploadItem } from '../../api/uploads.ts'
import { readViewCache, writeViewCache } from '../../app/viewCache.ts'

export interface FolderInventoryState {
  folder: string | undefined
  items: UploadItem[]
  failed?: string[]
  retrying?: boolean
}

const emptyItems: UploadItem[] = []

// Loads and caches upload inventories for the selected folder (or all folders in summary view),
// supporting abort-on-switch and targeted retry of only the folders that failed to read.
export function useFolderInventory(projectId: string, selectedId: string | undefined, folderSignature: string) {
  const [inventory, setInventory] = useState<FolderInventoryState>()
  const [revision, setRevision] = useState(0)
  const cachedFolders = useRef(new Map<string, UploadItem[]>())
  const retryFolders = useRef<Set<string> | null>(null)

  const loading = !inventory || inventory.folder !== selectedId
  const filesKey = `files/${projectId}/${selectedId ?? ''}`
  // Earlier data of a folder already viewed stays on screen with an "Updating…" note while the new data loads (VD-071).
  const earlier = loading ? readViewCache<{ items: UploadItem[] }>(filesKey) : undefined
  const items = loading ? (earlier?.items ?? emptyItems) : inventory.items
  const failedFolders = loading ? undefined : inventory.failed

  useEffect(() => {
    const controller = new AbortController()
    const folderIds = folderSignature.split('|').filter(Boolean)
    const ids = selectedId ? [selectedId] : folderIds
    const retryOnly = retryFolders.current
    retryFolders.current = null
    const readFolder = (id: string) => {
      const cached = cachedFolders.current.get(id)
      if (retryOnly && !retryOnly.has(id) && cached) return Promise.resolve(cached)
      return listUploads(projectId, { kind: 'folder', id }, controller.signal).then((list) => {
        if (!controller.signal.aborted) cachedFolders.current.set(id, list)
        return list
      })
    }
    Promise.allSettled(ids.map(readFolder))
      .then((results) => {
        if (controller.signal.aborted) return
        const failed = results.flatMap((result, index) => result.status === 'rejected' ? [ids[index]!] : [])
        const fetched = results.flatMap((result, index) => result.status === 'fulfilled'
          ? result.value.map((item) => ({ ...item, folderId: item.folderId ?? ids[index] }))
          : [])
        const deduped = [...new Map(fetched.filter((item) => !item.withdrawn).map((item) => [item.itemId, item])).values()]
        writeViewCache(filesKey, { items: deduped })
        setInventory({ folder: selectedId, items: deduped, failed })
      })
    return () => controller.abort()
  }, [projectId, selectedId, folderSignature, revision, filesKey])

  const refresh = useCallback(() => setRevision((n) => n + 1), [])

  const retryFailed = useCallback(() => {
    retryFolders.current = new Set(failedFolders)
    setInventory((previous) => previous ? { ...previous, retrying: true } : previous)
    setRevision((n) => n + 1)
  }, [failedFolders])

  return {
    inventory,
    loading,
    earlier,
    items,
    failedFolders,
    retrying: inventory?.retrying ?? false,
    refresh,
    retryFailed,
  }
}
