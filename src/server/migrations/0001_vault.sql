CREATE TABLE "vault" (
	"userId" text PRIMARY KEY NOT NULL,
	"version" uuid DEFAULT gen_random_uuid() NOT NULL,
	"keys" text NOT NULL,
	"data" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vault" ADD CONSTRAINT "vault_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;