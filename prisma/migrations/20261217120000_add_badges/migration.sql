CREATE TABLE "badges" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "badges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "badges_name_key" ON "badges"("name");

CREATE TABLE "tradesman_badges" (
    "id" TEXT NOT NULL,
    "tradesmanId" TEXT NOT NULL,
    "badgeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tradesman_badges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tradesman_badges_tradesmanId_badgeId_key" ON "tradesman_badges"("tradesmanId", "badgeId");
CREATE INDEX "tradesman_badges_tradesmanId_idx" ON "tradesman_badges"("tradesmanId");
CREATE INDEX "tradesman_badges_badgeId_idx" ON "tradesman_badges"("badgeId");

ALTER TABLE "tradesman_badges" ADD CONSTRAINT "tradesman_badges_tradesmanId_fkey" FOREIGN KEY ("tradesmanId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tradesman_badges" ADD CONSTRAINT "tradesman_badges_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "badges"("id") ON DELETE CASCADE ON UPDATE CASCADE;
