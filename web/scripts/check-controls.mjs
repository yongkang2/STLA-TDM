import { readFileSync, readdirSync } from 'node:fs'
import { parseSync, Visitor } from 'rolldown/utils'

// Check the current code, independent of the frozen Phase 5 inventory.
const owners = new Map([
  ['Button', 'app/Action.tsx'],
  ['Switch', 'app/Choices.tsx'],
  ['Segmented', 'app/Choices.tsx'],
  ['Tabs', 'app/Choices.tsx'],
  ['SegmentedControl', 'app/Choices.tsx'],
])
for (const path of readdirSync('src', { recursive: true })) {
  if (!path.endsWith('.tsx') || path.endsWith('.test.tsx')) continue
  const file = path.replaceAll('\\', '/')
  const source = readFileSync('src/' + file, 'utf8')
  const { program, errors } = parseSync(file, source)
  if (errors.length) throw errors[0]
  function report(node, owner) {
    console.error(file + ':' + source.slice(0, node.start).split('\n').length + ' use ' + owner)
    process.exitCode = 1
  }
  new Visitor({
    ImportDeclaration(node) {
      if (!['antd', 'glisse'].includes(node.source.value)) return
      for (const spec of node.specifiers) {
        const owner = owners.get(spec.imported?.name)
        if (owner && file !== owner) report(spec, owner)
        if (spec.type === 'ImportNamespaceSpecifier') report(spec, 'named control imports')
      }
    },
    JSXOpeningElement(node) {
      if (file === 'app/Action.tsx') return
      const attr = key => node.attributes.find(a => a.name?.name === key)?.value?.value
      if (node.name.name === 'button' || attr('role') === 'button' ||
          (node.name.name === 'input' && ['button', 'reset', 'submit', 'image'].includes(attr('type')))) {
        report(node, 'app/Action.tsx')
      }
    },
  }).visit(program)
}
