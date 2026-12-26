import type { Category } from './types';

// Every rate here is an effective rate: a flat rate is never stored or shown.
export const loans: Category = {
  slug: 'loans',
  name: 'Personal loans',
  one: 'loan',
  many: 'loans',
  details: [
    { key: 'rateFrom', label: 'Effective rate a year, from', kind: 'rate', inList: true },
    { key: 'rateTo', label: 'Effective rate a year, up to', kind: 'rate', inList: true },
    // Shown with the rates everywhere, because the lowest rate alone would mislead.
    { key: 'rateOn', label: 'Conditions for these rates', kind: 'text', inList: true },
    { key: 'amountFrom', label: 'Smallest loan', kind: 'money', inList: false },
    { key: 'amountTo', label: 'Largest loan', kind: 'money', inList: true },
    { key: 'monthsFrom', label: 'Shortest repayment time', kind: 'months', inList: false },
    { key: 'monthsTo', label: 'Longest repayment time', kind: 'months', inList: true },
    { key: 'minIncome', label: 'Minimum yearly income', kind: 'money', inList: true },
    { key: 'shariah', label: 'Shariah-compliant', kind: 'yesNo', inList: true },
  ],
  filters: [
    { key: 'amount', label: 'Amount you want to borrow (RM)', detail: 'amountFrom', detailTo: 'amountTo', kind: 'within' },
    { key: 'years', label: 'Years to repay', detail: 'monthsFrom', detailTo: 'monthsTo', kind: 'within' },
    { key: 'income', label: 'Your yearly income (RM)', detail: 'minIncome', kind: 'atMostTyped' },
  ],
  orderForAi: 'rateFrom',
};
