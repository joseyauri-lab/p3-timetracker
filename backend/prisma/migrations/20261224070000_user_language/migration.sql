-- CreateEnum
CREATE TYPE "Language" AS ENUM ('en', 'fr', 'es');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "language" "Language" NOT NULL DEFAULT 'en';
