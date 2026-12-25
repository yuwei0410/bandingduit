import { createHash } from 'node:crypto';
import { CATEGORIES, type Category, type Details, show, showDate, UNKNOWN } from '@bandingduit/catalogue';
import type { Db } from '../db/client';
import { listProducts, type Product } from '../products/repo';
import { type Card, listCards, listGuides } from '../repo';

/** Raise this when the AI service changes its embedding model or how it cuts text. */
const INDEX_VERSION = 1;

/** A product, card or guide as text for the AI. */
export interface Doc {
  kind: 'product' | 'card' | 'guide';
  /** Only products have one. */
  category: string | null;
  slug: string;
  title: string;
  text: string;
  /** Changes whenever the document must be indexed again. */
  hash: string;
}

const ringgit = (amount: number) => `RM ${amount.toLocaleString('en-MY')}`;
const yesNo = (value: boolean) => (value ? 'yes' : 'no');

function doc(
  kind: Doc['kind'], slug: string, title: string, text: string, category: string | null = null,
): Doc {
  const hash = createHash('sha256').update(JSON.stringify([INDEX_VERSION, title, text])).digest('hex');
  return { kind, category, slug, title, text, hash };
}

const cardText = (card: Card) => [
  `${card.name} is a credit card from ${card.bank.name}. ${card.summary}`,
  `Benefits: ${card.perks.join('; ')}.`,
  `Annual fee: ${ringgit(card.annualFeeRm)}. Cashback: ${card.cashbackPercent}%. `
    + `Travel perks: ${yesNo(card.hasTravelPerks)}. `
    + `Minimum yearly income: ${ringgit(card.minAnnualIncomeRm)}. `
    + `Interest rate: ${card.interestRatePercent}% a year.`,
].join('\n');

/** Everything that is compared, in words. What nobody knows is said, so that the AI does not fill it in. */
const facts = (category: Category, details: Details) => category.details.map((detail) => {
  const words = show(detail, details);
  return `${detail.label}: ${words === UNKNOWN ? 'not known' : words}.`;
}).join(' ');

const productText = (category: Category, product: Product) => [
  `${product.name} is a product from ${product.provider}, listed under ${category.name}. ${product.summary}`,
  `Benefits: ${product.benefits.join('; ')}.`,
  facts(category, product.details),
  `These figures were collected on ${showDate(product.asOf)}. Source: ${product.sourceName}.`,
].join('\n');

/**
 * Everything the Ask box may answer from: guides, and products or, for the first version of the
 * website, the made-up cards. Hidden ones are left out.
 */
export async function listDocuments(db: Db, forProducts = false): Promise<Doc[]> {
  const [products, cards, guides] = await Promise.all([
    forProducts ? listProducts(db) : [], forProducts ? [] : listCards(db), listGuides(db),
  ]);
  return [
    ...CATEGORIES.flatMap((category) => products.filter((product) => product.category === category.slug)
      .map((product) =>
        doc('product', product.slug, product.name, productText(category, product), category.slug))),
    ...cards.map((card) => doc('card', card.slug, card.name, cardText(card))),
    ...guides.map(({ slug, title, summary, body }) =>
      doc('guide', slug, title, `${summary}\n\n${body}`)),
  ];
}

/**
 * All cards at a glance. A search finds only the closest few passages, so "Which card has the
 * highest cashback?" and "Which cards have lounge visits?" need this to be answered correctly.
 * In order of income, because the AI then compares amounts with fewer mistakes.
 */
export const cardTable = (cards: Card[]): string => cards
  .toSorted((a, b) => a.minAnnualIncomeRm - b.minAnnualIncomeRm).map((card) =>
  `${card.name}: ${card.bank.name}, annual fee ${ringgit(card.annualFeeRm)}, `
  + `cashback ${card.cashbackPercent}%, travel perks ${yesNo(card.hasTravelPerks)}, `
  + `minimum yearly income ${ringgit(card.minAnnualIncomeRm)}, `
  + `interest rate ${card.interestRatePercent}% a year, benefits: ${card.perks.join('; ')}`).join('\n');

/** The same for all products of a category, in the order that the category chose. */
export function productTable(category: Category, products: Product[]): string {
  const place = (product: Product) => {
    const value = product.details[category.orderForAi];
    return typeof value === 'number' ? value : Infinity; // not known comes last
  };
  return products
    .filter((product) => product.category === category.slug)
    .toSorted((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b)))
    .map((product) => `${product.name} from ${product.provider}. `
      + `${facts(category, product.details)} `
      + `Benefits: ${product.benefits.join('; ')}. Figures from ${showDate(product.asOf)}.`)
    .join('\n');
}
