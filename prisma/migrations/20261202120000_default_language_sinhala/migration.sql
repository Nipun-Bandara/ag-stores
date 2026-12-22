-- New accounts default to Sinhala. Existing users keep the language they have.
ALTER TABLE "users" ALTER COLUMN "preferredLanguage" SET DEFAULT 'SI';
