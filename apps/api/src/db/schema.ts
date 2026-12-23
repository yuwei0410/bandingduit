import { boolean, integer, pgTable, serial, text } from 'drizzle-orm/pg-core';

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
