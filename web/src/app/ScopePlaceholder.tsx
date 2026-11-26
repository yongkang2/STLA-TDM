import { Empty } from 'antd'
import { useEffect, useRef } from 'react'

export function ScopePlaceholder({ title }: { title: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  // 页面切换后把焦点移到标题；首次打开时不抢焦点。
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    heading.current?.focus()
  }, [title])

  return (
    <section>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      <Empty description="尚未选择车型。车型与分类功能上线后，从侧栏选择即可在这里查看。" />
    </section>
  )
}
