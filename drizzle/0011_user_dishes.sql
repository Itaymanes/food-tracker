CREATE TABLE "user_dishes" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name_key" text NOT NULL,
	"name" text NOT NULL,
	"ingredients" jsonb NOT NULL,
	"times_eaten" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_dishes" ADD CONSTRAINT "user_dishes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_dishes_user_name_idx" ON "user_dishes" USING btree ("user_id","name_key");