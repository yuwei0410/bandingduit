import { type Category, categoryBySlug } from '@bandingduit/catalogue';
import { GraphQLError, GraphQLScalarType } from 'graphql';
import { forOwner, forReaders } from '../admin/graphql';
import type { Db } from '../db/client';
import { addProduct, changeProduct, findProduct, listProducts, selectProducts } from './repo';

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

  type AdminProduct {
    product: Product!
    visible: Boolean!
  }

  extend type Query {
    products(category: String!): [Product!]!
    product(category: String!, slug: String!): Product
    adminProducts: [AdminProduct!]!
    adminProduct(slug: String!): AdminProduct
  }

  input ProductInput {
    provider: String!
    name: String!
    summary: String!
    benefits: [String!]!
    "Each detail as typed, such as RM 1,200. Empty when not known."
    details: Details!
    sourceName: String!
    sourceUrl: String!
    asOf: String!
    visible: Boolean!
  }

  extend type Mutation {
    createProduct(category: String!, input: ProductInput!): SaveResult!
    updateProduct(slug: String!, input: ProductInput!): SaveResult!
  }
`;

/** An empty list with status 200 would stay on the website, so an unknown category is an error. */
function check(slug: string): Category {
  const category = categoryBySlug(slug);
  if (category) return category;
  throw new GraphQLError('There is no such category.', {
    extensions: { code: 'BAD_USER_INPUT', http: { status: 400 } },
  });
}

export const productResolvers = (db: Db) => ({
  Details: new GraphQLScalarType({ name: 'Details' }),
  Query: {
    products: (_: unknown, { category }: { category: string }) => listProducts(db, check(category).slug),
    product: (_: unknown, { category, slug }: { category: string; slug: string }) =>
      findProduct(db, check(category).slug, slug),
    adminProducts: forReaders(() => selectProducts(db, { hiddenToo: true })),
    adminProduct: forReaders(async ({ slug }: { slug: string }) =>
      (await selectProducts(db, { slug, hiddenToo: true }))[0]),
  },
  Mutation: {
    createProduct: forOwner(({ category, input }: { category: string; input: unknown }) =>
      addProduct(db, check(category), input)),
    updateProduct: forOwner(({ slug, input }: { slug: string; input: unknown }) =>
      changeProduct(db, slug, input)),
  },
});
