CREATE TABLE "dhanda_players" (
	"id" text PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"player_slot" integer NOT NULL,
	"name" text NOT NULL,
	"player_token" text NOT NULL,
	"token_design" text NOT NULL,
	"color" text NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dhanda_rooms" (
	"id" text PRIMARY KEY NOT NULL,
	"room_code" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"mode" text DEFAULT 'classic' NOT NULL,
	"host_token" text NOT NULL,
	"state" jsonb,
	"winner_slot" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "dhanda_rooms_room_code_unique" UNIQUE("room_code")
);
