import type { AnimalName } from '../scene/animal-catalog';
import { GRAND_RARES } from '../scene/description';
import { canBuy, type Article, type ShopItem } from '../scene/shop';
import { Plume } from './character';
import { RARE_LABELS, RareIcon } from './rares';
import { LeafIcon, plural, SeedIcon, SproutIcon } from './reserve';
import { SEASON_LABELS, SeasonIcon } from './seasons';

export const ANIMAL_LABELS: Record<AnimalName, string> = {
  Deer: 'Une biche',
  Stag: 'Un cerf',
  Fox: 'Un renard',
  Wolf: 'Un loup',
  Donkey: 'Un âne',
  Alpaca: 'Un alpaga',
  Horse: 'Un cheval',
  Cow: 'Une vache',
  Chamois: 'Un chamois',
  Ibex: 'Un bouquetin',
  Marmot: 'Une marmotte',
  Eagle: 'Un aigle',
  Beaver: 'Un castor',
};

const labelOf = (article: Article) => {
  switch (article.kind) {
    case 'element':
      return 'Une pousse';
    case 'night':
      return SEASON_LABELS.night;
    case 'animal':
      return ANIMAL_LABELS[article.animal];
    case 'season':
      return SEASON_LABELS[article.season];
    case 'rare':
      return RARE_LABELS[article.rare];
  }
};

const keyOf = (article: Article) => {
  switch (article.kind) {
    case 'element':
    case 'night':
      return article.kind;
    case 'animal':
      return article.animal;
    case 'season':
      return article.season;
    case 'rare':
      return article.rare;
  }
};

/** What is still to earn, never what is missing. */
function toGo(item: ShopItem, leaves: number, seeds: number): string | null {
  if (item.elementsToGo > 0) return `Encore ${plural(item.elementsToGo, 'pousse', 'pousses')}`;
  if (leaves < item.leaves) return `Encore ${plural(item.leaves - leaves, 'feuille', 'feuilles')}`;
  if (seeds < item.seeds) {
    return `Encore ${plural(item.seeds - seeds, 'graine dorée', 'graines dorées')}`;
  }
  return null;
}

interface Props {
  items: readonly ShopItem[];
  leaves: number;
  seeds: number;
  portrait(animal: AnimalName): string | null;
  onBuy(item: ShopItem): void;
}

/**
 * The shop of the forest, opened from the reserve between two trails: a few articles
 * with big pictures, one touch to buy. An article out of reach shows what is still to earn.
 */
export function Shop({ items, leaves, seeds, portrait, onBuy }: Props) {
  return (
    <ul class="articles">
      {items.map((item) => {
        const { article } = item;
        const label = labelOf(article);
        const ready = canBuy(item, leaves, seeds);
        const missing = toGo(item, leaves, seeds);
        const price = item.seeds > 0 ? item.seeds : item.leaves;
        const priceLabel =
          item.seeds > 0
            ? plural(item.seeds, 'graine dorée', 'graines dorées')
            : plural(item.leaves, 'feuille', 'feuilles');
        let state = 'ready';
        if (item.elementsToGo > 0) state = 'later';
        else if (!ready) state = 'saving';
        if (article.kind === 'rare' && GRAND_RARES.includes(article.rare)) state += ' grand';
        const image = article.kind === 'animal' ? portrait(article.animal) : null;
        return (
          <li key={keyOf(article)}>
            <button
              type="button"
              class={`article ${state}`}
              disabled={!ready}
              aria-label={`${label}, ${priceLabel}`}
              onPointerDown={() => onBuy(item)}
            >
              <span class="picture">
                {article.kind === 'element' && <SproutIcon />}
                {article.kind === 'season' && <SeasonIcon season={article.season} />}
                {article.kind === 'night' && <SeasonIcon season="night" />}
                {article.kind === 'rare' && <RareIcon rare={article.rare} />}
                {image && <img src={image} alt="" draggable={false} />}
              </span>
              <span class="name">{label}</span>
              <span class="price">
                {item.seeds > 0 ? <SeedIcon /> : <LeafIcon />}
                {price}
              </span>
              {missing && <span class="to-go">{missing}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The first time the reserve holds enough to buy something, Plume points up to it (#205). It
 * stays until the child has opened the shop; there is no name for it in the game.
 */
export function ShopHint() {
  return (
    <section id="shop-hint" aria-live="polite">
      <Plume mood="talk" />
      <p class="title">Tu as de quoi enrichir ton paysage !</p>
      <p class="note">Touche ta réserve pour choisir quoi ajouter.</p>
    </section>
  );
}
