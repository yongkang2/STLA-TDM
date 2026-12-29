import { useEffect, useState, type ReactNode } from 'react'
import { Action, DownloadAction } from '../../app/Action.tsx'
import { LayerModal } from '../../app/Layers.tsx'
import { apiResponse } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { downloadUrl, type UploadItem } from '../../api/uploads.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import type { MessageKey } from '../../i18n/messages.ts'

const imageTypes: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }
const maxImage = 10 * 1024 * 1024
const maxText = 2 * 1024 * 1024
type Preview = { image: string } | { text: string } | { error: MessageKey }

export function PreviewFileName({ projectId, item, children }: { projectId: string; item: UploadItem; children: ReactNode }) {
  const { t } = useI18n()
  const [open, setOpen] = useState<boolean>()
  const extension = item.rootName.split('.').at(-1)?.toLowerCase() ?? ''
  const imageType = Object.hasOwn(imageTypes, extension) ? imageTypes[extension] : undefined
  const supported = imageType ? item.byteSize <= maxImage : ['txt', 'log', 'csv'].includes(extension)
  if (!supported || item.kind !== 'file' || item.state !== 'published' || item.withdrawn) return children
  return (
    <>
      <Action intent="inline" className="link-button preview-file-name" aria-label={t('uploads.previewName', { name: item.rootName })}
        onClick={() => setOpen(true)}>{children}</Action>
      {open !== undefined && <FilePreview open={open} name={item.rootName} url={downloadUrl(projectId, item.itemId)} imageType={imageType}
        truncated={!imageType && item.byteSize > maxText} onClose={() => setOpen(false)}
        afterClose={() => setOpen((current) => current || undefined)} />}
    </>
  )
}

async function readPreview(response: Response, limit: number, truncate: boolean) {
  const reader = response.body?.getReader()
  if (!reader) return new Blob()
  const parts: BlobPart[] = []
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (length + value.length > limit && !truncate) throw new RangeError('Preview exceeds limit')
      const chunk = value.slice(0, limit - length)
      parts.push(chunk)
      length += chunk.length
      if (truncate && length === limit) break
    }
    return new Blob(parts)
  } finally {
    void reader.cancel().catch(() => undefined)
  }
}

function FilePreview({ open, name, url, imageType, truncated, onClose, afterClose }: {
  open: boolean
  name: string
  url: string
  imageType?: string
  truncated: boolean
  onClose: () => void
  afterClose: () => void
}) {
  const { t } = useI18n()
  const [content, setContent] = useState<Preview>()
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | undefined
    void (async () => {
      try {
        const response = await apiResponse(url + (url.includes('?') ? '&' : '?') + 'preview=true', {
          signal: controller.signal,
          headers: truncated ? { Range: `bytes=0-${maxText - 1}` } : undefined,
        })
        const data = await readPreview(response, imageType ? maxImage : maxText, !imageType)
        if (controller.signal.aborted) return
        if (imageType) {
          objectUrl = URL.createObjectURL(new Blob([data], { type: imageType }))
          setContent({ image: objectUrl })
        } else {
          const text = await data.text()
          if (!controller.signal.aborted) setContent({ text })
        }
      } catch (err) {
        if (!controller.signal.aborted) setContent({ error: err instanceof RangeError ? 'uploads.previewUnavailable' : errorMessageKey(err) })
      }
    })()
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, imageType, truncated])
  return (
    <LayerModal open={open} title={name} width={1040} onCancel={onClose} afterClose={afterClose}
      footer={<DownloadAction href={url} download>{t('uploads.download')}</DownloadAction>}>
      {!content ? <p role="status">{t('uploads.previewLoading')}</p>
        : 'error' in content ? <p role="alert">{t(content.error)}</p>
          : 'image' in content ? <img className="file-preview-image" src={content.image} alt={name}
            onError={() => setContent({ error: 'uploads.previewUnavailable' })} />
            : <>
              {truncated && <p>{t('uploads.previewTruncated')}</p>}
              <pre className="file-preview-text" tabIndex={0}>{content.text}</pre>
            </>}
    </LayerModal>
  )
}
