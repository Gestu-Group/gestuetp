import { AccountNotice } from '../account/AccountNotice'

const list = new Intl.ListFormat('fr', { type: 'conjunction' })

/** Une lecture a échoué : la liste des actions est peut-être incomplète. */
export function MissingTasksNotice({ failed, onRetry }: { failed: string[]; onRetry: () => void }): JSX.Element {
  return (
    <AccountNotice tone="error" title="Une partie de vos actions ne se charge pas" onRetry={onRetry}>
      Il reste peut-être des actions à faire. À vérifier : {list.format(failed)}.
    </AccountNotice>
  )
}
