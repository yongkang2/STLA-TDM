export function checkDesignBlocks(register) {
  const errors = []
  const rows = new Map([...register.matchAll(/^\|\s*(VD-\d{3})\s*\|.*\|\s*(Pending|Done)\s*\|\s*$/gm)].map(m => [m[1], m[2]]))
  const owners = new Map()
  const blocks = [...register.matchAll(/^\|\s*(B\d+)\s*\|[^|]*\|([^|]*)\|\s*(Pending|Done)\s*\|\s*$/gm)]
  if (!blocks.length) errors.push('No development blocks found')
  for (const [, block, ranges, status] of blocks) {
    const ids = []
    for (const match of ranges.matchAll(/VD-(\d{3})(?:\s+to\s+VD-(\d{3}))?/g)) {
      const first = Number(match[1]), last = Number(match[2] ?? match[1])
      if (last < first) errors.push(`${block}: reversed decision range`)
      for (let n = first; n <= last; n++) ids.push('VD-' + String(n).padStart(3, '0'))
    }
    if (!ids.length) errors.push(`${block}: no decisions`)
    for (const id of ids) {
      if (!rows.has(id)) errors.push(`${block}: missing ${id}`)
      if (owners.has(id)) errors.push(`${id}: multiple block assignments`)
      owners.set(id, block)
      if (status === 'Done' && rows.get(id) !== 'Done') errors.push(`${block}: closed with unfinished ${id}`)
    }
  }
  for (const id of rows.keys()) if (!owners.has(id)) errors.push(`${id}: no development block`)
  return errors
}

export function checkRetainedDecisionIds(previous, current) {
  const ids = text => new Set([...text.matchAll(/^\|\s*(VD-\d{3})\s*\|/gm)].map(m => m[1]))
  const retained = ids(current)
  return [...ids(previous)].filter(id => !retained.has(id)).map(id => `${id}: existing decision ID removed`)
}
