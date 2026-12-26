import { requireOwner, requireReader, type Viewer } from '../auth';
import type { Db } from '../db/client';
import { selectGuides } from '../repo';
import { saveGuide } from './repo';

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

  type AdminGuide {
    guide: Guide!
    visible: Boolean!
  }

  extend type Query {
    viewer: Viewer!
    adminGuides: [AdminGuide!]!
    adminGuide(slug: String!): AdminGuide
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
    adminGuides: forReaders(() => selectGuides(db, { hiddenToo: true })),
    adminGuide: forReaders(async ({ slug }: BySlug) =>
      (await selectGuides(db, { slug, hiddenToo: true }))[0]),
  },
  Mutation: {
    createGuide: forOwner(({ input }: WithInput) => saveGuide(db, null, input)),
    updateGuide: forOwner(({ slug, input }: BySlug & WithInput) => saveGuide(db, slug, input)),
  },
});
