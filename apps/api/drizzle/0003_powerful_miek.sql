CREATE TABLE "ask_uses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passages" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"slug" text NOT NULL,
	"position" integer NOT NULL,
	"hash" text NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"embedding" vector(768) NOT NULL,
	CONSTRAINT "passages_kind_slug_position_unique" UNIQUE("kind","slug","position")
);
