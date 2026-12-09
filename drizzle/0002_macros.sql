ALTER TABLE "meal_items" ADD COLUMN "protein_g" real;--> statement-breakpoint
ALTER TABLE "meal_items" ADD COLUMN "carbs_g" real;--> statement-breakpoint
ALTER TABLE "meal_items" ADD COLUMN "fat_g" real;--> statement-breakpoint
ALTER TABLE "meal_items" ADD COLUMN "food_refs" jsonb;--> statement-breakpoint
ALTER TABLE "meals" ADD COLUMN "total_protein" real;--> statement-breakpoint
ALTER TABLE "meals" ADD COLUMN "total_carbs" real;--> statement-breakpoint
ALTER TABLE "meals" ADD COLUMN "total_fat" real;