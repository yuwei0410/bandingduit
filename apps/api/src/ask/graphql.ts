import { requireVisitor } from '../auth';
import type { Db } from '../db/client';
import type { Context } from '../graphql';
import { createAsk } from './ask';
import type { AiClient } from './client';

export const askTypeDefs = /* GraphQL */ `
  enum AskStatus {
    ANSWERED
    "The site does not hold the answer."
    UNKNOWN
    "See problems: the question was not accepted, or a limit was reached."
    REFUSED
    "The AI service was asleep and needs a little longer. Asking again soon should work."
    WAKING
    UNAVAILABLE
  }

  enum AskSourceKind {
    PRODUCT
    PRODUCT_LIST
    GUIDE
  }

  type AskSource {
    kind: AskSourceKind!
    "Only for products and lists of products."
    category: String
    "Null for a list."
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
    """
    Answers from this site only. It counts against a limit, so send it once.
    products changes nothing: it is accepted because the website sends it.
    """
    ask(question: String!, products: Boolean): AskResult!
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
