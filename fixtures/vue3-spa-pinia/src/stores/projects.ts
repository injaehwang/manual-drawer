import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type ProjectStatus = 'active' | 'archived' | 'planning'

export interface Project {
  id: string
  name: string
  description: string
  status: ProjectStatus
  memberIds: string[]
  createdAt: string
}

const SEED: Project[] = [
  {
    id: 'p-alpha',
    name: '알파 리뉴얼',
    description: '메인 사이트 디자인 개편',
    status: 'active',
    memberIds: ['u-admin', 'u-member'],
    createdAt: '2026-03-01'
  },
  {
    id: 'p-beta',
    name: '베타 마이그레이션',
    description: '레거시 DB 신 스키마 이관',
    status: 'planning',
    memberIds: ['u-admin'],
    createdAt: '2026-03-15'
  },
  {
    id: 'p-gamma',
    name: '감마 백오피스',
    description: '내부 관리자 도구 재작성',
    status: 'archived',
    memberIds: [],
    createdAt: '2025-11-20'
  }
]

export const useProjectsStore = defineStore('projects', () => {
  const items = ref<Project[]>(structuredClone(SEED))
  const searchQuery = ref('')
  const statusFilter = ref<ProjectStatus | 'all'>('all')

  const filtered = computed(() =>
    items.value.filter((p) => {
      if (statusFilter.value !== 'all' && p.status !== statusFilter.value) return false
      if (searchQuery.value && !p.name.toLowerCase().includes(searchQuery.value.toLowerCase())) return false
      return true
    })
  )

  const activeCount = computed(() => items.value.filter((p) => p.status === 'active').length)

  function byId(id: string): Project | undefined {
    return items.value.find((p) => p.id === id)
  }

  function createProject(input: { name: string; description: string }): Project {
    const p: Project = {
      id: `p-${Date.now()}`,
      name: input.name,
      description: input.description,
      status: 'planning',
      memberIds: [],
      createdAt: new Date().toISOString().slice(0, 10)
    }
    items.value.push(p)
    return p
  }

  function deleteProject(id: string) {
    items.value = items.value.filter((p) => p.id !== id)
  }

  function archiveProject(id: string) {
    const p = items.value.find((p) => p.id === id)
    if (p) p.status = 'archived'
  }

  return {
    items,
    searchQuery,
    statusFilter,
    filtered,
    activeCount,
    byId,
    createProject,
    deleteProject,
    archiveProject
  }
})
