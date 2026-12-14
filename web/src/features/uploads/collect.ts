import type { UploadKind } from '../../api/uploads.ts'

export interface PendingEntry {
  path: string
  kind: UploadKind
  size: number
  file?: File
}

// One upload item: a single file, or one whole folder with its layout.
export interface PendingJob {
  key: string
  name: string
  kind: UploadKind
  comment: string | null
  entries: PendingEntry[]
}

let counter = 0
const nextKey = () => `job-${(counter += 1)}`

export function jobsFromFiles(files: File[], comment: string | null): PendingJob[] {
  return files.map((file) => ({
    key: nextKey(),
    name: file.name,
    kind: 'file',
    comment,
    entries: [{ path: '', kind: 'file', size: file.size, file }],
  }))
}

// A folder chosen with the directory picker arrives as flat files whose relative path starts with the folder name.
// The picker cannot report empty folders; dragging the folder in can.
export function jobsFromFolderPicker(files: File[], comment: string | null): PendingJob[] {
  const roots = new Map<string, PendingEntry[]>()
  for (const file of files) {
    const [root, ...rest] = (file.webkitRelativePath || file.name).split('/')
    if (rest.length === 0) continue
    let entries = roots.get(root)
    if (!entries) {
      entries = []
      roots.set(root, entries)
    }
    entries.push({ path: rest.join('/'), kind: 'file', size: file.size, file })
  }
  return [...roots].map(([name, entries]) => ({ key: nextKey(), name, kind: 'directory', comment, entries }))
}

const readFile = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject))

async function readAll(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  const all: FileSystemEntry[] = []
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
    if (batch.length === 0) return all
    all.push(...batch)
  }
}

// Only folders with nothing inside are recorded as folder entries; every other folder exists because of its files.
async function walk(directory: FileSystemDirectoryEntry, prefix: string, into: PendingEntry[]) {
  const children = await readAll(directory.createReader())
  if (children.length === 0 && prefix !== '') into.push({ path: prefix, kind: 'directory', size: 0 })
  for (const child of children) {
    const path = prefix ? `${prefix}/${child.name}` : child.name
    if (child.isDirectory) await walk(child as FileSystemDirectoryEntry, path, into)
    else {
      const file = await readFile(child as FileSystemFileEntry)
      into.push({ path, kind: 'file', size: file.size, file })
    }
  }
}

export async function jobsFromDrop(transfer: DataTransfer, comment: string | null): Promise<PendingJob[]> {
  // The item list is emptied once the event handler returns, so every entry is taken before the first await.
  const entries = Array.from(transfer.items)
    .filter((item) => item.kind === 'file')
    .map((item) => {
      const entry = item.webkitGetAsEntry?.()
      return entry ? { entry } : { file: item.getAsFile() }
    })
  if (entries.length === 0) return jobsFromFiles(Array.from(transfer.files), comment)
  const jobs: PendingJob[] = []
  for (const { entry, file } of entries) {
    if (entry?.isDirectory) {
      const inner: PendingEntry[] = []
      await walk(entry as FileSystemDirectoryEntry, '', inner)
      jobs.push({ key: nextKey(), name: entry.name, kind: 'directory', comment, entries: inner })
    } else if (entry?.isFile) {
      jobs.push(...jobsFromFiles([await readFile(entry as FileSystemFileEntry)], comment))
    } else if (file) {
      jobs.push(...jobsFromFiles([file], comment))
    }
  }
  return jobs
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`
}
