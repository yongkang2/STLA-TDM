// Lab-only adapter for Glisse 1.0.2. This is never loaded by the product build.
// The library exposes lens growth as CSS variables, but hardcodes press distances
// and spring tuning. Fail on upstream drift instead of silently changing the demo.
export function desktopMotion() {
  let applied = false
  return {
    name: 'component-lab-desktop-motion',
    transform(source, id) {
      if (!id.replaceAll('\\', '/').endsWith('/glisse/dist/index.js')) return
      function swap(before, after) {
        if (source.split(before).length !== 2) throw Error('Glisse adapter mismatch: '+before)
        source = source.replace(before, () => after)
      }
      // Keep the original A controls, including the reference in the comparison.
      // A panel may override the global amplitude. Never read layout in paint.
      source += `
function labRatio(node) {
  const ratio = Number(node.closest('[data-amplitude]')?.dataset.amplitude ?? 1)
  return ratio < 1 && prefersReducedMotion() ? 0 : ratio
}
function labFeel(node, original) {
  const ratio = labRatio(node)
  return ratio === 1 ? original : {grow: original.grow * ratio, press: [650, 51], release: [700, 54]}
}
`
      swap('feel: event.pointerType === "mouse" ? POINTER : TOUCH,',
        'feel: labFeel(el, event.pointerType === "mouse" ? POINTER : TOUCH),')
      swap('], POINTER.release);', '], labFeel(el, POINTER).release);')
      swap('1 + POINTER.grow / Math.max(box.width, box.height, 1);',
        '1 + labFeel(el, POINTER).grow / Math.max(box.width, box.height, 1);')
      swap('], POINTER.press);', '], labFeel(el, POINTER).press);')
      swap('scale = .65 + .25 * value;', 'scale = .65 + .25 * value * labRatio(el);')
      swap('thumb.style.scale = String(.6 + .4 * amount);\n\t\t\troot.style',
        'thumb.style.scale = String(.6 + .4 * amount * labRatio(root));\n\t\t\troot.style')
      swap('gesture ? DRAG : REST;', 'labRatio(bar) === 1 ? (gesture ? DRAG : REST) : (gesture ? [2500,100,576,48] : [1156,68,900,60]);')
      swap('x.set(target, instant);', 'x.set(target, instant, !gesture && labRatio(bar) < 1 ? 0 : undefined);')
      applied = true
      return source
    },
    buildEnd(error) {
      if (!error && !applied) throw Error('Glisse desktop adjustment missing')
    },
  }
}
