import { z } from 'zod';
import { benefits, heading, text } from '../admin/input';

const MALAYSIA = 8 * 60 * 60 * 1000; // ahead of UTC, all year
const today = () => new Date(Date.now() + MALAYSIA).toISOString().slice(0, 10);

function isDay(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const productInput = z.object({
  provider: text(60),
  name: heading(60),
  summary: text(200),
  benefits,
  details: z.record(z.string(), z.string(), 'Please fill in the details as text.'),
  sourceName: text(120),
  sourceUrl: text(500).refine(
    (value) => /^https:\/\//i.test(value) && URL.canParse(value),
    'Enter a link that starts with https://.',
  ),
  asOf: z.string().trim().refine(
    (value) => isDay(value) && value >= '2000' && value <= today(),
    'Enter a date that is not in the future.',
  ),
  visible: z.boolean(),
});
