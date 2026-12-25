import { deleteOldUses } from '../ask/uses';
import { requireOwner, requireReader, requireVisitor } from '../auth';
import type { Db } from '../db/client';
import type { Context } from '../graphql';
import type { Announcer } from './announce';
import { maskEmail, maskPhone } from './mask';
import {
  deleteOldRequests, listRequests, revealContact, saveRequest, type StoredRequest,
} from './repo';
import { sampleRequests } from './samples';

export const callbackTypeDefs = /* GraphQL */ `
  type Reveal {
    login: String!
    at: String!
  }

  type CallbackRequest {
    id: ID!
    name: String!
    maskedPhone: String!
    maskedEmail: String!
    productName: String!
    "The same name, for the first version of the website."
    cardName: String!
    createdAt: String!
    "Whether Discord has been told."
    announced: Boolean!
    reveals: [Reveal!]!
  }

  type Contact {
    phone: String!
    email: String!
  }

  extend type Query {
    "The newest 100 of the last 30 days. The demo account gets made-up samples."
    callbackRequests: [CallbackRequest!]!
  }

  input CallbackInput {
    "Chosen by the browser. Sending the same one again corrects the request."
    id: ID!
    "Counts the presses of Send, so that a late older copy cannot undo a correction."
    attempt: Int!
    name: String!
    phone: String!
    email: String!
    productSlug: String
    "Only the first version of the website sends this."
    cardSlug: String
  }

  type CallbackResult {
    saved: Boolean!
    problems: [Problem!]!
  }

  extend type Mutation {
    requestCallback(input: CallbackInput!): CallbackResult!
    "The full details of one request. Every use is recorded."
    revealContact(id: ID!): Contact
    "Deletes what is too old to keep and sends waiting messages. The website asks for this once a day."
    upkeep: Boolean!
  }
`;

/** The only way a request leaves the API, apart from a recorded reveal. */
const masked = (request: StoredRequest) => ({
  id: request.id,
  name: request.name,
  maskedPhone: maskPhone(request.phone),
  maskedEmail: maskEmail(request.email),
  productName: request.productName,
  cardName: request.productName,
  createdAt: request.createdAt.toISOString(),
  announced: request.announcedAt !== null,
  reveals: request.reveals.map(({ login, revealedAt }) => ({
    login, at: revealedAt.toISOString(),
  })),
});

export const callbackResolvers = (db: Db, announcer?: Announcer) => ({
  Query: {
    callbackRequests: async (_: unknown, _args: unknown, { viewer }: Context) => {
      requireReader(viewer);
      const requests = viewer.role === 'OWNER' ? await listRequests(db) : sampleRequests();
      return requests.map(masked);
    },
  },
  Mutation: {
    requestCallback: async (_: unknown, { input }: { input: unknown }, { visitor }: Context) => {
      requireVisitor(visitor);
      const result = await saveRequest(db, visitor, input);
      if (result.saved) void announcer?.run(); // the visitor does not wait for Discord
      return result;
    },
    revealContact: (_: unknown, { id }: { id: string }, { viewer }: Context) => {
      requireOwner(viewer);
      return revealContact(db, id, viewer.login ?? '');
    },
    upkeep: async (_: unknown, _args: unknown, { visitor }: Context) => {
      requireVisitor(visitor);
      await deleteOldRequests(db);
      await deleteOldUses(db);
      void announcer?.run();
      return true;
    },
  },
});
