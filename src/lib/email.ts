const FORMAT = /^[^\s@,;<>()"]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i

/** Adresse e-mail bien formée (même règle côté serveur : _shared/email-address.ts). */
export const isEmail = (value: string): boolean => value.length <= 254 && FORMAT.test(value.trim())
