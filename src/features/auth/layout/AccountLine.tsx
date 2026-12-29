/** Rappelle le compte concerné, pour ne pas configurer celui d'une autre personne. */
export function AccountLine({ email }: { email: string }): JSX.Element {
  return (
    <p className="[overflow-wrap:anywhere] rounded-[10px] bg-gray-100 px-4 py-3 text-[14px] leading-5 text-gray-700">
      Compte&nbsp;: <strong className="font-semibold">{email}</strong>
    </p>
  )
}
