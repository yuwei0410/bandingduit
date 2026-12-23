import { createSchema, createYoga } from 'graphql-yoga';
import type { Db } from './db/client';
import { findCard, findGuide, listCards, listGuides } from './repo';

const typeDefs = /* GraphQL */ `
  type Bank {
    slug: String!
    name: String!
  }

  type Card {
    slug: String!
    name: String!
    bank: Bank!
    annualFeeRm: Int!
    cashbackPercent: Float!
    hasTravelPerks: Boolean!
    minAnnualIncomeRm: Int!
    interestRatePercent: Float!
    summary: String!
    perks: [String!]!
  }

  type Guide {
    slug: String!
    title: String!
    summary: String!
    body: String!
  }

  type Query {
    cards: [Card!]!
    card(slug: String!): Card
    guides: [Guide!]!
    guide(slug: String!): Guide
  }
`;

// Errors thrown by resolvers are logged on the server and reach callers only as "Unexpected error."
export const createApi = (db: Db) =>
  createYoga({
    graphqlEndpoint: '/graphql',
    schema: createSchema({
      typeDefs,
      resolvers: {
        Query: {
          cards: () => listCards(db),
          card: (_: unknown, { slug }: { slug: string }) => findCard(db, slug),
          guides: () => listGuides(db),
          guide: (_: unknown, { slug }: { slug: string }) => findGuide(db, slug),
        },
      },
    }),
  });
