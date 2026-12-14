import { Fragment } from 'react'

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Marks the matched terms of a search in a text (VD-086). Every whitespace-separated term is matched without regard to case. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const terms = [...new Set(query.split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length)
  if (terms.length === 0) return text
  const parts = text.split(new RegExp(`(${terms.map(escape).join('|')})`, 'i'))
  return parts.map((part, index) => index % 2 === 1 ? <mark key={index}>{part}</mark> : <Fragment key={index}>{part}</Fragment>)
}
