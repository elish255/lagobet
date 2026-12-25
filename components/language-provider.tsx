'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Language = 'sw' | 'en'

const translations: Record<string, string> = {
  'Michezo': 'Sports', 'Mechi': 'Matches', 'Michezo yote': 'All sports', 'Ratiba za michezo': 'Sports schedule',
  'Mechi zote': 'All matches', 'Mechi za live': 'Live matches', 'Ratiba za soka na odds halisi kutoka Sportmonks. Mechi zisizo na odds halisi huonyeshwa kama ratiba tu, si chaguo la dau.': 'Football fixtures and real odds are provided by Sportmonks. Matches without available odds are shown as fixtures only, not as betting options.',
  'Hakuna mechi za live kwa sasa': 'No live matches right now', 'Hakuna mechi kwenye ratiba kwa sasa': 'No matches currently scheduled',
  'Ratiba tu · odds za mchezo huu bado hazijaunganishwa.': 'Fixture only · odds are not available for this match yet.',
  'Ficha chaguo': 'Hide markets', 'Ona masoko': 'View markets', 'chaguo': 'options', 'Aina za masoko': 'Market categories',
  'ALL MARKETS': 'ALL MARKETS', 'MATCH RESULT': 'MATCH RESULT', 'DOUBLE CHANCE': 'DOUBLE CHANCE', 'OTHER MARKETS': 'OTHER MARKETS', 'GOALS & TOTALS': 'GOALS & TOTALS', 'CORRECT SCORE': 'CORRECT SCORE',
  'Hakuna masoko katika kundi hili kwa sasa.': 'No markets available in this category.', 'Soka': 'Football', 'dhidi ya': 'vs.',
  'Rudi': 'Back', 'Haipo live': 'Not live', 'Hakuna masoko kwa sasa': 'No markets available', 'Mechi hii haipo live tena. Masoko yamefungwa.': 'This match is no longer live. Markets are closed.',
  'Tiketi ya dau': 'Bet ticket', 'Tiketi hii imeshinda': 'This ticket won',
  'Dau lazima liwe kati ya TZS 500 na TZS 5,000,000.': 'Your stake must be between TZS 500 and TZS 5,000,000.',
  'Imeshindikana kuweka dau.': 'Could not place your bet.', 'Dau limepokelewa.': 'Bet placed successfully.', 'Mtandao haupatikani. Jaribu tena; ombi litatumia kitambulisho kilekile.': 'Network unavailable. Try again; your request will use the same reference.',
  'Angalia mechi': 'View matches', 'Cheza kwa uwajibikaji': 'Play responsibly', 'Ratiba moja.': 'One schedule.', 'Michezo, kwa uwazi': 'Sports, with transparency',
  'Ratiba na odds halisi zinazoonyeshwa kulingana na data inayopatikana. Hakuna matokeo au ushindi wa kubuni.': 'Fixtures and real odds shown when data is available. No fabricated results or winnings.',
  'Kiasi cha dau (TZS)': 'Stake amount (TZS)', 'Odds jumla': 'Total odds', 'Malipo yanayowezekana': 'Potential payout', 'Weka dau': 'Place bet', 'Ingia kuweka dau': 'Sign in to bet',
  'Futa yote': 'Clear all', 'Chagua odds kwenye mechi ili kuanza.': 'Select odds from a match to get started.', 'Salio la pochi': 'Wallet balance', 'Historia ya dau': 'Bet history',
  'Akaunti na pochi': 'Account & wallet', 'Toka': 'Sign out', 'Salio huongezeka baada ya uthibitisho wa malipo. Historia ya miamala inahifadhiwa kwenye akaunti yako.': 'Your balance is updated after payment confirmation. Transaction history is saved to your account.',
  'Taarifa za akaunti': 'Account details', 'Hifadhi': 'Save',
  'Weka fedha kwa simu': 'Deposit by mobile money', 'Toa fedha': 'Withdraw funds', 'Malipo ya hivi karibuni': 'Recent payments', 'Maombi ya kutoa fedha': 'Withdrawal requests',
  'Karibu tena': 'Welcome back', 'Fungua akaunti': 'Create account', 'Umesahau nenosiri?': 'Forgot password?', 'Thibitisha OTP': 'Verify OTP',
  'Namba ya simu': 'Phone number', 'Nenosiri': 'Password', 'Nenosiri jipya': 'New password', 'Thibitisha nenosiri': 'Confirm password', 'Jisajili': 'Sign up', 'Ingia': 'Sign in', 'Rudi nyumbani': 'Back to home',
  'Watumiaji': 'Users', 'Malipo': 'Payments', 'Ongeza salio': 'Add balance', 'Uendeshaji wa Lagobet': 'Lagobet operations', 'Kumbukumbu za admin': 'Admin audit log', 'Tafuta namba au username': 'Search phone or username',
  'Akaunti': 'Account', 'Kiasi': 'Amount', 'Hali': 'Status', 'Tarehe': 'Date', 'Sababu': 'Reason', 'Washa': 'Enable', 'Zima': 'Disable',
  'Namba ya simu haipo': 'Phone number unavailable', 'Pochi': 'Wallet',
  'Thibitisha kuwa una umri wa miaka 18 au zaidi ili kuendelea.': 'Confirm that you are at least 18 years old to continue.',
  'Nenosiri lazima liwe na angalau herufi 6.': 'Password must be at least 6 characters long.', 'Nenosiri na uthibitisho wake havilingani.': 'Passwords do not match.',
  'Weka namba sahihi ya Tanzania, mfano 0712345678.': 'Enter a valid Tanzanian phone number, for example 0712345678.',
  'Ingia kwa namba ya simu na nenosiri ili kufungua akaunti yako.': 'Sign in with your phone number and password to access your account.',
  'Jisajili kwa namba ya Tanzania na nenosiri. Huduma hii ni kwa watu wenye miaka 18 na zaidi.': 'Register with a Tanzanian phone number and password. This service is for people aged 18 and over.',
  'Weka namba uliyosajili nayo. Ikiwa akaunti ipo, tutatuma OTP kwa SMS.': 'Enter the phone number you registered with. If an account exists, we will send an OTP by SMS.',
  'Weka OTP ya SMS na nenosiri jipya. OTP inaisha baada ya dakika 10.': 'Enter the SMS OTP and a new password. The OTP expires after 10 minutes.',
  'Msimbo wa aliyekualika': 'Referral code', '(hiari)': '(optional)', 'Rudi kwenye kuingia': 'Back to sign in',
  'Nathibitisha kuwa nina umri wa miaka 18 au zaidi.': 'I confirm that I am at least 18 years old.',
  'Akaunti imeundwa. Ingia kwa namba yako na nenosiri uliloweka.': 'Account created. Sign in with your phone number and password.',
  'Namba au nenosiri si sahihi.': 'Incorrect phone number or password.', 'Tafadhali subiri…': 'Please wait…',
  'Username': 'Username', 'Referral code yako': 'Your referral code', 'Nakili code': 'Copy code',
  'Zijazo': 'Upcoming', 'Maarufu': 'Popular', 'Zote': 'All', 'Zote →': 'See all →', 'Live sasa': 'Live now',
  'Betslip yako iko tupu': 'Your betslip is empty', 'Gusa odds yoyote kuongeza chaguo, au weka booking code hapo juu.': 'Tap any odds to add a selection, or enter a booking code above.',
  'Futa betslip': 'Clear betslip', 'Ingia ili kubeti': 'Login to bet', 'Utapata': 'You get', 'Booking code yako': 'Your booking code',
  'Michezo ya kasino': 'Casino games', 'Njia za malipo': 'Supported payment methods', 'Tafuta timu au ligi': 'Search team or league', 'Tafuta soko au matokeo': 'Search market or outcome',
  'Fungua menyu': 'Open menu', 'Funga menyu': 'Close menu', 'Funga betslip': 'Close betslip', 'Karibu': 'Welcome to', 'Karibu tena,': 'Welcome back,',
  'Michezo, odds halisi na malipo ya simu Tanzania.': 'Sports, real odds and mobile money payouts in Tanzania.', 'Odds zimesasishwa. Chagua mechi zako uweke dau.': 'Odds are updated. Pick your matches and place a bet.',
  'Kubeti ni burudani tu. Weka dau unaloweza kumudu kupoteza, na tafuta msaada ukihisi una tatizo.': 'Betting is for entertainment only. Only bet what you can afford to lose, and seek help if you feel you have a problem.',
  'Baadhi ya mechi hazipatikani tena. Ziondoe ili uweke dau.': 'Some legs are no longer available. Remove them to place your bet.', 'Haipatikani tena — ondoa chaguo hili': 'No longer available — remove this selection',
  'Mechi imeshaanza — iondoe kwenye mkeka': 'Match has already started — remove it from the slip', 'Mechi haipatikani tena — iondoe kwenye mkeka': 'Match is no longer available — remove it from the slip',
  'Odds za live hazipatikani kwa sasa — iondoe kwenye mkeka': 'Live odds are unavailable right now — remove it from the slip', 'Chaguo hili halipatikani tena — iondoe kwenye mkeka': 'This selection is no longer available — remove it from the slip',
  'Odds za timu inayoongoza zimefungwa — iondoe kwenye mkeka': 'Odds for the leading side are locked — remove it from the slip', 'Ondoa mechi zenye alama nyekundu': 'Remove matches marked in red',
  'Mechi iliyowekwa alama nyekundu imeshaanza au haipatikani tena. Iondoe kwenye mkeka kisha ujaribu tena.': 'The match marked in red has already started or is no longer available. Remove it from the slip and try again.',
  'Mechi zilizowekwa alama nyekundu zimeshaanza au hazipatikani tena. Ziondoe kwenye mkeka kisha ujaribu tena.': 'The matches marked in red have already started or are no longer available. Remove them from the slip and try again.',
  'Mechi zote kwenye mkeka zimeshaanza au hazipatikani tena. Ziondoe kisha uchague mechi nyingine.': 'Every match on the slip has already started or is no longer available. Remove them and pick other matches.',
  'Mechi 2+ kwenye mkeka zinapata': 'Slips with 2+ matches get a', 'Beti kwa akili.': 'Bet smart.', 'Shinda kubwa.': 'Win big.', 'Mchezo': 'The action', 'hausimami.': 'never stops.',
  'Beti sasa →': 'Bet now →', 'Beti live →': 'Bet live →', 'Cheza sasa →': 'Play now →', 'Ruka sasa →': 'Fly now →', 'Ona ofa →': 'View offers →',
  'Jina la mpokeaji': 'Recipient name', 'Namba ya mpokeaji': 'Recipient phone number', 'Mtandao wa mpokeaji': 'Recipient network',
  'Kiwango cha chini ni TZS 25,000.': 'The minimum is TZS 25,000.', 'Kiasi (TZS)': 'Amount (TZS)', 'Mtandao wa simu': 'Mobile network',
  'Tuma ombi la malipo': 'Request payment', 'Angalia hali ya malipo': 'Check payment status', 'Bado hakuna malipo.': 'No payments yet.',
  'Kiwango cha chini ni TZS 200,000.': 'The minimum is TZS 200,000.', 'Omba kutoa fedha': 'Request withdrawal', 'Bado hakuna dau.': 'No bets yet.',
  'Watumiaji 100 waliofungua akaunti hivi karibuni.': 'The 100 users who most recently opened accounts.', 'Akaunti haifanyi kazi': 'Account inactive', 'Simamisha akaunti': 'Suspend account',
  'Rejesha akaunti': 'Restore account', 'Admin ameingia': 'Admin signed in', 'Idhinisha na tuma': 'Approve and send', 'Kataa na rejesha': 'Reject and refund',
  'Ongeza salio la pochi': 'Add wallet balance', 'Chagua mtumiaji': 'Select a user', 'Mteja': 'Customer', 'Rejea': 'Reference', 'Weka mipaka na usicheze kwa fedha unazohitaji kwa matumizi muhimu.': 'Set limits and never gamble with money needed for essentials.',
  'Fuatilia ratiba za soka, NBA, NFL, baseball, rugby na michezo mingine kutoka API-Sports.': 'Follow football, NBA, NFL, baseball, rugby and other sports schedules from the sports data feed.',
  'Data halisi.': 'Real data.', 'Hakuna ya kubuni.': 'Nothing fabricated.', 'Mechi huonekana kadri API za michezo zinavyotoa ratiba. Odds huonyeshwa tu zinapopatikana.': 'Matches appear as the sports data feed publishes schedules. Odds are shown only when available.',
  'Cheza kwa uwajibikaji.': 'Play responsibly.', 'Miaka 18+.': '18+ only.',
  'Chagua mchezo': 'Choose a sport', 'Chuja mechi': 'Filter matches', 'Hakuna mechi zijazo zilizorudishwa na API katika kipindi hiki. Hatutengenezi ratiba za kubuni.': 'No upcoming matches were returned for this period. We do not invent fixtures.',
  'Huduma hii ni ya watu wenye miaka 18 na zaidi. Cheza kwa uwajibikaji.': 'This service is for people aged 18 and over. Please gamble responsibly.', 'Msaada wa akaunti': 'Account support',
  'Huduma hii ni ya watu wenye miaka 18 na zaidi. Weka mipaka na usicheze kwa fedha unazohitaji kwa matumizi muhimu.': 'This service is for people aged 18 and over. Set limits and never gamble with money needed for essentials.',
  '18+ · Beti kwa kiasi': '18+ · Bet responsibly', 'Haki zote zimehifadhiwa.': 'All rights reserved.', 'Odds na ratiba hutegemea upatikanaji wa provider.': 'Odds and fixtures depend on provider availability.',
  'Home': 'Home', 'Upcoming': 'Upcoming', 'Betslip': 'Betslip', 'My Bets': 'My Bets', 'Me': 'Me', 'Ingia admin': 'Admin sign in',
  'Ratiba ya Formula 1 haipatikani kwenye mpango huu': 'Formula 1 schedules are not available on this plan', 'Unganisha Sportmonks': 'Connect Sportmonks',
  'Feed haipatikani kwa sasa': 'Feed is currently unavailable', 'Tunaangalia ratiba ya mechi...': 'Checking the match schedule...', 'Weka SPORTMONKS_API_TOKEN ili kupakia ratiba na odds za soka kutoka Sportmonks.': 'Configure SPORTMONKS_API_TOKEN to load football schedules and odds from Sportmonks.',
  'Imeshindikana kupata ratiba kwa sasa. Hakiki API key na kiwango cha akaunti ya API-Sports, kisha ujaribu tena baadaye.': 'Could not load schedules. Check the sports data feed configuration and account plan, then try again later.',
  'Hakuna mechi inayoendelea kwenye mchezo huu kwa sasa.': 'There are no live matches in this sport right now.',
  'Mechi zijazo zilizorudishwa na API katika kipindi hiki.': 'Upcoming matches returned for this period.',
  'Tuma OTP kwa SMS': 'Send OTP by SMS', 'Weka nenosiri jipya': 'Set new password',
  'Bado hakuna maombi ya kutoa fedha.': 'No withdrawal requests yet.', 'Bado hakuna maombi ya kutoa fedha': 'No withdrawal requests yet.',
  'Taarifa za admin hazikuweza kupakiwa. Hakiki mipangilio ya Supabase kisha jaribu tena.': 'Admin data could not be loaded. Check the Supabase configuration and try again.',
  'Panel ya admin haipatikani kwa sasa. Jaribu tena baadaye.': 'The admin panel is currently unavailable. Please try again later.',
  'Hakuna akaunti inayolingana na utafutaji.': 'No accounts match your search.', 'Bado hakuna hatua za admin.': 'No admin actions yet.',
  'Idhinisha ombi la kutoa fedha?': 'Approve the withdrawal request?',
  'Ombi limepokelewa': 'Request received',
  'Ombi lako la kutoa fedha limepokelewa.': 'Your withdrawal request has been received.',
  'Kiasi kilichoombwa': 'Withdrawal Requested Amount',
  'Mtandao wa malipo': 'Payment network',
  'Hali ya ombi': 'Request status',
  'Namba ya ombi': 'Request ID',
  'Tarehe na muda': 'Date and time',
  'Kumbukumbu ya malipo': 'Payment reference',
  'Inasubiri idhini ya admin': 'Pending admin approval',
  'Inasubiri uthibitisho': 'Awaiting confirmation',
  'Imekamilika': 'Completed',
  'Imeshindikana': 'Failed',
  'Limekataliwa': 'Rejected',
  'Ombi linasubiri idhini ya admin.': 'The request is awaiting admin approval.',
  'Ombi linasubiri uthibitisho wa malipo.': 'The request is awaiting payment confirmation.',
  'Kiasi kimetengwa kwenye pochi yako.': 'The amount has been reserved in your wallet.',
  'Malipo yamekamilika.': 'Payment completed.',
  'Ombi halikufanikiwa.': 'The request was unsuccessful.',
  'Funga dirisha la uthibitisho': 'Close confirmation window',
  'Andika sababu ya kukataa ombi kabla ya kuendelea.': 'Enter a reason for rejecting this request before continuing.',
  'Sababu ya kukataa (ikihitajika)': 'Rejection reason (if needed)',
  'Malipo hutumwa baada ya idhini. Kukataa ombi hurejesha kiasi kilichotengwa kwenye pochi kwa transaction moja.': 'Payments are sent after approval. Rejecting a request refunds the reserved amount to the wallet in one transaction.',
  'Kiasi kitaingia moja kwa moja kwenye balance ya mtumiaji. Kila ongezeko huhifadhiwa kwenye ledger na audit log; hatua hii haiwezi kufutwa kwa fomu hii.': 'The amount is added directly to the user wallet. Each adjustment is recorded in the ledger and audit log and cannot be undone from this form.',
  'Promo code imeundwa. Bonus ya TZS 15,000 huongezwa baada ya deposit ya kwanza ya angalau TZS 50,000.': 'Promo code created. A TZS 15,000 bonus is added after the first deposit of at least TZS 50,000.',
  'Dau limepokelewa': 'Bet placed', 'Tiketi': 'Ticket', 'Mechi za tiketi': 'Ticket selections', 'Dau': 'Stake', 'Ushindi': 'Winnings',
  'Imenakiliwa': 'Copied', 'Nakili': 'Copy', 'Tuma WhatsApp': 'Send on WhatsApp', 'Funga': 'Close',
  'Shea mkeka / Book bet': 'Share betslip / Book bet', 'Inatengenezwa…': 'Preparing…', 'Dau zangu': 'My bets', 'Endelea kubeti': 'Keep betting',
  'Hongera! Umeshinda': 'Congratulations! You won', 'Mkeka umechanika': 'Betslip lost', 'Beti tena': 'Bet again', 'Jaribu tena': 'Try again',
  'Usikate tamaa. Mechi moja au zaidi haikwenda kama ulivyotarajia.': 'Do not give up. One or more matches did not go as you expected.',
  'Ushindi umeingizwa kwenye pochi yako.': 'Your winnings have been added to your wallet.',
  'Dau zilizo wazi zinaonekana hapa. Ukichagua Ameshinda, malipo yanaingia kwenye pochi ya mtumiaji. Ukichagua Amepoteza, dau linafungwa bila malipo. Weka matokeo ya kila mechi (goli na rangi) ili mtumiaji aone kijani au nyekundu.': 'Open bets appear here. If you select Won, the payout goes to the user wallet. If you select Lost, the bet closes with no payout. Enter each match result (goals and colour) so the user sees green or red.',
  'Hakuna dau zilizo wazi kwa sasa.': 'No open bets right now.',
  'Bado hakuna promo code.': 'No promo codes yet.',
  'Imeundwa': 'Created',
  'Salio lote': 'Total balance',
  'Weka fedha': 'Deposit',
  'Kumbukumbu:': 'Reference:',
  'Rudi kwenye mechi': 'Back to matches',
  'Bado hakuna raundi za Aviator.': 'No Aviator rounds yet.',
  'Dau za hivi karibuni': 'Recent bets',
  'Bado hakuna dau za Aviator.': 'No Aviator bets yet.',
  'Chagua 1, X au 2 kwa kila mechi': 'Pick 1, X or 2 for each match',
  'Chagua kwa bahati': 'Pick randomly',
  'Futa': 'Clear',
  'Salio:': 'Balance:',
  'Ingia ili kucheza': 'Sign in to play',
  'Hakuna maombi ya kutoa fedha.': 'No withdrawal requests.',
  'Chagua akaunti zote zinazoonekana': 'Select all visible accounts',
  'Salio': 'Balance',
  'Imefunguliwa': 'Opened',
  'Orodha inaonyesha watumiaji 100 waliofungua akaunti hivi karibuni.': 'The list shows the 100 users who opened accounts most recently.',
  'Sababu ya kufuta': 'Reason for deleting',
  'zilizochaguliwa': 'selected',
  'Namba haipo': 'No phone number',
  'Akaunti imesimamishwa': 'Account suspended',
  'Ongeza': 'Add',
  'Hatua ya mfumo': 'System action',
  'Salio limeongezwa.': 'Balance added.',
  'Salio limepunguzwa.': 'Balance reduced.',
  'Hali ya akaunti haikubadilishwa.': 'Account status could not be changed.',
  'Salio halikurekebishwa.': 'Balance could not be adjusted.',
  'Dau la chini (minimum stake)': 'Minimum stake',
  'Sasa hivi:': 'Current:',
  'hadi': 'to',
  'Kiasi cha kuongeza (TZS)': 'Amount to add (TZS)',
  'Salio la sasa:': 'Current balance:',
  'Hakuna sehemu iliyopatikana.': 'No sections found.',
  'Akaunti ya msimamizi': 'Admin account',
  'Watumiaji wa karibuni': 'Recent users',
  'Akaunti 5 za mwisho kati ya zilizopakiwa.': 'Last 5 accounts loaded.',
  'Hakuna watumiaji waliopatikana.': 'No users found.',
  'Bado hakuna hatua zilizorekodiwa.': 'No actions recorded yet.',
  'Namba ya admin': 'Admin phone number',
  'Nenosiri la admin': 'Admin password',
  'Akaunti hii haijaongezwa kwenye orodha ya admin wa Lagobet.': 'This account has not been added to the Lagobet admin list.',
  'Imeshindikana kupakia mechi za live.': 'Could not load live matches.',
  'Rudisha': 'Reset',
  'Chagua mechi 3 hadi 20 za soka. Jackpot inafungwa yenyewe mechi ya kwanza inapoanza. Mtumiaji anachagua 1, X au 2 kwa kila mechi na dau linakatwa kwenye pochi yake.': 'Select 3 to 20 football matches. The jackpot locks automatically when the first match starts. Users pick 1, X or 2 for each match and the stake is deducted from their wallet.',
  'Mechi zilizochaguliwa:': 'Selected matches:',
  'Hakuna mechi za soka zijazo kwa sasa.': 'No upcoming football matches right now.',
  'Bado hakuna jackpot. Unda ya kwanza upande wa kushoto.': 'No jackpots yet. Create the first one on the left.',
  'Futa & rudisha dau': 'Cancel & refund bets',
  'Mechi hii bado haina masoko yenye odds.': 'This match has no markets with odds yet.',
  'Ushindi unaowezekana': 'Potential winnings',
  'Hakuna chaguo lililorekodiwa.': 'No selections recorded.',
  'Ficha dau zilizopoteza': 'Hide lost bets',
  'Dau zilizoshinda na cash out pekee zitaonekana': 'Only won and cashed-out bets will be shown',
  'Funga dirisha la dau': 'Close bets window',
  'Malipo ya gurudumu': 'Wheel payouts',
  'Ingia ili kucheza Mines kwa pesa halisi kutoka pochi yako.': 'Sign in to play Mines for real money from your wallet.',
  'Ingia ili kucheza Dice kwa pesa halisi kutoka pochi yako.': 'Sign in to play Dice for real money from your wallet.',
  'Dau (TZS)': 'Stake (TZS)',
  'Chagua upande': 'Choose a side',
  'Namba iliyotoka': 'Rolled number',
  'Malipo ya Plinko': 'Plinko payouts',
  'Funga arifa ya ushindi': 'Close win notification',
  'Toa': 'Cash out',
  'Salio halitoshi': 'Insufficient balance',
  'Dau ni': 'Stake is',
  'lakini salio lako ni': 'but your balance is',
  'Ongeza angalau': 'Add at least',
  'ili uendelee.': 'to continue.',
  'Fuatilia tiketi': 'Track tickets',
  'Tazama kizidisho kikipanda. Toa kabla ndege haijaondoka.': 'Watch the multiplier rise. Cash out before the plane flies away.',
  'Weka booking code': 'Enter booking code',
  'Kiasi cha haraka': 'Quick amounts',
  'Ondoa mkeka uliochapishwa': 'Remove published betslip',
  'Inapakia…': 'Loading…',
  'Punguza': 'Reduce',
  'Cheza': 'Play',
  'Inacheza...': 'Playing...',
  'Umegonga bomu. Dau limepotea.': 'You hit a mine. Your stake is lost.',
  'Weka dau · raundi ijayo': 'Place bet · next round',
  'Cheza Mines': 'Play Mines',
  'Cheza Dice': 'Play Dice',
  'Dau halikusuluhishwa.': 'Bet could not be settled.', 'Dau limesuluhishwa kuwa limepoteza.': 'Bet settled as lost.',
  'Inapakia betslip…': 'Loading betslip…', 'Dau zilizowekwa': 'Bets placed', 'Inachakata…': 'Processing…',
  'Dau la chini halikuhifadhiwa.': 'Minimum stake could not be saved.', 'Inahifadhi…': 'Saving…', 'Hifadhi dau la chini': 'Save minimum stake',
  'Dau la chini (TZS)': 'Minimum stake (TZS)', 'Ongeza au punguza kiasi cha chini ambacho mtumiaji anaweza kuweka kwenye bet ya michezo. Database inakithibitisha kila dau, kwa hiyo hakiwezi kukwepwa.': 'Increase or reduce the minimum amount a user can stake on a sports bet. The database verifies every bet, so it cannot be bypassed.',
  'Dau kwa tiketi (TZS)': 'Stake per ticket (TZS)', 'Imeshindikana.': 'Failed.', 'Futa jackpot hii na urudishe dau kwa wachezaji wote?': 'Cancel this jackpot and refund stakes to all players?',
  'Thibitisha matokeo haya? Washindi watalipwa mara moja na hili haliwezi kurudishwa.': 'Confirm these results? Winners will be paid immediately and this cannot be reversed.',
  'Kiwango cha chini (TZS)': 'Minimum amount (TZS)', 'Kiwango cha juu (TZS)': 'Maximum amount (TZS)', 'Hifadhi viwango': 'Save limits', 'Pakia': 'Upload',
  'Salio halikuongezwa.': 'Balance could not be added.', 'Ongeza kwenye balance': 'Add to balance',
  'Dau, deposit & milio': 'Bets, deposits & sounds', 'Tafuta sehemu za admin': 'Search admin sections',
  'Muhtasari wa uendeshaji na shughuli za jukwaa.': 'Overview of operations and platform activity.',
  'Akaunti zilizopakiwa': 'Accounts loaded', 'Akaunti zinazotumika': 'Active accounts', 'Hadi akaunti 100 za karibuni': 'Up to 100 recent accounts',
  'Kati ya akaunti zilizopakiwa': 'Among loaded accounts', 'Shughuli za admin': 'Admin activity', 'Hatua za hivi karibuni zilizorekodiwa.': 'Recent recorded actions.',
  'Udhibiti wa masoko': 'Market controls', 'Masoko kwa kila mechi': 'Markets by match',
  'Zima au washa soko moja kwa mechi moja. Masoko yaliyofungwa hufichwa kwenye ukurasa wa dau na kukataliwa tena na mfumo wakati wa kuweka dau.': 'Turn a market on or off for one match. Closed markets are hidden on the betting page and rejected again by the system when a bet is placed.',
  'Hakuna mechi zilizo wazi kwa sasa': 'No open matches right now', 'Hakuna mechi inayolingana': 'No matching match',
  'Usanidi wa mara ya kwanza': 'First-time setup', 'Fungua admin wa kwanza': 'Create the first admin',
  'Tumia namba iliyohifadhiwa kwenye mipangilio ya server na bootstrap secret. Baada ya hatua hii, kuingia admin kutahitaji namba na nenosiri pekee.': 'Use the number saved in the server settings and the bootstrap secret. After this step, admin sign-in will only need the number and password.',
  'Bootstrap secret ya mara moja': 'One-time bootstrap secret', 'Unda admin wa kwanza': 'Create first admin',
  'Huna ruhusa ya admin': 'You do not have admin access', 'Toka kwenye akaunti hii': 'Sign out of this account',
  'Scores za mechi za live': 'Live match scores',
  'Badilisha goli na dakika ya mechi inayocheza sasa. Mabadiliko yanaonekana kwa watumiaji ndani ya sekunde chache.': 'Update the score and minute of the match in play. Changes appear to users within a few seconds.',
  'Imeshindikana kuhifadhi.': 'Could not save.',   'Weka goli la timu zote mbili.': 'Enter the score for both teams.',
  'Imeshindikana kufungua akaunti.': 'Could not create account.', 'Imeshindikana kuomba OTP.': 'Could not request OTP.',
  'Nenosiri limesasishwa. Ingia kwa kutumia nenosiri jipya.': 'Password updated. Sign in with your new password.',
  'Imeshindikana kukamilisha ombi. Jaribu tena.': 'Could not complete the request. Try again.',
  'Weka pesa (Deposit)': 'Deposit money',
  'Huna salio la kutosha kwa dau hili. Weka pesa kwenye pochi yako ili uendelee kucheza.': 'You do not have enough balance for this bet. Add money to your wallet to keep playing.',
  'Mkeka umeshinda': 'Betslip won', 'Mkeka umeshindwa': 'Betslip lost', 'Mechi zinazoendelea sasa': 'Matches in play now',
  'Mtandao haupatikani. Jaribu tena.': 'Network unavailable. Try again.',
  'Imeshindikana kutengeneza booking code.': 'Could not create booking code.',
  'Mechi za mkeka huu hazipatikani tena.': 'Matches on this betslip are no longer available.',
  'Mkeka umepakiwa.': 'Betslip loaded.', 'Imeshindikana kuchapisha mkeka.': 'Could not publish betslip.',
  'Mkeka umechapishwa kwa watumiaji.': 'Betslip published to users.',
  'Mtumiaji huyu atalipwa ushindi wa mkeka huu. Endelea?': 'This user will be paid the winnings of this betslip. Continue?',
  'Imeshindikana kusuluhisha dau.': 'Could not settle bet.', 'Imeshindikana kuondoa mkeka.': 'Could not remove betslip.',
  'Mkeka umeondolewa.': 'Betslip removed.', 'Imeshindikana kubadili matokeo.': 'Could not change results.',
  'Imeshindikana kupakia mkeka.': 'Could not load betslip.', 'Weka booking code kwanza.': 'Enter a booking code first.',
  'Unganisha The Odds API': 'Connect The Odds API',
  'Akaunti imesimamishwa.': 'Account suspended.', 'Akaunti imerejeshwa.': 'Account restored.',
  'Akaunti hazikufutwa.': 'Accounts could not be deleted.', 'Dakika': 'Minute',
  'Cheza sasa': 'Play now', 'Mechi inaendelea': 'Match in progress', 'Pochi na akaunti': 'Wallet & account',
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
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  return useContext(LanguageContext)
}

export function useTranslate() {
  const { language } = useLanguage()
  return (text: string) => (language === 'en' ? translations[text] ?? text : text)
}
