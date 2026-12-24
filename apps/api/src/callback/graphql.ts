import { requireVisitor } from '../auth';
import type { Db } from '../db/client';
import type { Context } from '../graphql';
import { saveRequest } from './repo';

export const callbackTypeDefs = /* GraphQL */ `
  input CallbackInput {
    "Chosen by the browser. Sending the same one again corrects the request."
    id: ID!
    name: String!
    phone: String!
    email: String!
    cardSlug: String!
  }

  type CallbackResult {
    saved: Boolean!
    problems: [Problem!]!
  }

  extend type Mutation {
    requestCallback(input: CallbackInput!): CallbackResult!
  }
`;

export const callbackResolvers = (db: Db) => ({
  Mutation: {
    requestCallback: (_: unknown, { input }: { input: unknown }, { visitor }: Context) => {
      requireVisitor(visitor);
      return saveRequest(db, visitor, input);
    },
  },
});
