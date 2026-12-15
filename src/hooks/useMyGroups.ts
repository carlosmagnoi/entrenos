import { useMemo } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { groupService, type MyGroup } from '@/services/groups'
import { useAsync } from './useAsync'

export function isAdminOf(g: MyGroup, userId: string | undefined): boolean {
  return g.owner_id === userId || (g.my_member.role === 'admin' && g.my_member.status === 'active')
}

/** Grupos do usuário, separados entre administrados e de participação. */
export function useMyGroups() {
  const { user } = useAuth()
  const state = useAsync(() => (user ? groupService.listMine(user.id) : Promise.resolve([])), [user?.id])
  const derived = useMemo(() => {
    const all = state.data ?? []
    const admin = all.filter((g) => isAdminOf(g, user?.id))
    const participant = all.filter((g) => g.my_member.is_contributor && g.my_member.status !== 'removed')
    return { all, admin, adminActive: admin.filter((g) => g.status === 'active'), participant }
  }, [state.data, user?.id])
  return { ...state, ...derived }
}
