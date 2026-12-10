ALTER TABLE "trucks" ADD COLUMN IF NOT EXISTS "monthly_breakeven" numeric(12, 2) DEFAULT '0.00';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trip_expenses_booking_id_idx" ON "tripExpenses" USING btree ("bookingId");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pms_logs_plate_date_idx" ON "pms_logs" USING btree ("plate_number","pms_date");