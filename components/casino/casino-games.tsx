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

function CasinoTile({ game }: { game: CasinoGame }) {
  const media = (
    <span className="relative flex aspect-[513/767] w-full items-center justify-center overflow-hidden rounded-lg bg-card">
      {game.image ? (
        <Image src={game.image} alt={game.name} width={513} height={767} unoptimized className="size-full object-cover" />
      ) : null}
      {!game.href && (
        <span className="absolute left-2 top-2 rounded-md bg-background/90 px-2 py-1 text-xs font-bold text-muted-foreground">Hivi karibuni</span>
      )}
    </span>
  )

  if (!game.href) {
    return (
      <div aria-disabled="true" className="block">
        {media}
        <span className="mt-2 block truncate text-sm font-bold">{game.name}</span>
      </div>
    )
  }

  return (
    <Link href={game.href} className="block rounded-xl transition hover:-translate-y-0.5 hover:opacity-90">
      {media}
      <span className="mt-2 block truncate text-sm font-bold">{game.name}</span>
    </Link>
  )
}

type CasinoGamesVariant = 'grid' | 'scroll'

const listClassName: Record<CasinoGamesVariant, string> = {
  grid: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6',
  scroll: 'flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none]',
}

const itemClassName: Record<CasinoGamesVariant, string | undefined> = {
  grid: undefined,
  scroll: 'w-36 shrink-0 snap-start sm:w-40',
}

export default function CasinoGames({ variant = 'grid' }: { variant?: CasinoGamesVariant }) {
  return (
    <section aria-labelledby="casino-games-heading" className="flex flex-col gap-3">
      <h2 id="casino-games-heading" className="text-lg font-black">Michezo ya kasino</h2>
      <ul className={listClassName[variant]}>
        {casinoGames.map((game) => (
          <li key={game.name} className={itemClassName[variant]}>
            <CasinoTile game={game} />
          </li>
        ))}
      </ul>
    </section>
  )
}
