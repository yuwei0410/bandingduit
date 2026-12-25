import { CATEGORIES } from '@bandingduit/catalogue';
import { z } from 'zod';
import { type Problem, problemsIn, text } from '../admin/input';
import type { Db } from '../db/client';
import { listProducts } from '../products/repo';
import { listCards } from '../repo';
import { type AiClient, AiError } from './client';
import { cardTable, type Doc, productTable } from './documents';
import { nearestPassages, refreshPassages } from './passages';
import { returnUse, takeUse } from './uses';

const DEADLINE_MS = 80_000; // the website waits 90 seconds
const PASSAGES_PER_QUESTION = 6; // the AI service takes 12, the tables included

export interface AskSource {
  kind: 'PRODUCT' | 'PRODUCT_LIST' | 'CARD' | 'GUIDE' | 'CARD_LIST';
  category: string | null;
  slug: string | null;
  title: string;
}

export interface AskResult {
  status: 'ANSWERED' | 'UNKNOWN' | 'REFUSED' | 'WAKING' | 'UNAVAILABLE';
  answer: string | null;
  sources: AskSource[];
  problems: Problem[];
}

const askInput = z.object({ question: text(300) });

const without = (status: AskResult['status'], ...problems: Problem[]): AskResult =>
  ({ status, answer: null, sources: [], problems });

const KINDS = { product: 'PRODUCT', card: 'CARD', guide: 'GUIDE' } as const satisfies Record<Doc['kind'], string>;

/** Everything at a glance, which the AI always gets. */
async function listTables(db: Db, forProducts: boolean): Promise<{ source: AskSource; text: string }[]> {
  if (!forProducts) {
    const source: AskSource = { kind: 'CARD_LIST', category: null, slug: null, title: 'All cards' };
    return [{ source, text: cardTable(await listCards(db)) }];
  }
  const products = await listProducts(db);
  return CATEGORIES.map((category) => ({
    source: {
      kind: 'PRODUCT_LIST', category: category.slug, slug: null, title: `All ${category.name.toLowerCase()}`,
    },
    text: productTable(category, products),
  }));
}

async function findAnswer(
  db: Db,
  ai: AiClient,
  question: string,
  forProducts: boolean,
  signal: AbortSignal,
): Promise<AskResult> {
  // First, so that an edit or a hidden product counts from the next question.
  const docs = await refreshPassages(db, ai, signal, forProducts);
  const vector = await ai.questionVector(question, signal);
  const nearest = await nearestPassages(db, vector, PASSAGES_PER_QUESTION, docs);
  const given = [
    ...await listTables(db, forProducts),
    ...nearest.map(({ kind, slug, title, text }) => {
      const category = docs.find((doc) => doc.kind === kind && doc.slug === slug)?.category ?? null;
      return { source: { kind: KINDS[kind], category, slug, title }, text };
    }),
  ];
  const { answer, sources: positions } = await ai.answer(
    question, given.map(({ source, text }) => ({ title: source.title, text })), signal,
  );
  if (answer === null) return without('UNKNOWN');

  const sources = new Map<string, AskSource>(); // each product or guide once
  for (const position of positions) {
    const source = given[position]?.source;
    if (source) sources.set(`${source.kind} ${source.category} ${source.slug}`, source);
  }
  return { status: 'ANSWERED', answer, sources: [...sources.values()], problems: [] };
}

/** Answers one question from start to end. The question must never be logged or stored. */
export const createAsk = (db: Db, ai: AiClient | undefined, deadlineMs = DEADLINE_MS) =>
  async (visitor: string, asked: string, forProducts = false): Promise<AskResult> => {
    const parsed = askInput.safeParse({ question: asked });
    if (!parsed.success) return without('REFUSED', ...problemsIn(parsed.error));
    if (!ai) return without('UNAVAILABLE');
    const use = await takeUse(db, visitor);
    if ('problem' in use) return without('REFUSED', use.problem);

    const signal = AbortSignal.timeout(deadlineMs);
    let awake = false;
    try {
      await ai.wake(signal);
      awake = true;
      return await findAnswer(db, ai, parsed.data.question, forProducts, signal);
    } catch (error) {
      if (!(error instanceof AiError)) throw error; // the API itself failed: answer 503
      console.warn('Answering a question failed:', error.message);
      if (!awake) await returnUse(db, use.id); // nothing was spent
      // Out of time usually means that waking took most of it, so another try is worth it.
      return without(!awake || signal.aborted ? 'WAKING' : 'UNAVAILABLE');
    }
  };
