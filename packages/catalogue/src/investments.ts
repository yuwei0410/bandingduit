import type { Category, Details } from './types';

// A provider of an unknown type may charge either kind of fee, so neither is ruled out.
const tradesShares = ({ type }: Details) => type !== 'Robo-advisor';
const managesMoney = ({ type }: Details) => type !== 'Trading app';

export const investments: Category = {
  slug: 'investments',
  name: 'Investments',
  one: 'provider',
  many: 'providers',
  details: [
    { key: 'type', label: 'Type', kind: 'choice', options: ['Trading app', 'Robo-advisor'], inList: true },
    { key: 'minToStart', label: 'Minimum to start', kind: 'money', zero: 'No minimum', inList: true },
    {
      key: 'malaysiaFee', label: 'Fee for Malaysian shares, before tax and exchange charges', kind: 'text',
      applies: tradesShares, inList: true,
    },
    {
      key: 'usFee', label: 'Fee for US shares, before tax and exchange charges', kind: 'text',
      applies: tradesShares, inList: true,
    },
    { key: 'managementFee', label: 'Yearly management fee', kind: 'text', applies: managesMoney, inList: true },
    { key: 'markets', label: 'Markets', kind: 'text', inList: false },
    { key: 'shariahManaged', label: 'Shariah portfolio managed for you', kind: 'yesNo', inList: true },
    { key: 'shariahOptions', label: 'Shariah options', kind: 'text', inList: false },
  ],
  filters: [
    { key: 'type', label: 'Type', detail: 'type', kind: 'oneOf' },
    { key: 'shariahManaged', label: 'Shariah portfolio managed for you', detail: 'shariahManaged', kind: 'yes' },
  ],
  orderForAi: 'minToStart',
};
