import type { ProjectDetails, ProjectView } from '../../api/catalog.ts'
import { newOperationId } from '../../api/client.ts'
import type { CatalogValue } from './catalogContext.ts'
import type { NameDialogSpec } from './NameDialog.tsx'

function projectSubmit(save: (name: string, details: ProjectDetails, opId: string) => Promise<void>) {
  let attempt: { name: string; details: ProjectDetails; opId: string } | undefined
  return async (name: string, details: ProjectDetails) => {
    if (!attempt || attempt.name !== name || attempt.details.description !== details.description || attempt.details.icon !== details.icon)
      attempt = { name, details, opId: newOperationId() }
    await save(name, details, attempt.opId)
  }
}

export function projectCreateDialog(create: CatalogValue['createProject'], onCreated: (project: ProjectView) => void): NameDialogSpec {
  return {
    title: 'catalog.newVehicle',
    okText: 'catalog.create',
    project: {},
    submit: projectSubmit(async (name, details, opId) => { onCreated(await create(name, details, opId)) }),
  }
}

export function projectEditDialog(project: ProjectView, change: CatalogValue['change']): NameDialogSpec {
  return {
    title: 'project.edit',
    okText: 'catalog.save',
    initial: project.name,
    project: { description: project.description, icon: project.icon ?? undefined },
    nameHelp: 'project.renameHelp',
    conflictMessage: 'project.editConflict',
    submit: projectSubmit((name, details, opId) =>
      change('project', project.id, project.id, { name, details }, project.version, opId)),
  }
}
