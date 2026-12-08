-- CreateEnum
CREATE TYPE "ResourceKind" AS ENUM ('LINK', 'FILE');

-- CreateTable
CREATE TABLE "MicroTestResource" (
    "id" TEXT NOT NULL,
    "microTestId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "ResourceKind" NOT NULL,
    "label" TEXT NOT NULL,
    "url" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MicroTestResource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MicroTestFile" (
    "resourceId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "MicroTestFile_pkey" PRIMARY KEY ("resourceId")
);

-- CreateIndex
CREATE INDEX "MicroTestResource_microTestId_position_idx" ON "MicroTestResource"("microTestId", "position");

-- AddForeignKey
ALTER TABLE "MicroTestResource" ADD CONSTRAINT "MicroTestResource_microTestId_fkey" FOREIGN KEY ("microTestId") REFERENCES "MicroTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MicroTestFile" ADD CONSTRAINT "MicroTestFile_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "MicroTestResource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
