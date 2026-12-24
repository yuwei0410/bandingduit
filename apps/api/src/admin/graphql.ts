import { requireReader, type Viewer } from '../auth';
import type { Db } from '../db/client';
import { listBanks, selectCards, selectGuides } from '../repo';

export const adminTypeDefs = /* GraphQL */ `
  enum Role {
    OWNER
    DEMO
    NONE
  }

  type Viewer {
    role: Role!
    login: String
  }

  type AdminCard {
    card: Card!
    visible: Boolean!
  }

  type AdminGuide {
    guide: Guide!
    visible: Boolean!
  }

  extend type Query {
    viewer: Viewer!
    banks: [Bank!]!
    adminCards: [AdminCard!]!
    adminCard(slug: String!): AdminCard
    adminGuides: [AdminGuide!]!
    adminGuide(slug: String!): AdminGuide
  }
`;

interface Context { viewer: Viewer }

/** Wraps an admin question so that it is only answered for the owner and the demo account. */
const forReaders =
  <Args, Result>(answer: (args: Args) => Result) =>
  (_: unknown, args: Args, { viewer }: Context): Result => {
    requireReader(viewer);
    return answer(args);
  };

type BySlug = { slug: string };

export const adminResolvers = (db: Db) => ({
  Query: {
    viewer: (_: unknown, _args: unknown, { viewer }: Context) => viewer,
    banks: forReaders(() => listBanks(db)),
    adminCards: forReaders(() => selectCards(db, { hiddenToo: true })),
    adminCard: forReaders(async ({ slug }: BySlug) =>
      (await selectCards(db, { slug, hiddenToo: true }))[0]),
    adminGuides: forReaders(() => selectGuides(db, { hiddenToo: true })),
    adminGuide: forReaders(async ({ slug }: BySlug) =>
      (await selectGuides(db, { slug, hiddenToo: true }))[0]),
  },
});
