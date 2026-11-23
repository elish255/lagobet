'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Languages } from 'lucide-react'

export type Language = 'sw' | 'en'

const translations: Record<string, string> = {
  'Michezo': 'Sports', 'Mechi': 'Matches', 'Michezo yote': 'All sports', 'Ratiba za michezo': 'Sports schedule',
  'Mechi zote': 'All matches', 'Mechi za live': 'Live matches', 'Ratiba zinazopatikana kutoka API-Sports. Mechi zisizo na odds halisi huonyeshwa kama ratiba tu, si chaguo la dau. Data huhifadhiwa kwenye cache kwa hadi saa sita.': 'Schedules are provided by the sports data feed. Matches without available odds are shown as fixtures only, not as betting options. Data may be cached for up to six hours.',
  'Hakuna mechi za live kwa sasa': 'No live matches right now', 'Hakuna mechi kwenye ratiba kwa sasa': 'No matches currently scheduled',
  'Ratiba tu · odds za mchezo huu bado hazijaunganishwa.': 'Fixture only · odds are not available for this match yet.',
  'Ficha chaguo': 'Hide markets', 'Ona masoko': 'View markets', 'chaguo': 'options', 'Aina za masoko': 'Market categories',
  'ALL MARKETS': 'ALL MARKETS', 'MATCH RESULT': 'MATCH RESULT', 'DOUBLE CHANCE': 'DOUBLE CHANCE', 'OTHER MARKETS': 'OTHER MARKETS', 'GOALS & TOTALS': 'GOALS & TOTALS', 'CORRECT SCORE': 'CORRECT SCORE',
  'Hakuna masoko katika kundi hili kwa sasa.': 'No markets available in this category.', 'Soka': 'Football', 'dhidi ya': 'vs.',
  'Uthibitisho wa umri na utambulisho unahitajika kabla ya kuweka dau.': 'Age and identity verification are required before placing a bet.',
  'Dau lazima liwe kati ya TZS 500 na TZS 5,000,000.': 'Your stake must be between TZS 500 and TZS 5,000,000.',
  'Imeshindikana kuweka dau.': 'Could not place your bet.', 'Dau limepokelewa.': 'Bet placed successfully.', 'Mtandao haupatikani. Jaribu tena; ombi litatumia kitambulisho kilekile.': 'Network unavailable. Try again; your request will use the same reference.',
  'Angalia mechi': 'View matches', 'Cheza kwa uwajibikaji': 'Play responsibly', 'Ratiba moja.': 'One schedule.', 'Michezo, kwa uwazi': 'Sports, with transparency',
  'Ratiba na odds halisi zinazoonyeshwa kulingana na data inayopatikana. Hakuna matokeo au ushindi wa kubuni.': 'Fixtures and real odds shown when data is available. No fabricated results or winnings.',
  'Kiasi cha dau (TZS)': 'Stake amount (TZS)', 'Odds jumla': 'Total odds', 'Malipo yanayowezekana': 'Potential payout', 'Weka dau': 'Place bet', 'Ingia kuweka dau': 'Sign in to bet',
  'Futa yote': 'Clear all', 'Chagua odds kwenye mechi ili kuanza.': 'Select odds from a match to get started.', 'Salio la pochi': 'Wallet balance', 'Historia ya dau': 'Bet history',
  'Akaunti na pochi': 'Account & wallet', 'Toka': 'Sign out', 'Salio huongezeka baada ya DaliPay kuthibitisha malipo. Historia ya miamala inahifadhiwa kwenye akaunti yako.': 'Your balance is updated after DaliPay confirms a payment. Transaction history is saved to your account.',
  'Hali ya uthibitisho': 'Verification status', 'Imethibitishwa': 'Verified', 'Inasubiri uthibitisho': 'Verification pending', 'Taarifa za akaunti': 'Account details', 'Hifadhi': 'Save',
  'Weka fedha kwa simu': 'Deposit by mobile money', 'Toa fedha': 'Withdraw funds', 'Malipo ya hivi karibuni': 'Recent payments', 'Maombi ya kutoa fedha': 'Withdrawal requests',
  'Karibu tena': 'Welcome back', 'Fungua akaunti': 'Create account', 'Umesahau nenosiri?': 'Forgot password?', 'Thibitisha OTP': 'Verify OTP',
  'Namba ya simu': 'Phone number', 'Nenosiri': 'Password', 'Nenosiri jipya': 'New password', 'Thibitisha nenosiri': 'Confirm password', 'Jisajili': 'Sign up', 'Ingia': 'Sign in', 'Rudi nyumbani': 'Back to home',
  'Watumiaji': 'Users', 'Malipo': 'Payments', 'Ongeza salio': 'Add balance', 'Uendeshaji wa Lagobet': 'Lagobet operations', 'Kumbukumbu za admin': 'Admin audit log', 'Tafuta namba au username': 'Search phone or username',
  'Akaunti': 'Account', 'Kiasi': 'Amount', 'Hali': 'Status', 'Tarehe': 'Date', 'Sababu': 'Reason', 'Washa': 'Enable', 'Zima': 'Disable',
  'Namba ya simu haipo': 'Phone number unavailable', 'Pochi': 'Wallet',
  'Thibitisha kuwa una umri wa miaka 18 au zaidi ili kuendelea.': 'Confirm that you are at least 18 years old to continue.',
  'Nenosiri lazima liwe na angalau herufi 10.': 'Password must be at least 10 characters long.', 'Nenosiri na uthibitisho wake havilingani.': 'Passwords do not match.',
  'Weka namba sahihi ya Tanzania, mfano 0712345678.': 'Enter a valid Tanzanian phone number, for example 0712345678.',
  'Ingia kwa namba ya simu na nenosiri ili kufungua akaunti yako.': 'Sign in with your phone number and password to access your account.',
  'Jisajili kwa namba ya Tanzania na nenosiri. Hakuna OTP ya usajili; uthibitisho wa umri na KYC unahitajika kabla ya kucheza.': 'Register with a Tanzanian phone number and password. Signup does not require an OTP; age and KYC verification are required before betting.',
  'Weka namba uliyosajili nayo. Ikiwa akaunti ipo, tutatuma OTP kwa SMS.': 'Enter the phone number you registered with. If an account exists, we will send an OTP by SMS.',
  'Weka OTP ya SMS na nenosiri jipya. OTP inaisha baada ya dakika 10.': 'Enter the SMS OTP and a new password. The OTP expires after 10 minutes.',
  'Msimbo wa aliyekualika': 'Referral code', '(hiari)': '(optional)', 'Rudi kwenye kuingia': 'Back to sign in',
  'Thibitisha kuwa nina umri wa miaka 18 au zaidi. Hii si mbadala wa uthibitisho rasmi wa umri.': 'I confirm that I am at least 18 years old. This does not replace official age verification.',
  'Akaunti imeundwa. Ingia kwa namba yako na nenosiri uliloweka.': 'Account created. Sign in with your phone number and password.',
  'Namba au nenosiri si sahihi.': 'Incorrect phone number or password.', 'Tafadhali subiri…': 'Please wait…',
  'Username': 'Username', 'Referral code yako': 'Your referral code', 'Nakili code': 'Copy code',
  'Jina la mpokeaji': 'Recipient name', 'Namba ya mpokeaji': 'Recipient phone number', 'Mtandao wa mpokeaji': 'Recipient network',
  'Kiwango cha chini ni TZS 50,000.': 'The minimum is TZS 50,000.', 'Kiasi (TZS)': 'Amount (TZS)', 'Mtandao wa simu': 'Mobile network',
  'Tuma ombi la malipo': 'Request payment', 'Angalia hali ya malipo': 'Check payment status', 'Bado hakuna malipo.': 'No payments yet.',
  'Kiwango cha chini ni TZS 200,000.': 'The minimum is TZS 200,000.', 'Omba kutoa fedha': 'Request withdrawal', 'Bado hakuna dau.': 'No bets yet.',
  'Watumiaji 100 wa hivi karibuni.': 'The 100 most recent users.', 'Akaunti haifanyi kazi': 'Account inactive', 'Hifadhi uhakiki': 'Save review',
  'KYC na akaunti': 'KYC & account', 'Hali ya KYC': 'KYC status', 'Inasubiri': 'Pending', 'Imekataliwa': 'Rejected', 'Simamisha akaunti': 'Suspend account',
  'Rejesha akaunti': 'Restore account', 'Admin ameingia': 'Admin signed in', 'Idhinisha na tuma': 'Approve and send', 'Kataa na rejesha': 'Reject and refund',
  'Ongeza salio la pochi': 'Add wallet balance', 'Chagua mtumiaji': 'Select a user', 'Mteja': 'Customer', 'Rejea': 'Reference', 'Weka mipaka na usicheze kwa fedha unazohitaji kwa matumizi muhimu.': 'Set limits and never gamble with money needed for essentials.',
  'Fuatilia ratiba za soka, NBA, NFL, baseball, rugby na michezo mingine kutoka API-Sports.': 'Follow football, NBA, NFL, baseball, rugby and other sports schedules from the sports data feed.',
  'Data halisi.': 'Real data.', 'Hakuna ya kubuni.': 'Nothing fabricated.', 'Mechi huonekana kadri API za michezo zinavyotoa ratiba. Odds huonyeshwa tu zinapopatikana.': 'Matches appear as the sports data feed publishes schedules. Odds are shown only when available.',
  'Cheza kwa uwajibikaji.': 'Play responsibly.', 'Miaka 18+.': '18+ only.',
  'Chagua mchezo': 'Choose a sport', 'Chuja mechi': 'Filter matches', 'Hakuna mechi zijazo zilizorudishwa na API katika kipindi hiki. Hatutengenezi ratiba za kubuni.': 'No upcoming matches were returned for this period. We do not invent fixtures.',
  'Ni watu wazima waliothibitishwa pekee wanaoweza kushiriki. Cheza kwa uwajibikaji.': 'Only verified adults can participate. Please gamble responsibly.', 'Msaada wa akaunti': 'Account support',
  'Huduma hii ni ya watu wenye miaka 18 na zaidi. Weka mipaka na usicheze kwa fedha unazohitaji kwa matumizi muhimu.': 'This service is for people aged 18 and over. Set limits and never gamble with money needed for essentials.',
  '18+ · Beti kwa kiasi': '18+ · Bet responsibly', 'Haki zote zimehifadhiwa.': 'All rights reserved.', 'Odds na ratiba hutegemea upatikanaji wa provider.': 'Odds and fixtures depend on provider availability.',
  'Home': 'Home', 'Upcoming': 'Upcoming', 'Betslip': 'Betslip', 'My Bets': 'My Bets', 'Me': 'Me', 'Ingia admin': 'Admin sign in',
  'Ratiba ya Formula 1 haipatikani kwenye mpango huu': 'Formula 1 schedules are not available on this plan', 'Unganisha API-Sports': 'Connect the sports data feed',
  'Feed haipatikani kwa sasa': 'Feed is currently unavailable', 'Weka API_FOOTBALL_KEY ili kupakia ratiba kutoka API-Sports.': 'Configure the sports data feed to load schedules.',
  'Imeshindikana kupata ratiba kwa sasa. Hakiki API key na kiwango cha akaunti ya API-Sports, kisha ujaribu tena baadaye.': 'Could not load schedules. Check the sports data feed configuration and account plan, then try again later.',
  'Hakuna mechi inayoendelea kwenye mchezo huu kwa sasa.': 'There are no live matches in this sport right now.',
  'Mechi zijazo zilizorudishwa na API katika kipindi hiki.': 'Upcoming matches returned for this period.',
  'Tuma OTP kwa SMS': 'Send OTP by SMS', 'Weka nenosiri jipya': 'Set new password', 'Umri:': 'Age:', 'imethibitishwa': 'verified', 'haujathibitishwa': 'not verified',
  'Bado hakuna maombi ya kutoa fedha.': 'No withdrawal requests yet.', 'Bado hakuna maombi ya kutoa fedha': 'No withdrawal requests yet.',
  'Taarifa za admin hazikuweza kupakiwa. Hakiki mipangilio ya Supabase kisha jaribu tena.': 'Admin data could not be loaded. Check the Supabase configuration and try again.',
  'Panel ya admin haipatikani kwa sasa. Jaribu tena baadaye.': 'The admin panel is currently unavailable. Please try again later.',
  'Hakuna akaunti inayolingana na utafutaji.': 'No accounts match your search.', 'Bado hakuna hatua za admin.': 'No admin actions yet.',
  'Idhinisha ombi na litumie DaliPay kutuma payout?': 'Approve this request and send the payout through DaliPay?',
  'Andika sababu ya kukataa ombi kabla ya kuendelea.': 'Enter a reason for rejecting this request before continuing.',
  'Sababu ya kukataa (ikihitajika)': 'Rejection reason (if needed)',
  'Payout hutumwa DaliPay baada tu ya idhini. Kukataa ombi hurejesha kiasi kilichotengwa kwenye pochi kwa transaction moja.': 'Payouts are sent through DaliPay only after approval. Rejecting a request refunds the reserved amount to the wallet in one transaction.',
  'Kiasi kitaingia moja kwa moja kwenye balance ya mtumiaji. Kila ongezeko huhifadhiwa kwenye ledger na audit log; hatua hii haiwezi kufutwa kwa fomu hii.': 'The amount is added directly to the user wallet. Each adjustment is recorded in the ledger and audit log and cannot be undone from this form.',
  'Promo code imeundwa. Bonus ya TZS 15,000 huongezwa baada ya deposit ya kwanza ya angalau TZS 50,000.': 'Promo code created. A TZS 15,000 bonus is added after the first deposit of at least TZS 50,000.',
}

function translateText(value: string) {
  const trimmed = value.trim()
  const translated = translations[trimmed]
    ?? trimmed.replace(/^(\d+) mechi$/, '$1 matches').replace(/^(\d+) chaguo$/, '$1 options')
  return translated !== trimmed ? value.replace(trimmed, translated) : value
}

function translateDocument(language: Language) {
  document.documentElement.lang = language
  document.title = language === 'en' ? 'Lagobet — Sports, schedules and wallet' : 'Lagobet — Michezo, ratiba na pochi'
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node) {
    if (node.nodeValue) {
      if (language === 'en') {
        const translated = translateText(node.nodeValue)
        if (translated !== node.nodeValue) node.nodeValue = translated
      } else {
        const reverse = Object.fromEntries(Object.entries(translations).map(([sw, en]) => [en, sw]))
        const trimmed = node.nodeValue.trim()
        const swahili = reverse[trimmed]
          ?? trimmed.replace(/^(\d+) matches$/, '$1 mechi').replace(/^(\d+) options$/, '$1 chaguo')
        if (swahili !== trimmed) node.nodeValue = node.nodeValue.replace(trimmed, swahili)
      }
    }
    node = walker.nextNode()
  }
  document.querySelectorAll<HTMLElement>('[aria-label], [placeholder], [title], [alt]').forEach((element) => {
    for (const attribute of ['aria-label', 'placeholder', 'title', 'alt']) {
      const value = element.getAttribute(attribute)
      if (!value) continue
      const translated = translations[value.trim()]
      if (language === 'en' && translated) element.setAttribute(attribute, value.replace(value.trim(), translated))
      if (language === 'sw') {
        const original = Object.entries(translations).find(([, english]) => english === value.trim())?.[0]
        if (original) element.setAttribute(attribute, value.replace(value.trim(), original))
      }
    }
  })
}

const LanguageContext = createContext<{ language: Language; toggleLanguage: () => void }>({
  language: 'sw',
  toggleLanguage: () => undefined,
})

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('sw')

  useEffect(() => {
    const saved = document.cookie.split('; ').find((item) => item.startsWith('lagobet-language='))?.split('=')[1]
    if (saved === 'en' || saved === 'sw') setLanguage(saved)
  }, [])

  useEffect(() => {
    translateDocument(language)
    const observer = new MutationObserver(() => translateDocument(language))
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [language])

  function toggleLanguage() {
    const next = language === 'sw' ? 'en' : 'sw'
    setLanguage(next)
    document.cookie = `lagobet-language=${next}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`
    translateDocument(next)
  }

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage }}>
      {children}
      <button
        type="button"
        onClick={toggleLanguage}
        className="fixed bottom-20 right-4 z-50 inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-foreground shadow-lg transition hover:border-primary sm:bottom-5"
        aria-label={language === 'sw' ? 'Switch website language to English' : 'Badili lugha ya tovuti iwe Kiswahili'}
      >
        <Languages size={16} aria-hidden="true" />
        {language === 'sw' ? 'English' : 'Kiswahili'}
      </button>
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  return useContext(LanguageContext)
}
