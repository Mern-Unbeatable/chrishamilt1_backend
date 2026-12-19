-- CreateTable
CREATE TABLE "tradesman_portfolio" (
    "id" TEXT NOT NULL,
    "tradesmanId" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tradesman_portfolio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tradesman_portfolio_tradesmanId_idx" ON "tradesman_portfolio"("tradesmanId");

-- AddForeignKey
ALTER TABLE "tradesman_portfolio" ADD CONSTRAINT "tradesman_portfolio_tradesmanId_fkey" FOREIGN KEY ("tradesmanId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
