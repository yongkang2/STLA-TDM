import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const resolve = createRequire(new URL('../../web/package.json', import.meta.url)).resolve
export const webImport = name => import(pathToFileURL(resolve(name)).href)
