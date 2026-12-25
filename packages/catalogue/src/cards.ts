import type { Category } from './types';

export const cards: Category = {
  slug: 'cards',
  name: 'Credit cards',
  one: 'card',
  many: 'cards',
  details: [
    { key: 'annualFee', label: 'Annual fee', kind: 'money', zero: 'No fee', hint: '0 for no fee', inList: true },
    { key: 'cashback', label: 'Cashback', kind: 'rate', zero: 'None', upTo: true, hint: 'The highest rate. 0 for none', inList: true },
    {
      key: 'cashbackOn', label: 'What earns the highest cashback', kind: 'text', inList: false,
      applies: ({ cashback }) => cashback !== 0,
    },
    { key: 'travelPerks', label: 'Travel perks', kind: 'yesNo', inList: false },
    { key: 'minIncome', label: 'Minimum yearly income', kind: 'money', inList: true },
    { key: 'interest', label: 'Interest a year', kind: 'rate', upTo: true, hint: 'The highest rate for purchases', inList: true },
  ],
  filters: [
    { key: 'maxFee', label: 'Max annual fee (RM)', detail: 'annualFee', kind: 'atMostTyped' },
    { key: 'income', label: 'Your yearly income (RM)', detail: 'minIncome', kind: 'atMostTyped' },
    { key: 'cashbackOnly', label: 'Cashback only', detail: 'cashback', kind: 'aboveZero' },
    { key: 'travelOnly', label: 'Travel perks', detail: 'travelPerks', kind: 'yes' },
  ],
  orderForAi: 'minIncome',
};
