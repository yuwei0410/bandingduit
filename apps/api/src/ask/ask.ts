import { z } from 'zod';
import { type Problem, problemsIn, text } from '../admin/input';
import type { Db } from '../db/client';
import { listCards } from '../repo';
import { type AiClient, AiError } from './client';
import { cardTable } from './documents';
import { nearestPassages, refreshPassages } from './passages';
import { returnUse, takeUse } from './uses';

const DEADLINE_MS = 80_000; // the website waits 90 seconds
const PASSAGES_PER_QUESTION = 6; // the AI service takes 8, the card table included

export interface AskSource {
  kind: 'CARD' | 'GUIDE' | 'CARD_LIST';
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

async function findAnswer(
  db: Db,
  ai: AiClient,
  question: string,
  signal: AbortSignal,
): Promise<AskResult> {
  // First, so that an edit or a hidden card counts from the next question.
  const docs = await refreshPassages(db, ai, signal);
  const vector = await ai.questionVector(question, signal);
  const nearest = await nearestPassages(db, vector, PASSAGES_PER_QUESTION, docs);
  const table = { title: 'All cards', text: cardTable(await listCards(db)) };
  const given = [table, ...nearest.map(({ title, text }) => ({ title, text }))];
  const { answer, sources: positions } = await ai.answer(question, given, signal);
  if (answer === null) return without('UNKNOWN');

  const sources = new Map<string, AskSource>(); // each card or guide once
  for (const position of positions) {
    const passage = nearest[position - 1];
    if (position === 0) {
      sources.set('', { kind: 'CARD_LIST', slug: null, title: table.title });
    } else if (passage) {
      const { kind, slug, title } = passage;
      sources.set(`${kind} ${slug}`, { kind: kind === 'card' ? 'CARD' : 'GUIDE', slug, title });
    }
  }
  return { status: 'ANSWERED', answer, sources: [...sources.values()], problems: [] };
}

/** Answers one question from start to end. The question must never be logged or stored. */
export const createAsk = (db: Db, ai: AiClient | undefined, deadlineMs = DEADLINE_MS) =>
  async (visitor: string, asked: string): Promise<AskResult> => {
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
      return await findAnswer(db, ai, parsed.data.question, signal);
    } catch (error) {
      if (!(error instanceof AiError)) throw error; // the API itself failed: answer 503
      console.warn('Answering a question failed:', error.message);
      if (!awake) await returnUse(db, use.id); // nothing was spent
      // Out of time usually means that waking took most of it, so another try is worth it.
      return without(!awake || signal.aborted ? 'WAKING' : 'UNAVAILABLE');
    }
  };
