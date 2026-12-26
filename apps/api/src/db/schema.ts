import type { Details } from '@bandingduit/catalogue';
import {
  boolean, date, integer, jsonb, pgTable, serial, text, timestamp, unique, uuid, vector,
} from 'drizzle-orm/pg-core';

/** Products of every category. What the details hold is described in packages/catalogue. */
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(),
  slug: text('slug').notNull().unique(), // across all categories
  provider: text('provider').notNull(),
  name: text('name').notNull(),
  summary: text('summary').notNull(),
  benefits: text('benefits').array().notNull(),
  details: jsonb('details').$type<Details>().notNull(),
  sourceName: text('source_name').notNull(),
  sourceUrl: text('source_url').notNull(),
  asOf: date('as_of', { mode: 'string' }).notNull(), // the day its figures were collected
  visible: boolean('visible').notNull().default(true),
});

export const guides = pgTable('guides', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  body: text('body').notNull(),
  visible: boolean('visible').notNull().default(true),
});

export const callbackRequests = pgTable('callback_requests', {
  id: uuid('id').primaryKey(), // chosen by the browser, so that sending twice saves once
  name: text('name').notNull(),
  phone: text('phone').notNull(), // digits only, such as 0123456789
  email: text('email').notNull(),
  productId: integer('product_id').notNull().references(() => products.id),
  attempt: integer('attempt').notNull(), // which press of Send these details came from
  visitor: text('visitor').notNull(), // a keyed hash, never the internet address
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  announcedAt: timestamp('announced_at', { withTimezone: true }), // empty until Discord has it
});

/** Who looked at the full phone and email of a request. Outlives the request on purpose. */
export const contactReveals = pgTable('contact_reveals', {
  id: serial('id').primaryKey(),
  requestId: uuid('request_id').notNull(),
  login: text('login').notNull(),
  revealedAt: timestamp('revealed_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Products and guides cut into passages for the Ask box, each with a vector to search by. There is no
 * vector index on purpose: with so few rows a full search is exact and instant.
 */
export const passages = pgTable('passages', {
  id: serial('id').primaryKey(),
  kind: text('kind', { enum: ['product', 'guide'] }).notNull(),
  slug: text('slug').notNull(),
  position: integer('position').notNull(),
  hash: text('hash').notNull(), // of the whole document, to notice changes
  title: text('title').notNull(),
  text: text('text').notNull(),
  embedding: vector('embedding', { dimensions: 768 }).notNull(),
}, (table) => [unique().on(table.kind, table.slug, table.position)]);

/** Counts questions for the limits. The question itself is never stored. */
export const askUses = pgTable('ask_uses', {
  id: uuid('id').primaryKey().defaultRandom(),
  visitor: text('visitor').notNull(), // a keyed hash, never the internet address
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
