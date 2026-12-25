import type { StoredRequest } from './repo';

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

/** All that the demo admin ever sees. Made up, and never mixed with what visitors sent. */
export const sampleRequests = (): StoredRequest[] => [
  {
    id: '00000000-0000-4000-8000-000000000001', name: 'Aisyah Demo', phone: '0120000101',
    email: 'aisyah@example.com', productName: 'Maybank 2 Gold', createdAt: daysAgo(1),
    announcedAt: null, reveals: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000002', name: 'Wei Ming Demo', phone: '01100000202',
    email: 'weiming@example.com', productName: 'PB Quantum Visa', createdAt: daysAgo(3),
    announcedAt: daysAgo(3), reveals: [{ login: 'demo-owner', revealedAt: daysAgo(2) }],
  },
  {
    id: '00000000-0000-4000-8000-000000000003', name: 'Kavitha Demo', phone: '0130000303',
    email: 'kavitha@example.com', productName: 'CIMB Travel Platinum', createdAt: daysAgo(8),
    announcedAt: daysAgo(8), reveals: [],
  },
];
