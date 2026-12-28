-- Permesi 0.7.0 started with new accounts and clients, so earlier lab users can never return.
DELETE FROM "session";
DELETE FROM "account";
DELETE FROM "verification";
DELETE FROM "user";

-- The email a provider shared is an attribute. "user"."email" holds a key made from the provider and subject.
ALTER TABLE "user" ADD COLUMN "contactEmail" text;
ALTER TABLE "user" ADD COLUMN "contactEmailVerified" integer;

-- Replaces lab_registration, which the previous deployment may still write to while this one goes live.
CREATE TABLE permesi_registration (
  id INTEGER PRIMARY KEY CHECK (id = 1), issuer TEXT NOT NULL, clientId TEXT NOT NULL
);
