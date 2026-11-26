ALTER TABLE "domain_registry" ALTER COLUMN "schema_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "domain_registry" ADD COLUMN "kind" text DEFAULT 'domain' NOT NULL;--> statement-breakpoint
ALTER TABLE "domain_registry" ADD COLUMN "embed_url" text;