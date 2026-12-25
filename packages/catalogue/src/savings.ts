import type { Category } from './types';

export const savings: Category = {
  slug: 'savings',
  name: 'Savings accounts',
  one: 'account',
  many: 'accounts',
  details: [
    {
      key: 'basicRate', label: 'Basic rate a year', kind: 'rate', inList: true,
      hint: 'Interest, or profit for a Shariah account',
    },
    {
      key: 'highestRate', label: 'Highest rate a year, withdraw any time', kind: 'rate', upTo: true,
      hint: 'On money that can be taken out at any time', inList: true,
    },
    // In the list too: "Up to 4%" alone would mislead.
    {
      key: 'highestRateOn', label: 'Conditions for the highest rate', kind: 'text', inList: true,
      applies: ({ basicRate, highestRate }) => typeof basicRate !== 'number' || basicRate !== highestRate,
    },
    { key: 'minToOpen', label: 'Minimum to open', kind: 'money', zero: 'No minimum', inList: true },
    { key: 'shariah', label: 'Shariah-compliant', kind: 'yesNo', inList: true },
    { key: 'pidm', label: 'Protected by PIDM', kind: 'yesNo', inList: true },
  ],
  filters: [
    { key: 'canPutIn', label: 'Money you have to open it (RM)', detail: 'minToOpen', kind: 'atMostTyped' },
    { key: 'shariahOnly', label: 'Shariah-compliant', detail: 'shariah', kind: 'yes' },
  ],
  orderForAi: 'highestRate',
};
