import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  getTopUpValidationError,
  MAX_WALLET_BALANCE,
} from "../lib/wallet-top-up";
import {
  cryptoAddressSchema,
  cryptoDepositApprovalSchema,
} from "../lib/crypto-deposits";
import {
  formatCurrencyAmount,
  getCurrencyAmountPrecisionError,
} from "../lib/currency-transfer";
import { AuthRequest, requireAuth } from "../middleware/auth";

const router = Router();

router.use(requireAuth);
router.use(async (req: AuthRequest, res, next) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { role: true },
    });
    if (user?.role !== "ADMIN") {
      return res.status(403).json({ error: "Admin access required" });
    }
    return next();
  } catch (error) {
    return next(error);
  }
});

const emailSchema = z.string().trim().email();

class AdminActionError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const topUpSchema = z.object({
  amount: z.number().int().positive().max(MAX_WALLET_BALANCE),
});

router.post("/wallet/top-up", async (req: AuthRequest, res) => {
  const parsed = topUpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter a valid top-up amount" });
  }
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });

  const adminId = req.userId;
  const { amount } = parsed.data;

  try {
    const transaction = await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({
        where: { userId: adminId },
      });
      if (!wallet) {
        throw new AdminActionError("Admin wallet not found", 404);
      }
      const precisionError = getCurrencyAmountPrecisionError(
        amount,
        wallet.currency,
      );
      if (precisionError) {
        throw new AdminActionError(precisionError, 400);
      }

      const validationError = getTopUpValidationError(wallet.balance, amount);
      if (validationError === "INVALID_AMOUNT") {
        throw new AdminActionError("Enter a valid top-up amount", 400);
      }
      if (validationError === "BALANCE_LIMIT_REACHED") {
        throw new AdminActionError(
          "This top-up would exceed the maximum wallet balance",
          409,
        );
      }

      const credit = await tx.wallet.updateMany({
        where: {
          userId: adminId,
          balance: { lte: MAX_WALLET_BALANCE - amount },
        },
        data: { balance: { increment: amount } },
      });
      if (credit.count !== 1) {
        throw new AdminActionError(
          "Wallet balance changed; refresh and try again",
          409,
        );
      }

      const transaction = await tx.transaction.create({
        data: {
          senderId: adminId,
          receiverId: adminId,
          amount,
          currency: wallet.currency,
          receiverAmount: amount,
          receiverCurrency: wallet.currency,
          type: "TOP_UP",
          note: "Admin demo balance top-up",
        },
        include: {
          sender: { select: { id: true, name: true, email: true } },
          receiver: { select: { id: true, name: true, email: true } },
        },
      });
      await tx.notification.create({
        data: {
          userId: adminId,
          type: "WALLET_TOP_UP",
          title: "Demo balance added",
          message: `${formatCurrencyAmount(amount, wallet.currency)} was added to your demo wallet.`,
        },
      });
      return transaction;
    }, { timeout: 15_000 });

    return res.status(201).json(transaction);
  } catch (error) {
    if (error instanceof AdminActionError) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

router.get("/users", async (req: AuthRequest, res) => {
  const parsedEmail = emailSchema.safeParse(req.query.email);
  if (!parsedEmail.success) {
    return res.status(400).json({ error: "Enter a valid account email" });
  }

  const user = await prisma.user.findUnique({
    where: { email: parsedEmail.data.toLowerCase() },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      onHold: true,
      holdMessage: true,
      wallet: {
        select: { balance: true, currency: true },
      },
    },
  });
  if (!user) return res.status(404).json({ error: "No account found for that email" });
  return res.json(user);
});

const holdSchema = z.object({
  onHold: z.boolean(),
  message: z.string().trim().max(250).optional(),
});

router.patch("/users/:userId/hold", async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const userId = req.params.userId;
  if (typeof userId !== "string") {
    return res.status(400).json({ error: "Invalid account identifier" });
  }
  const parsed = holdSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid account hold information" });
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!target) return res.status(404).json({ error: "Account not found" });

  const user = await prisma.user.update({
    where: { id: target.id },
    data: {
      onHold: parsed.data.onHold,
      holdMessage: parsed.data.onHold ? parsed.data.message || null : null,
      holdUpdatedAt: new Date(),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      onHold: true,
      holdMessage: true,
      wallet: {
        select: { balance: true, currency: true },
      },
    },
  });
  return res.json(user);
});

router.get("/crypto/addresses", async (_req, res) => {
  const addresses = await prisma.cryptoDepositAddress.findMany({
    orderBy: [{ asset: "asc" }, { network: "asc" }],
  });
  return res.json(addresses);
});

router.post("/crypto/addresses", async (req, res) => {
  const parsed = cryptoAddressSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter a valid asset, network, and address" });
  }

  try {
    const address = await prisma.cryptoDepositAddress.create({
      data: parsed.data,
    });
    return res.status(201).json(address);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        error: "An address is already configured for this asset and network",
      });
    }
    throw error;
  }
});

router.patch("/crypto/addresses/:addressId", async (req, res) => {
  const addressId = req.params.addressId;
  if (typeof addressId !== "string") {
    return res.status(400).json({ error: "Invalid deposit address identifier" });
  }
  const parsed = cryptoAddressSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter a valid asset, network, and address" });
  }

  try {
    const address = await prisma.cryptoDepositAddress.update({
      where: { id: addressId },
      data: parsed.data,
    });
    return res.json(address);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        error: "An address is already configured for this asset and network",
      });
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return res.status(404).json({ error: "Deposit address not found" });
    }
    throw error;
  }
});

router.get("/crypto/deposits", async (_req, res) => {
  const deposits = await prisma.cryptoDeposit.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          wallet: { select: { currency: true } },
        },
      },
    },
  });
  return res.json(deposits);
});

router.patch(
  "/crypto/deposits/:depositId/reject",
  async (req: AuthRequest, res) => {
    if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
    const depositId = req.params.depositId;
    if (typeof depositId !== "string") {
      return res.status(400).json({ error: "Invalid deposit request identifier" });
    }
    const adminId = req.userId;
    const rejected = await prisma.$transaction(async (tx) => {
      const result = await tx.cryptoDeposit.updateMany({
        where: { id: depositId, status: "PENDING" },
        data: {
          status: "REJECTED",
          reviewedAt: new Date(),
          reviewedById: adminId,
        },
      });
      if (result.count !== 1) return false;
      const deposit = await tx.cryptoDeposit.findUnique({
        where: { id: depositId },
        select: { userId: true, asset: true, network: true, amount: true },
      });
      if (!deposit) {
        throw new AdminActionError("Deposit request not found", 404);
      }
      await tx.notification.create({
        data: {
          userId: deposit.userId,
          type: "CRYPTO_DEPOSIT_REJECTED",
          title: "Crypto deposit rejected",
          message: `Your ${deposit.amount} ${deposit.asset} deposit on ${deposit.network} was rejected after review.`,
        },
      });
      return true;
    });
    if (!rejected) {
      return res.status(409).json({
        error: "Deposit request was not found or has already been reviewed",
      });
    }
    return res.json({ id: depositId, status: "REJECTED" });
  },
);

router.patch(
  "/crypto/deposits/:depositId/confirm",
  async (req: AuthRequest, res) => {
    if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
    const depositId = req.params.depositId;
    if (typeof depositId !== "string") {
      return res.status(400).json({ error: "Invalid deposit request identifier" });
    }
    const parsed = cryptoDepositApprovalSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Enter a valid credited amount" });
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const deposit = await tx.cryptoDeposit.findUnique({
          where: { id: depositId },
          select: {
            id: true,
            userId: true,
            asset: true,
            network: true,
            amount: true,
            status: true,
            user: {
              select: {
                wallet: { select: { balance: true, currency: true } },
              },
            },
          },
        });
        if (!deposit) {
          throw new AdminActionError("Deposit request not found", 404);
        }
        if (deposit.status !== "PENDING") {
          throw new AdminActionError(
            "Deposit request has already been reviewed",
            409,
          );
        }
        const wallet = deposit.user.wallet;
        if (!wallet) {
          throw new AdminActionError("User wallet not found", 404);
        }

        const { creditAmount } = parsed.data;
        const precisionError = getCurrencyAmountPrecisionError(
          creditAmount,
          wallet.currency,
        );
        if (precisionError) {
          throw new AdminActionError(precisionError, 400);
        }
        if (wallet.balance > MAX_WALLET_BALANCE - creditAmount) {
          throw new AdminActionError(
            "This credit would exceed the user's maximum wallet balance",
            409,
          );
        }

        const review = await tx.cryptoDeposit.updateMany({
          where: { id: deposit.id, status: "PENDING" },
          data: {
            status: "CONFIRMED",
            creditedAmount: creditAmount,
            creditedCurrency: wallet.currency,
            reviewedAt: new Date(),
            reviewedById: req.userId,
          },
        });
        if (review.count !== 1) {
          throw new AdminActionError(
            "Deposit request has already been reviewed",
            409,
          );
        }

        const credit = await tx.wallet.updateMany({
          where: {
            userId: deposit.userId,
            currency: wallet.currency,
            balance: { lte: MAX_WALLET_BALANCE - creditAmount },
          },
          data: { balance: { increment: creditAmount } },
        });
        if (credit.count !== 1) {
          throw new AdminActionError(
            "User wallet changed; refresh and review the balance",
            409,
          );
        }

        const transaction = await tx.transaction.create({
          data: {
            senderId: deposit.userId,
            receiverId: deposit.userId,
            amount: creditAmount,
            currency: wallet.currency,
            receiverAmount: creditAmount,
            receiverCurrency: wallet.currency,
            type: "CRYPTO_DEPOSIT",
            note: `Crypto deposit: ${deposit.amount} ${deposit.asset} on ${deposit.network}`,
          },
          select: { id: true },
        });
        await tx.notification.create({
          data: {
            userId: deposit.userId,
            type: "CRYPTO_DEPOSIT_CONFIRMED",
            title: "Crypto deposit confirmed",
            message: `${deposit.amount} ${deposit.asset} on ${deposit.network} was confirmed. ${formatCurrencyAmount(creditAmount, wallet.currency)} was credited to your wallet.`,
          },
        });

        return {
          id: deposit.id,
          transactionId: transaction.id,
          status: "CONFIRMED",
          creditedAmount: creditAmount,
          creditedCurrency: wallet.currency,
        };
      }, { timeout: 15_000 });

      return res.json(result);
    } catch (error) {
      if (error instanceof AdminActionError) {
        return res.status(error.status).json({ error: error.message });
      }
      throw error;
    }
  },
);

export default router;
