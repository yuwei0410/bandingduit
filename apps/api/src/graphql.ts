import { GraphQLError } from 'graphql';
import { createSchema, createYoga, maskError, type Plugin } from 'graphql-yoga';
import { adminResolvers, adminTypeDefs } from './admin/graphql';
import type { AiClient } from './ask/client';
import { askResolvers, askTypeDefs } from './ask/graphql';
import { type AdminConfig, readViewer, readVisitor, type Viewer } from './auth';
import type { Announcer } from './callback/announce';
import { callbackResolvers, callbackTypeDefs } from './callback/graphql';
import type { Db } from './db/client';
import { limitSelections } from './limits';
import { productResolvers, productTypeDefs } from './products/graphql';
import { findCard, findGuide, listCards, listGuides } from './repo';

export interface Context { viewer: Viewer; visitor: string | null }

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

const queryLimits: Plugin = {
  onValidate: ({ addValidationRule }) => addValidationRule(limitSelections),
};

// Errors thrown by resolvers are logged on the server and reach callers only as "Unexpected error."
// They answer 503 because the website caches 200 responses and must not keep a failure.
const hideError: typeof maskError = (error, message, isDev) => {
  const masked = maskError(error, message, isDev) as GraphQLError;
  if (masked === error) return masked; // a mistake in the question, not a server failure
  return new GraphQLError(masked.message, {
    path: masked.path,
    extensions: { code: 'INTERNAL_SERVER_ERROR', http: { status: 503 } },
  });
};

export const createApi = (db: Db, admin?: AdminConfig, announcer?: Announcer, ai?: AiClient) =>
  createYoga<object, Context>({
    graphqlEndpoint: '/graphql',
    cors: false, // only the website's server and the query explorer call this
    maskedErrors: { maskError: hideError },
    plugins: [queryLimits],
    context: async ({ request }) => {
      const authorization = request.headers.get('authorization');
      return {
        viewer: await readViewer(authorization, admin),
        visitor: await readVisitor(authorization, admin),
      };
    },
    schema: createSchema<Context>({
      typeDefs: [typeDefs, productTypeDefs, adminTypeDefs, callbackTypeDefs, askTypeDefs],
      resolvers: [productResolvers(db), adminResolvers(db), callbackResolvers(db, announcer), askResolvers(db, ai), {
        Query: {
          cards: () => listCards(db),
          card: (_: unknown, { slug }: { slug: string }) => findCard(db, slug),
          guides: () => listGuides(db),
          guide: (_: unknown, { slug }: { slug: string }) => findGuide(db, slug),
        },
      }],
    }),
  });
