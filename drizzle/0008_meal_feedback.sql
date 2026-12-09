CREATE TABLE "meal_feedback" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"meal_id" integer,
	"kind" text NOT NULL,
	"draft_id" text,
	"trace_id" text,
	"raw_text" text NOT NULL,
	"had_photo" boolean DEFAULT false NOT NULL,
	"draft" jsonb NOT NULL,
	"saved" jsonb NOT NULL,
	"changes" jsonb NOT NULL,
	"corrections" integer NOT NULL,
	"questions_asked" integer NOT NULL,
	"questions_answered" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meal_feedback" ADD CONSTRAINT "meal_feedback_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_feedback" ADD CONSTRAINT "meal_feedback_meal_id_meals_id_fk" FOREIGN KEY ("meal_id") REFERENCES "public"."meals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meal_feedback_user_time_idx" ON "meal_feedback" USING btree ("user_id","created_at");