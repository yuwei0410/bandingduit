import { requireOwner, requireReader, type Viewer } from '../auth';
import type { Db } from '../db/client';
import { listBanks, selectCards, selectGuides } from '../repo';
import { saveCard, saveGuide } from './repo';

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

  # Amounts are Float so that a mistake such as 1.5 is explained instead of refused outright.
  input CardInput {
    name: String!
    bankSlug: String!
    annualFeeRm: Float!
    cashbackPercent: Float!
    hasTravelPerks: Boolean!
    minAnnualIncomeRm: Float!
    interestRatePercent: Float!
    summary: String!
    perks: [String!]!
    visible: Boolean!
  }

  input GuideInput {
    title: String!
    summary: String!
    body: String!
    visible: Boolean!
  }

  type Problem {
    field: String!
    message: String!
  }

  "Either the slug of what was saved, or the reasons why nothing was."
  type SaveResult {
    slug: String
    problems: [Problem!]!
  }

  type Mutation {
    createCard(input: CardInput!): SaveResult!
    updateCard(slug: String!, input: CardInput!): SaveResult!
    createGuide(input: GuideInput!): SaveResult!
    updateGuide(slug: String!, input: GuideInput!): SaveResult!
  }
`;

interface Context { viewer: Viewer }

/** Wraps an admin question so that it is only answered for the owner and the demo account. */
export const forReaders =
  <Args, Result>(answer: (args: Args) => Result) =>
  (_: unknown, args: Args, { viewer }: Context): Result => {
    requireReader(viewer);
    return answer(args);
  };

/** The same for changes, which only the owner may make. */
export const forOwner =
  <Args, Result>(change: (args: Args) => Result) =>
  (_: unknown, args: Args, { viewer }: Context): Result => {
    requireOwner(viewer);
    return change(args);
  };

type BySlug = { slug: string };
type WithInput = { input: unknown };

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
  Mutation: {
    createCard: forOwner(({ input }: WithInput) => saveCard(db, null, input)),
    updateCard: forOwner(({ slug, input }: BySlug & WithInput) => saveCard(db, slug, input)),
    createGuide: forOwner(({ input }: WithInput) => saveGuide(db, null, input)),
    updateGuide: forOwner(({ slug, input }: BySlug & WithInput) => saveGuide(db, slug, input)),
  },
});
