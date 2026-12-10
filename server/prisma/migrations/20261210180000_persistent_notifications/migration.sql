CREATE TYPE "NotificationType" AS ENUM (
    'PROFILE_UPDATED',
    'PROFILE_IMAGE_UPDATED',
    'TRANSFER_SENT',
    'TRANSFER_RECEIVED',
    'WALLET_TOP_UP',
    'CRYPTO_DEPOSIT_SUBMITTED',
    'CRYPTO_DEPOSIT_CONFIRMED',
    'CRYPTO_DEPOSIT_REJECTED'
);

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Notification_userId_createdAt_idx"
ON "Notification"("userId", "createdAt");

ALTER TABLE "Notification"
ADD CONSTRAINT "Notification_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
