import type { ProjectView } from '../../api/catalog.ts'
import { newOperationId } from '../../api/client.ts'
import type { CatalogValue } from './catalogContext.ts'
import type { NameDialogSpec } from './NameDialog.tsx'

export function projectCreateDialog(create: CatalogValue['createProject'], onCreated: (project: ProjectView) => void): NameDialogSpec {
  let attempt: { name: string; description?: string; opId: string } | undefined
  return {
    title: 'catalog.newVehicle',
    okText: 'catalog.create',
    projectDescription: true,
    submit: async (name, description) => {
      if (!attempt || attempt.name !== name || attempt.description !== description)
        attempt = { name, description, opId: newOperationId() }
      onCreated(await create(name, description, attempt.opId))
    },
  }
}
