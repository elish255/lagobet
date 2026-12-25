import Image from 'next/image'
import Link from 'next/link'

type CasinoGame = {
  name: string
  image?: string
  href?: string
}

const casinoGames: CasinoGame[] = [
  { name: 'Aviator', href: '/aviator', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/Aviator_513x767-2@x2.webp' },
  { name: 'Mines', href: '/mines', image: '/images/mines-card.webp' },
  { name: 'Plinko', href: '/plinko', image: '/images/plinko-card.webp' },
  { name: 'Dice', href: '/dice', image: '/images/dice-card.webp' },
  { name: 'Lucky Wheel', href: '/wheel', image: '/images/wheel-card.webp' },
  { name: 'Coin Flip', href: '/coinflip', image: '/images/coinflip-card.webp' },
  { name: 'Lucky 777', href: '/slots', image: '/images/casino/slots.webp' },
  { name: 'Penalty Kick', href: '/penalty', image: '/images/casino/penalty.webp' },
  { name: 'Rocket Limbo', href: '/limbo', image: '/images/casino/limbo.webp' },
  { name: 'Roulette', href: '/roulette', image: '/images/casino/roulette.webp' },
  { name: 'Keno', href: '/keno', image: '/images/casino/keno.webp' },
  { name: 'Scratch & Win', href: '/scratch', image: '/images/casino/scratch.webp' },
  { name: 'Rock Paper Scissors', href: '/rps', image: '/images/casino/rps.webp' },
  { name: 'Gates of Leon', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/GatesofLeon%40513x767-1775832984844-a4fe@x2.webp' },
  { name: 'Chicken Road', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/ChickenRoad_1x@x2.webp' },
  { name: 'Burning Coins 100', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/BurningCoins100%40513x767@x2.webp' },
  { name: 'Fortune Chests', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/FortuneChests%40513x767@x2.webp' },
  { name: 'Chicken Road 2.0', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/chickenroad2%40513x767@x2.webp' },
  { name: 'Regal Fruits 1000', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/RegalFruits1000%40513x767@x2.webp' },
  { name: 'Zalatar', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/Zalatar%40513x767-1784824211031-08a5@x2.webp' },
  { name: 'SugarDaddy', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/SugarDaddy%40513x767@x2.webp' },
  { name: 'Blazing Crown Deluxe', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/BlazingCrownDeluxe%40513x767@x2.webp' },
  { name: 'Pilot', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/Pilot%40513x767-1@x2.webp' },
  { name: 'Save the Hamster', image: 'https://cdnimages3.gcdn.co/IKAJSUDD/images/SC/Sunny/egs/SaveTheHamster%404x-1@x2.webp' },
]

type CasinoGamesVariant = 'grid' | 'scroll'

function CasinoTile({ game, compact }: { game: CasinoGame; compact: boolean }) {
  const media = (
    <span className={`relative flex aspect-[513/767] w-full items-center justify-center overflow-hidden bg-surface ${compact ? '' : 'rounded-lg'}`}>
      {game.image ? (
        <Image src={game.image} alt={game.name} width={513} height={767} unoptimized className="size-full object-cover" />
      ) : null}
      {!game.href && (
        <span className={`absolute left-1.5 top-1.5 rounded-md bg-background/90 font-bold text-muted-foreground ${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-xs'}`}>Hivi karibuni</span>
      )}
    </span>
  )
  const name = <span className={compact ? 'block truncate px-1.5 py-1.5 text-[11px] font-semibold text-muted-foreground' : 'mt-2 block truncate text-sm font-bold'}>{game.name}</span>
  const frame = compact ? 'block overflow-hidden rounded-xl border border-border bg-card' : 'block'

  if (!game.href) {
    return (
      <div aria-disabled="true" className={frame}>
        {media}
        {name}
      </div>
    )
  }

  return (
    <Link href={game.href} className={`${frame} transition hover:-translate-y-0.5 hover:opacity-90 ${compact ? '' : 'rounded-xl'}`}>
      {media}
      {name}
    </Link>
  )
}

export default function CasinoGames({ variant = 'grid' }: { variant?: CasinoGamesVariant }) {
  if (variant === 'scroll') {
    return (
      <section aria-labelledby="casino-games-heading" className="flex flex-col gap-2 pb-3 pt-3.5">
        <div className="flex items-center justify-between gap-3 px-3.5">
          <h2 id="casino-games-heading" className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-foreground">Michezo ya kasino</h2>
          <Link href="/casino" className="text-xs font-bold text-brand-text">Zote →</Link>
        </div>
        <ul className="no-scrollbar flex snap-x gap-2 overflow-x-auto px-2">
          {casinoGames.map((game) => (
            <li key={game.name} className="w-[5.75rem] shrink-0 snap-start">
              <CasinoTile game={game} compact />
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <section aria-labelledby="casino-games-heading" className="flex flex-col gap-3">
      <h2 id="casino-games-heading" className="text-lg font-black">Michezo ya kasino</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {casinoGames.map((game) => (
          <li key={game.name}>
            <CasinoTile game={game} compact={false} />
          </li>
        ))}
      </ul>
    </section>
  )
}
