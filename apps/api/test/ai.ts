import type { AiClient } from '../src/ask/client';
import type { Doc } from '../src/ask/documents';

/** Counts words, so texts that share words are close. */
export function vectorOf(text: string): number[] {
  const vector = new Array<number>(768).fill(0);
  for (const word of text.toLowerCase().match(/\w+/g) ?? []) {
    let hash = 7;
    for (const letter of word) hash = (hash * 31 + letter.charCodeAt(0)) % 768;
    vector[hash]++;
  }
  return vector;
}

type Asked = { question: string; passages: { title: string; text: string }[] };

/** Stands in for the AI service and remembers what it was asked. */
export class FakeAi implements AiClient {
  indexed: Doc[][] = [];
  asked: Asked[] = [];
  healthUrl = 'https://ai.test/health';
  wake: AiClient['wake'] = async () => {};
  /** Runs before each group is indexed, and may fail. */
  beforeIndexing: () => Promise<void> | void = () => {};
  reply: (asked: Asked) => Promise<{ answer: string | null; sources: number[] }> =
    async () => ({ answer: 'An answer.', sources: [0] });

  async passages(docs: Doc[]) {
    await this.beforeIndexing();
    this.indexed.push(docs);
    return docs.map(({ title, text }) =>
      text.split('\n\n').map((part) => ({ text: part, vector: vectorOf(`${title} ${part}`) })));
  }
  questionVector = async (question: string) => vectorOf(question);
  answer(question: string, passages: Asked['passages']) {
    this.asked.push({ question, passages });
    return this.reply({ question, passages });
  }
}
