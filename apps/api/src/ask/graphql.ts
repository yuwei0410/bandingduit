import { requireVisitor } from '../auth';
import type { Db } from '../db/client';
import type { Context } from '../graphql';
import { createAsk } from './ask';
import type { AiClient } from './client';

export const askTypeDefs = /* GraphQL */ `
  enum AskStatus {
    ANSWERED
    "The site's cards and guides do not hold the answer."
    UNKNOWN
    "See problems: the question was not accepted, or a limit was reached."
    REFUSED
    "The AI service was asleep and needs a little longer. This did not count as a question."
    WAKING
    UNAVAILABLE
  }

  enum AskSourceKind {
    CARD
    GUIDE
    CARD_LIST
  }

  type AskSource {
    kind: AskSourceKind!
    "Null for the list of all cards."
    slug: String
    title: String!
  }

  type AskResult {
    status: AskStatus!
    answer: String
    sources: [AskSource!]!
    problems: [Problem!]!
  }

  extend type Mutation {
    "Answers from the site's cards and guides only. It counts against a limit, so send it once."
    ask(question: String!): AskResult!
  }
`;

export const askResolvers = (db: Db, ai?: AiClient) => {
  const ask = createAsk(db, ai);
  return {
    Mutation: {
      ask: (_: unknown, { question }: { question: string }, { visitor }: Context) => {
        requireVisitor(visitor);
        return ask(visitor, question);
      },
    },
  };
};
