import { createContext, useContext } from 'react'
import type { DirectoryEntry, Group, GroupMember } from '@/types/database'

export interface GroupCtx {
  group: Group
  me: GroupMember | null
  isAdmin: boolean
  isOwner: boolean
  directory: DirectoryEntry[]
  memberName: (memberId: string | null | undefined) => string
  reloadGroup: () => Promise<void>
  reloadDirectory: () => Promise<void>
  readOnly: boolean
}

export const GroupContext = createContext<GroupCtx | null>(null)

export function useGroup(): GroupCtx {
  const ctx = useContext(GroupContext)
  if (!ctx) throw new Error('useGroup deve ser usado dentro de GroupContext')
  return ctx
}
