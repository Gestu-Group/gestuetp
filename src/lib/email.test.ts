import { describe, expect, it } from 'vitest'
import { isEmail } from './email'

describe('isEmail', () => {
  it.each(['a@b.sn', 'prenom.nom+client@exemple.co', 'A@Exemple.SN'])('accepte %s', (v) => expect(isEmail(v)).toBe(true))
  it.each(['', 'a', 'a@b', 'a@b.', 'a b@c.sn', 'a@@b.sn', 'a@-b.sn', 'a@b.sn, c@d.sn'])('refuse « %s »', (v) => expect(isEmail(v)).toBe(false))
})
