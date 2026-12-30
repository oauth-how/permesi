-- Store the lesson's credential-free observations with the lab session.
ALTER TABLE "session" ADD COLUMN "flowTrace" text;
