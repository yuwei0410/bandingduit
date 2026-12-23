CREATE TABLE "banks" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "banks_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "cards" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"bank_id" integer NOT NULL,
	"name" text NOT NULL,
	"annual_fee_rm" integer NOT NULL,
	"cashback_bps" integer NOT NULL,
	"has_travel_perks" boolean NOT NULL,
	"min_annual_income_rm" integer NOT NULL,
	"interest_rate_bps" integer NOT NULL,
	"summary" text NOT NULL,
	"perks" text[] NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	CONSTRAINT "cards_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "guides" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"body" text NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	CONSTRAINT "guides_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_bank_id_banks_id_fk" FOREIGN KEY ("bank_id") REFERENCES "public"."banks"("id") ON DELETE no action ON UPDATE no action;