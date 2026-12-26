-- Removes what only the first website used. The drops cannot be undone. All of this runs in one
-- transaction (the Drizzle migrator's), so if any statement fails, nothing here happens.

-- Fail, changing nothing, rather than wait for ever for a lock that another transaction keeps.
SET LOCAL lock_timeout = '30s';
--> statement-breakpoint
-- The API before this one may still be running. Its requests wait, so that none slips in between
-- the statements below.
LOCK TABLE "callback_requests" IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
-- Cards added since the last copy move along too, hidden like the others.
INSERT INTO "products" ("category", "slug", "provider", "name", "summary", "benefits", "details", "source_name", "source_url", "as_of", "visible")
SELECT 'cards', c."slug", b."name", c."name", c."summary", c."perks", jsonb_build_object(
	'annualFee', c."annual_fee_rm" * 100, 'cashback', c."cashback_bps", 'cashbackOn', NULL,
	'travelPerks', c."has_travel_perks", 'minIncome', c."min_annual_income_rm" * 100, 'interest', c."interest_rate_bps"),
	'Made up for the first version of this demo', 'https://bandingduit.vercel.app', '2026-12-24', false
FROM "cards" c JOIN "banks" b ON b."id" = c."bank_id"
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
-- Every request with a card points at that card's product. This also corrects requests whose card
-- the old API changed without changing their product.
UPDATE "callback_requests" r SET "product_id" = p."id"
FROM "cards" c JOIN "products" p ON p."slug" = c."slug" WHERE c."id" = r."card_id";
--> statement-breakpoint
DELETE FROM "passages" WHERE "kind" = 'card';
--> statement-breakpoint
ALTER TABLE "callback_requests" ALTER COLUMN "product_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "callback_requests" DROP CONSTRAINT "callback_requests_card_id_cards_id_fk";
--> statement-breakpoint
ALTER TABLE "callback_requests" DROP COLUMN "card_id";--> statement-breakpoint
-- Without CASCADE, so that anything unexpected that still needs a table stops the migration.
DROP TABLE "cards";--> statement-breakpoint
DROP TABLE "banks";
