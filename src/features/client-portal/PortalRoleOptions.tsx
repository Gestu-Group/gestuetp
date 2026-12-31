import { PERMISSION_LABELS } from './client-constants'

/** Rôles proposés pour un contact du portail. « Approbateur » n'a de sens qu'si les résultats sont transmis au client. */
export function PortalRoleOptions({ withApprover }: { withApprover: boolean }): JSX.Element {
  return (
    <>
      <option value="viewer">{PERMISSION_LABELS.viewer}</option>
      <option value="contributor">{PERMISSION_LABELS.contributor}</option>
      {withApprover && <option value="approver">{PERMISSION_LABELS.approver}</option>}
    </>
  )
}
