ALTER TABLE "Transaction"
ADD COLUMN "receiverAmount" INTEGER,
ADD COLUMN "receiverCurrency" VARCHAR(3);

UPDATE "Transaction"
SET "receiverAmount" = "amount",
    "receiverCurrency" = "currency";

ALTER TABLE "Transaction"
ALTER COLUMN "receiverAmount" SET NOT NULL,
ALTER COLUMN "receiverCurrency" SET NOT NULL;
