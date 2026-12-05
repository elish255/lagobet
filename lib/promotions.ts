export type Promotion = {
  id: string
  title: string
  reward: string
  summary: string
  steps: string[]
}

export const PROMOTIONS: Promotion[] = [
  {
    id: 'first-deposit',
    title: 'Bonasi ya deposit ya kwanza',
    reward: 'TZS 10,000',
    summary: 'Weka deposit yako ya kwanza na upate bonasi moja kwa moja kwenye pochi yako.',
    steps: [
      'Jisajili na uthibitishe namba yako ya simu.',
      'Weka deposit yako ya kwanza ya angalau TZS 25,000.',
      'Bonasi huingia kwenye pochi mara deposit inapothibitishwa.',
    ],
  },
  {
    id: 'referral',
    title: 'Mwalike rafiki',
    reward: 'TZS 15,000 kila mmoja',
    summary: 'Shiriki referral code yako. Wewe na rafiki yako mnapata bonasi.',
    steps: [
      'Nakili referral code yako kutoka kwenye akaunti yako.',
      'Rafiki yako ajisajili kwa code hiyo na aweke deposit ya kwanza ya angalau TZS 50,000.',
      'Mnapata TZS 15,000 kila mmoja baada ya deposit kuthibitishwa.',
    ],
  },
  {
    id: 'promo-code',
    title: 'Promo code',
    reward: 'TZS 15,000',
    summary: 'Msimbo wa promo unaotolewa na Lagobet huongeza bonasi kwa mtumiaji mpya.',
    steps: [
      'Weka promo code wakati wa usajili.',
      'Weka deposit ya kwanza ya angalau TZS 50,000.',
      'Bonasi ya TZS 15,000 huingia kwenye pochi yako.',
    ],
  },
]

export const PROMOTION_TERMS = [
  'Huduma hii ni kwa watu wenye umri wa miaka 18 au zaidi.',
  'Bonasi ni kwa watumiaji wapya tu na hazitolewi kwa taslimu.',
  'Lagobet inaweza kubadilisha au kusimamisha promosheni yoyote wakati wowote.',
]
