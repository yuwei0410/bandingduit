import {
  boolean, integer, pgTable, serial, text, timestamp, unique, uuid, vector,
} from 'drizzle-orm/pg-core';

export const banks = pgTable('banks', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
});

export const cards = pgTable('cards', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  bankId: integer('bank_id').notNull().references(() => banks.id),
  name: text('name').notNull(),
  annualFeeRm: integer('annual_fee_rm').notNull(),
  // Rates are stored in basis points (100 = 1%) to avoid rounding errors.
  cashbackBps: integer('cashback_bps').notNull(),
  hasTravelPerks: boolean('has_travel_perks').notNull(),
  minAnnualIncomeRm: integer('min_annual_income_rm').notNull(),
  interestRateBps: integer('interest_rate_bps').notNull(),
  summary: text('summary').notNull(),
  perks: text('perks').array().notNull(),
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
  cardId: integer('card_id').notNull().references(() => cards.id),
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
 * Cards and guides cut into passages for the Ask box, each with a vector to search by. There is no
 * vector index on purpose: with so few rows a full search is exact and instant.
 */
export const passages = pgTable('passages', {
  id: serial('id').primaryKey(),
  kind: text('kind', { enum: ['card', 'guide'] }).notNull(),
  slug: text('slug').notNull(),
  position: integer('position').notNull(),
  hash: text('hash').notNull(), // of the whole card or guide, to notice changes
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
