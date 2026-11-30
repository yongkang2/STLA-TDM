import { Alert, Button, Empty, Form, Input, Select, Spin } from 'antd'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { categoryTrail, testPath, type NodeView, type ProjectView } from '../../api/catalog.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { getExperiment, type Experiment } from '../../api/experiments.ts'
import { LayerModal } from '../../app/Layers.tsx'
import { useI18n } from '../../i18n/useI18n.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { useCatalog } from './useCatalog.ts'

export function ProjectTests({ project, category, stale }: { project: ProjectView; category?: NodeView; stale: boolean }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { createCategory, createTest } = useCatalog()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [target, setTarget] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [newCategory, setNewCategory] = useState<NameDialogSpec | null>(null)
  const [categoryParent, setCategoryParent] = useState<string>()
  const categories = project.categories
  const tests = project.tests ?? []
  const paths = new Map(categories.map((node) => [node.id, categoryTrail(categories, node.id)]))
  const nameOf = (id: string) => (paths.get(id) ?? []).map((node) => node.name).join(' / ')
  const categoryOpen = (id: string) => !paths.get(id)?.some((node) => node.archived)
  const leaves = categories.filter((node) => categoryOpen(node.id) && !categories.some((item) => item.parentId === node.id))
  const leafId = leaves.some((node) => node.id === target) ? target : undefined
  const testsByCategory = new Map<string, typeof tests>()
  for (const test of tests) {
    const entries = testsByCategory.get(test.categoryId)
    if (entries) entries.push(test)
    else testsByCategory.set(test.categoryId, [test])
  }
  const groups = categories.filter((node) => testsByCategory.has(node.id) &&
    (category ? paths.get(node.id)?.some((ancestor) => ancestor.id === category.id) : project.archived || categoryOpen(node.id)))

  const showCreate = () => {
    setName('')
    setTarget(leaves.some((node) => node.id === category?.id) ? category?.id : undefined)
    setCategoryParent(undefined)
    setFailure(undefined)
    setOpen(true)
  }

  const save = async () => {
    if (busy || !leafId || !name.trim()) return
    setBusy(true)
    setFailure(undefined)
    try {
      const test = await createTest(project.id, leafId, name.trim())
      setOpen(false)
      void navigate(testPath(project.id, test.categoryId, test.id))
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  const addCategory = () => setNewCategory({
    title: categoryParent ? 'catalog.newSubcategory' : 'catalog.newCategory',
    okText: 'catalog.create',
    submit: async (newName) => setTarget((await createCategory(project.id, newName, categoryParent)).id),
  })

  return (
    <div>
      {!project.archived && !stale && (
        <div className="title-row">
          <Button type="primary" onClick={showCreate}>{t('catalog.newTest')}</Button>
        </div>
      )}
      {groups.length === 0 && <Empty description={t('catalog.noTestsYet')} />}
      <div className="test-groups">
        {groups.map((node) => (
          <section key={node.id}>
            <h2>{nameOf(node.id)}</h2>
            <ul>
              {testsByCategory.get(node.id)?.map((test) => (
                <li key={test.id}><Link to={testPath(project.id, node.id, test.id)}>{test.name}</Link></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <LayerModal
        open={open}
        title={t('catalog.newTest')}
        okText={t('catalog.create')}
        cancelText={t('common.cancel')}
        confirmLoading={busy}
        okButtonProps={{ disabled: !leafId || !name.trim() }}
        onOk={() => void save()}
        onCancel={() => setOpen(false)}
      >
        {failure && <Alert type="error" showIcon title={failure} role="alert" />}
        <Form layout="vertical" onFinish={() => void save()}>
          <Form.Item label={t('ledger.col.name')} htmlFor="test-name" required>
            <Input id="test-name" value={name} maxLength={200} onChange={(event) => setName(event.target.value)} />
          </Form.Item>
          <Form.Item label={t('catalog.category')} htmlFor="test-category" required>
            <Select id="test-category" value={leafId} onChange={setTarget}
              options={leaves.map((node) => ({ value: node.id, label: nameOf(node.id) }))} />
          </Form.Item>
          <Form.Item label={t('catalog.categoryParent')} htmlFor="new-category-parent">
            <Select id="new-category-parent" allowClear placeholder={t('catalog.rootCategory')} value={categoryParent}
              onChange={setCategoryParent}
              options={categories.filter((node) => !node.parentId && !node.archived && !testsByCategory.has(node.id))
                .map((node) => ({ value: node.id, label: node.name }))} />
          </Form.Item>
          <Button onClick={addCategory}>{t(categoryParent ? 'catalog.newSubcategory' : 'catalog.newCategory')}</Button>
        </Form>
      </LayerModal>
      <NameDialog spec={newCategory} onClose={() => setNewCategory(null)} />
    </div>
  )
}

export function LegacyRecordLink({ projectId, recordId }: { projectId: string; recordId: string }) {
  const { t } = useI18n()
  const [record, setRecord] = useState<Experiment>()
  const [failure, setFailure] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    getExperiment(projectId, recordId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setRecord(data)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setFailure(t(errorMessageKey(error)))
    })
    return () => controller.abort()
  }, [projectId, recordId, t])
  if (failure || (record && !record.testId)) return <Alert type="error" title={failure ?? t('error.not-found')} role="alert" />
  if (!record) return <Spin aria-label={t('common.loading')} />
  return <Navigate replace to={`${testPath(projectId, record.categoryId, record.testId)}?test=${encodeURIComponent(recordId)}`} />
}
