import { Router } from "express";
import { prisma } from "../lib/prisma";
import { cryptoDepositRequestSchema } from "../lib/crypto-deposits";
import { AuthRequest, requireAuth } from "../middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/addresses", async (_req, res) => {
  const addresses = await prisma.cryptoDepositAddress.findMany({
    where: { enabled: true },
    select: { id: true, asset: true, network: true, address: true },
    orderBy: [{ asset: "asc" }, { network: "asc" }],
  });
  return res.json(addresses);
});

router.get("/requests", async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });

  const requests = await prisma.cryptoDeposit.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      asset: true,
      network: true,
      depositAddress: true,
      amount: true,
      transactionHash: true,
      status: true,
      creditedAmount: true,
      creditedCurrency: true,
      createdAt: true,
      reviewedAt: true,
    },
  });
  return res.json(requests);
});

router.post("/requests", async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const parsed = cryptoDepositRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Choose an address and enter a valid amount and transaction ID",
    });
  }
  const userId = req.userId;

  try {
    const request = await prisma.$transaction(async (tx) => {
      const address = await tx.cryptoDepositAddress.findFirst({
        where: { id: parsed.data.addressId, enabled: true },
        select: { asset: true, network: true, address: true },
      });
      if (!address) {
        return null;
      }

      const deposit = await tx.cryptoDeposit.create({
        data: {
          userId,
          asset: address.asset,
          network: address.network,
          depositAddress: address.address,
          amount: parsed.data.amount,
          transactionHash: parsed.data.transactionHash,
        },
        select: {
          id: true,
          asset: true,
          network: true,
          amount: true,
          transactionHash: true,
          status: true,
          createdAt: true,
        },
      });
      await tx.notification.create({
        data: {
          userId,
          type: "CRYPTO_DEPOSIT_SUBMITTED",
          title: "Crypto deposit submitted",
          message: `Your ${parsed.data.amount} ${address.asset} deposit on ${address.network} is waiting for admin review.`,
        },
      });
      return deposit;
    });
    if (!request) {
      return res.status(404).json({ error: "That deposit method is unavailable" });
    }
    return res.status(201).json(request);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        error: "This transaction ID has already been submitted",
      });
    }
    throw error;
  }
});

export default router;
