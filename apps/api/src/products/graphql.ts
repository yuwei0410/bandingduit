import { categoryBySlug } from '@bandingduit/catalogue';
import { GraphQLError, GraphQLScalarType } from 'graphql';
import type { Db } from '../db/client';
import { findProduct, listProducts } from './repo';

export const productTypeDefs = /* GraphQL */ `
  "What a category compares, by key: money in sen, rates in basis points, null when not known."
  scalar Details

  type Product {
    category: String!
    slug: String!
    provider: String!
    name: String!
    summary: String!
    benefits: [String!]!
    details: Details!
    sourceName: String!
    sourceUrl: String!
    "The day the figures were collected, such as 2026-12-25."
    asOf: String!
  }

  extend type Query {
    products(category: String!): [Product!]!
    product(category: String!, slug: String!): Product
  }
`;

/** An empty list with status 200 would stay on the website, so an unknown category is an error. */
function check(category: string): string {
  if (categoryBySlug(category)) return category;
  throw new GraphQLError('There is no such category.', {
    extensions: { code: 'BAD_USER_INPUT', http: { status: 400 } },
  });
}

export const productResolvers = (db: Db) => ({
  Details: new GraphQLScalarType({ name: 'Details' }),
  Query: {
    products: (_: unknown, { category }: { category: string }) => listProducts(db, check(category)),
    product: (_: unknown, { category, slug }: { category: string; slug: string }) =>
      findProduct(db, check(category), slug),
  },
});
