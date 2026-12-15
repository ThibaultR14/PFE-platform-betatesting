-- CreateEnum
CREATE TYPE "TesterChannel" AS ENUM ('DISCORD', 'EMAIL');

-- AlterTable
ALTER TABLE "Tester" ADD COLUMN     "channel" "TesterChannel" NOT NULL DEFAULT 'DISCORD',
ALTER COLUMN "discordUserId" DROP NOT NULL;

-- Écrit à la main (Prisma ne décrit ni les index partiels ni les contraintes CHECK).
-- Une adresse par campagne pour les testeurs par email seulement : deux testeurs Discord peuvent
-- avoir donné la même adresse de secours.
CREATE UNIQUE INDEX "Tester_campaignId_email_channel_key" ON "Tester"("campaignId", "email") WHERE "channel" = 'EMAIL';

-- Chaque canal a de quoi joindre le testeur.
ALTER TABLE "Tester" ADD CONSTRAINT "Tester_channel_contact_check" CHECK (
    ("channel" = 'DISCORD' AND "discordUserId" IS NOT NULL)
    OR ("channel" = 'EMAIL' AND "email" IS NOT NULL AND "discordUserId" IS NULL)
);
