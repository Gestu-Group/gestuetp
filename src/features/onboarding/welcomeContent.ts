// Textes de la page de bienvenue, selon ce que la personne peut réellement faire.

export interface WelcomeStep { title: string; text: string }

export interface WelcomeContent {
  intro: string
  heading: string
  steps: WelcomeStep[]
  /** Sans `to`, le bouton mène à l'espace de la personne. */
  cta: { label: string; to?: string }
}

export interface StaffSituation {
  orgName: string | null
  /** Démarrage restant à faire, parmi ce que ses droits permettent : org, team, client, mission. */
  todo: { key: string; to: string }[]
  /** Régulateur : assujettis et contrôles. */
  supervises: boolean
  /** Travaille pour des clients ; faux quand l'organisation suit sa propre conformité. */
  hasClients: boolean
}

export interface ClientSituation {
  /** Organisation qui conduit chaque mission ouverte à cette personne. */
  providers: (string | null)[]
  /** Peut envoyer des observations ; chez un régulateur, les résultats se consultent. */
  asksDecision: boolean
}

const COUNT = ['', 'Une étape suffit', 'Deux étapes suffisent', 'Trois étapes suffisent']

export function staffWelcome({ orgName, todo, supervises, hasClients }: StaffSituation): WelcomeContent {
  const work = supervises ? 'un contrôle' : hasClients ? 'une mission' : 'une campagne'
  const target = supervises ? 'un assujetti' : 'un client'
  const steps: (WelcomeStep & { cta: string; to: string })[] = []
  const find = (key: string): { to: string } | undefined => todo.find((t) => t.key === key)
  const org = find('org'), team = find('team'), client = supervises || hasClients ? find('client') : undefined, mission = find('mission')
  if (org) steps.push({ title: 'Présentez votre organisation', text: 'Logo et coordonnées, repris dans vos rapports.', cta: 'Compléter mon organisation', to: org.to })
  if (team) steps.push({ title: 'Invitez votre équipe', text: 'Chacun reçoit un e-mail et choisit son mot de passe.', cta: 'Inviter mon équipe', to: team.to })
  if (client) steps.push({ title: mission ? `Ajoutez ${target} et lancez ${work}` : `Ajoutez ${target}`, text: "L'assistant vous guide étape par étape.", cta: `Ajouter ${target}`, to: client.to })
  else if (mission) steps.push({ title: `Lancez ${work}`, text: "L'assistant vous guide étape par étape.", cta: `Lancer ${work}`, to: mission.to })

  // Administrateur d'un espace à construire. Rejoindre un espace déjà en route ne demande rien.
  if (org && steps.length > 0) {
    return {
      intro: `Vous administrez ${orgName ? `l'espace «\u00a0${orgName}\u00a0»` : 'cet espace'}. ${COUNT[steps.length]} pour bien démarrer.`,
      heading: 'Pour bien démarrer', steps, cta: { label: steps[0].cta, to: steps[0].to },
    }
  }
  return {
    intro: orgName ? `Vous avez rejoint l'espace «\u00a0${orgName}\u00a0».` : 'Votre espace est ouvert.',
    heading: 'Ce que vous pouvez faire',
    steps: [
      { title: supervises ? 'Retrouver vos contrôles' : hasClients ? 'Retrouver vos missions' : 'Retrouver vos campagnes', text: 'Avec leur avancement et ce qui vous est confié.' },
      { title: 'Travailler au même endroit', text: "Constats, preuves et plans d'action restent réunis." },
      { title: 'Être prévenu', text: 'Une notification quand une action vous attend.' },
    ],
    cta: { label: 'Accéder à mon espace' },
  }
}

export function clientWelcome({ providers, asksDecision }: ClientSituation): WelcomeContent {
  const names = [...new Set(providers.filter((n): n is string => Boolean(n)))]
  const cta = { label: "Voir ce que j'ai à faire" }
  if (providers.length === 0) {
    return {
      intro: 'Votre espace est ouvert. Vous y trouverez tout ce qui vous est demandé.',
      heading: 'Comment ça se passe', cta,
      steps: [
        { title: 'Vous voyez ce qui est attendu', text: "Tout est réuni sur votre page d'accueil." },
        { title: 'Vous répondez à votre rythme', text: 'En plusieurs fois si besoin, avec vos justificatifs.' },
        { title: 'Vous êtes prévenu', text: 'Une notification quand une précision est nécessaire.' },
      ],
    }
  }
  const what = providers.length > 1 ? 'vos missions' : 'votre mission'
  return {
    intro: names.length === 1 ? `${names[0]} vous ouvre l'accès à ${what}.` : `Vous avez maintenant accès à ${what}.`,
    heading: 'Comment se passe votre audit', cta,
    steps: [
      { title: 'Vous envoyez vos documents', text: 'Et répondez au questionnaire, en plusieurs fois si besoin.' },
      { title: "L'équipe d'audit évalue", text: 'Vous êtes prévenu si une précision est nécessaire.' },
      { title: asksDecision ? 'Vous lisez les résultats et envoyez vos observations' : 'Vous consultez les résultats', text: "Puis vous suivez le plan d'action jusqu'à sa clôture." },
    ],
  }
}
