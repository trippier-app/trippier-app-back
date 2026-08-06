-- Idempotent data moves that must happen before `prisma db push`.
--
-- The project has no migration files: the schema is pushed as-is on boot. That
-- works for additive changes, but a push that drops a column refuses to run
-- without --accept-data-loss, and standing that flag up in production would
-- arm every later accident. So each destructive change is carried out here,
-- explicitly, and the push that follows finds nothing left to lose.
--
-- Every block re-checks the state it expects, so running this against an
-- already-migrated database is a no-op.

-- Map.isPublic + Map.isVisible -> Map.visibility (MapVisibility)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Map' AND column_name = 'isPublic'
  ) THEN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'MapVisibility') THEN
      CREATE TYPE "MapVisibility" AS ENUM ('PUBLIC', 'FRIENDS', 'SELECTED', 'PRIVATE');
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'Map' AND column_name = 'visibility'
    ) THEN
      ALTER TABLE "Map" ADD COLUMN "visibility" "MapVisibility" NOT NULL DEFAULT 'PRIVATE';
    END IF;

    UPDATE "Map"
    SET "visibility" = CASE
      WHEN "isPublic" AND "isVisible" THEN 'PUBLIC'::"MapVisibility"
      ELSE 'PRIVATE'::"MapVisibility"
    END;

    ALTER TABLE "Map" DROP COLUMN "isPublic";
    ALTER TABLE "Map" DROP COLUMN "isVisible";
  END IF;
END $$;
