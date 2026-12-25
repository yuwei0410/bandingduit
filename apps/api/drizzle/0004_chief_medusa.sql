CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"slug" text NOT NULL,
	"provider" text NOT NULL,
	"name" text NOT NULL,
	"summary" text NOT NULL,
	"benefits" text[] NOT NULL,
	"details" jsonb NOT NULL,
	"source_name" text NOT NULL,
	"source_url" text NOT NULL,
	"as_of" date NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	CONSTRAINT "products_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "callback_requests" ALTER COLUMN "card_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "callback_requests" ADD COLUMN "product_id" integer;--> statement-breakpoint
ALTER TABLE "callback_requests" ADD CONSTRAINT "callback_requests_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- The made-up cards move along, hidden, so that earlier callback requests keep the name of theirs.
INSERT INTO "products" ("category", "slug", "provider", "name", "summary", "benefits", "details", "source_name", "source_url", "as_of", "visible")
SELECT 'cards', c."slug", b."name", c."name", c."summary", c."perks", jsonb_build_object(
	'annualFee', c."annual_fee_rm" * 100, 'cashback', c."cashback_bps", 'cashbackOn', NULL,
	'travelPerks', c."has_travel_perks", 'minIncome', c."min_annual_income_rm" * 100, 'interest', c."interest_rate_bps"),
	'Made up for the first version of this demo', 'https://bandingduit.vercel.app', '2026-12-24', false
FROM "cards" c JOIN "banks" b ON b."id" = c."bank_id"
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
UPDATE "callback_requests" r SET "product_id" = p."id"
FROM "cards" c JOIN "products" p ON p."slug" = c."slug" WHERE c."id" = r."card_id";
--> statement-breakpoint
-- Real products arrive, so this guide may no longer call the site's figures made up. An edited one is left alone.
UPDATE "guides" SET "body" = replace("body",
	'The figures on this site are made up for demonstration. For a real card, read the product disclosure sheet from the bank.',
	'The amounts in this guide are examples. For any card, read the product disclosure sheet from the bank.')
WHERE "slug" = 'how-credit-card-interest-works'
	AND "body" LIKE '%The figures on this site are made up for demonstration. For a real card, read the product disclosure sheet from the bank.';
