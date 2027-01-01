import { useState, useMemo, useCallback } from 'react'
import { Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { readInvokeError } from '../lib/edgeError'
import { useMembers } from '../features/members/useMembers'
import { usePlatformRoles } from '../features/members/usePlatformRoles'
import { AccountActionDialog, type PendingAction } from '../features/accounts/AccountActionDialog'
import { useCabinetPermissions } from '../hooks/useCabinetPermissions'
import { useMyCabinetQuotas } from '../hooks/useMyCabinetQuotas'
import { useToast } from '../hooks/useToast'
import { QuotaInlineBar, isQuotaReached } from '../components/quotas/QuotaInlineBar'
import { MemberTable } from '../features/members/MemberTable'
import { FilterBar } from '../components/filters/FilterBar'
import { useFilters, type FilterDef } from '../components/filters/useFilters'
import { InviteMemberModal } from '../features/members/InviteMemberModal'
import { RoleAssignmentModal } from '../features/members/RoleAssignmentModal'
import { MemberProfileDrawer } from '../features/members/MemberProfileDrawer'
import { ResetPasswordModal } from '../features/members/ResetPasswordModal'
import { ConfirmDialog } from '../features/members/ConfirmDialog'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { ErrorAlert } from '../components/ui/ErrorAlert'
import type { MemberWithRoles } from '../features/members/types'

export function MembersPage() {
  const { members, loading, error, refetch } = useMembers()
  const { roles } = usePlatformRoles()
  const { canManageMembers, canManageRoles } = useCabinetPermissions()
  const { quotas, refetch: refetchQuotas } = useMyCabinetQuotas()
  const toast = useToast()

  const userQuotaReached = quotas !== null && !quotas.isPlatformOrg && isQuotaReached(quotas.currentActiveUsers, quotas.maxUsers)
  const onAccountChanged = useCallback(() => { refetch(); refetchQuotas() }, [refetch, refetchQuotas])

  // Modals
  const [inviteOpen, setInviteOpen] = useState(false)
  const [selectedMember, setSelectedMember] = useState<MemberWithRoles | null>(null)
  const [profileMember, setProfileMember] = useState<MemberWithRoles | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [resendTarget, setResendTarget] = useState<MemberWithRoles | null>(null)
  const [resetPwTarget, setResetPwTarget] = useState<MemberWithRoles | null>(null)

  // Recherche & filtres (standard plateforme : FilterBar + useFilters)
  const [search, setSearch] = useState('')
  const filterDefs = useMemo<FilterDef[]>(() => [
    { key: 'statut', label: 'Statut', type: 'select', options: [{ value: 'archived', label: 'Archivés' }, { value: 'all', label: 'Tous' }] },
    { key: 'role', label: 'Rôle', type: 'select', options: roles.map((r) => ({ value: r.id, label: r.name })) },
  ], [roles])
  const f = useFilters(filterDefs)

  const filteredMembers = useMemo(() => {
    let result = members
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((m) => m.first_name.toLowerCase().includes(q) || m.last_name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q))
    }
    if (f.values.statut !== 'all') result = result.filter((m) => m.is_active === (f.values.statut !== 'archived'))
    if (f.values.role) result = result.filter((m) => m.roles.some((r) => r.id === f.values.role))
    return result
  }, [members, search, f.values])

  const archivedCount = members.filter((m) => !m.is_active).length

  const handleResendInvite = useCallback((member: MemberWithRoles) => {
    setResendTarget(member)
  }, [])

  const confirmResendInvite = useCallback(async () => {
    if (!resendTarget) return
    const { data, error: fnError } = await supabase.functions.invoke('invite-member', {
      body: {
        email: resendTarget.email,
        first_name: resendTarget.first_name,
        last_name: resendTarget.last_name,
        organization_id: resendTarget.organization_id,
        resend: true,
      },
    })
    if (fnError || data?.error) {
      const msg = await readInvokeError(fnError, data, 'Envoi de l\'invitation impossible')
      toast.error(msg)
    } else {
      toast.success(`Invitation renvoyée à ${resendTarget.email}`)
    }
    setResendTarget(null)
  }, [resendTarget, toast])

  if (loading) return <LoadingSpinner />
  if (error) return <ErrorAlert message={error} />

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 data-tour="members-header" className="text-xl font-semibold text-gray-900">Membres</h2>
          <p className="mt-1 text-sm text-gray-600">
            G&eacute;rez les membres de votre organisation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {quotas && !quotas.isPlatformOrg && (
            <QuotaInlineBar
              icon={<Users size={14} />}
              label="Membres actifs"
              current={quotas.currentActiveUsers}
              max={quotas.maxUsers}
              onCritical="Quota presque atteint"
            />
          )}
          {canManageMembers && (
            <button
              data-tour="invite-member"
              className={`rounded-md px-4 py-2 text-sm font-medium shadow-sm ${userQuotaReached
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-forest-700 text-white hover:bg-forest-900'}`}
              onClick={() => {
                if (userQuotaReached) {
                  toast.error('Quota utilisateurs atteint', { description: `${quotas?.currentActiveUsers} / ${quotas?.maxUsers} membres actifs. Archivez un membre ou faites évoluer le plan.` })
                  return
                }
                setInviteOpen(true)
              }}
              title={userQuotaReached ? 'Quota utilisateurs atteint pour ce plan' : 'Inviter un nouveau membre'}
            >
              Inviter un membre
            </button>
          )}
        </div>
      </div>

      {/* Recherche & filtres */}
      <div className="mt-4">
        <FilterBar defs={filterDefs} state={f} search={{ value: search, onChange: setSearch, placeholder: 'Rechercher un membre (nom, email)...' }} />
      </div>

      {/* Count */}
      <p className="mt-3 text-[13px] text-gray-600">
        {filteredMembers.length} membre{filteredMembers.length !== 1 ? 's' : ''}
        {archivedCount > 0 && !f.values.statut && `, ${archivedCount} archivé${archivedCount > 1 ? 's' : ''} à retrouver dans les filtres`}
      </p>

      {/* Table */}
      <div className="mt-2">
        <MemberTable
          members={filteredMembers}
          canManageMembers={canManageMembers}
          canManageRoles={canManageRoles}
          onAssignRole={(member) => setSelectedMember(member)}
          onAccountAction={(member, action) => setPending({ action, kind: 'member', name: `${member.first_name} ${member.last_name}`.trim(), target_user_id: member.id })}
          onResendInvite={handleResendInvite}
          onViewProfile={(member) => setProfileMember(member)}
          onResetPassword={(member) => setResetPwTarget(member)}
        />
      </div>

      {/* Modals */}
      <InviteMemberModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onSuccess={onAccountChanged}
      />

      {selectedMember && (
        <RoleAssignmentModal
          member={selectedMember}
          open={!!selectedMember}
          onClose={() => setSelectedMember(null)}
          onSuccess={refetch}
        />
      )}

      {profileMember && (
        <MemberProfileDrawer
          member={profileMember}
          open={!!profileMember}
          onClose={() => setProfileMember(null)}
        />
      )}

      <AccountActionDialog pending={pending} onClose={() => setPending(null)} onDone={onAccountChanged} />

      {/* Confirm resend invite */}
      {resendTarget && (
        <ConfirmDialog
          open={!!resendTarget}
          title="Renvoyer l&rsquo;invitation"
          message={`Renvoyer une invitation \u00e0 ${resendTarget.email}\u00a0?`}
          confirmLabel="Renvoyer"
          onConfirm={confirmResendInvite}
          onCancel={() => setResendTarget(null)}
        />
      )}

      {/* Reset password */}
      {resetPwTarget && (
        <ResetPasswordModal
          member={resetPwTarget}
          open={!!resetPwTarget}
          onClose={() => setResetPwTarget(null)}
        />
      )}
    </div>
  )
}
