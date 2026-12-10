import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  formatCurrencyAmount,
  getCurrencyTransferAmountError,
  getOneToOneRecipientAmount,
} from "../lib/currency-transfer";
import { getTransferHoldError } from "../lib/transfer-policy";
import { AuthRequest, requireAuth } from "../middleware/auth";

const router = Router();

const createTransferSchema = z.object({
  recipientEmail: z.string().trim().email().transform((email) => email.toLowerCase()),
  amount: z.number().int().positive().max(2_147_483_647),
  note: z.string().trim().max(160).optional(),
});

class TransferError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

router.post("/", requireAuth, async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const parsed = createTransferSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter a valid recipient and amount" });
  }

  const senderId = req.userId;
  const { recipientEmail, amount, note } = parsed.data;

  try {
    const transfer = await prisma.$transaction(async (tx) => {
      const [sender, recipient] = await Promise.all([
        tx.wallet.findUnique({
          where: { userId: senderId },
          include: {
            user: {
              select: { id: true, name: true, email: true, onHold: true },
            },
          },
        }),
        tx.user.findUnique({
          where: { email: recipientEmail },
          select: {
            id: true,
            name: true,
            email: true,
            wallet: { select: { id: true, currency: true } },
          },
        }),
      ]);

      if (!sender) throw new TransferError("Your wallet was not found", 404);
      const holdError = getTransferHoldError(sender.user.onHold);
      if (holdError) throw new TransferError(holdError, 403);
      if (!recipient || !recipient.wallet) {
        throw new TransferError("No account found for that email", 404);
      }
      if (recipient.id === senderId) {
        throw new TransferError("You cannot send money to yourself", 400);
      }
      const currencyAmountError = getCurrencyTransferAmountError(
        amount,
        sender.currency,
        recipient.wallet.currency,
      );
      if (currencyAmountError) {
        throw new TransferError(currencyAmountError, 400);
      }
      const recipientAmount = getOneToOneRecipientAmount(amount);

      const debit = await tx.wallet.updateMany({
        where: {
          userId: senderId,
          user: { is: { onHold: false } },
          currency: sender.currency,
          balance: { gte: amount },
        },
        data: { balance: { decrement: amount } },
      });
      if (debit.count !== 1) {
        throw new TransferError(
          "Wallet changed or has insufficient balance; refresh and try again",
          400,
        );
      }

      const credit = await tx.wallet.updateMany({
        where: {
          id: recipient.wallet.id,
          currency: recipient.wallet.currency,
          balance: { lte: 2_147_483_647 - recipientAmount },
        },
        data: { balance: { increment: recipientAmount } },
      });
      if (credit.count !== 1) {
        throw new TransferError("Recipient wallet balance limit reached", 409);
      }

      /* Both balance changes and the history record commit or roll back together. */
      const transaction = await tx.transaction.create({
        data: {
          senderId,
          receiverId: recipient.id,
          amount,
          currency: sender.currency,
          receiverAmount: recipientAmount,
          receiverCurrency: recipient.wallet.currency,
          note: note || null,
        },
        include: {
          sender: { select: { id: true, name: true, email: true } },
          receiver: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.notification.createMany({
        data: [
          {
            userId: senderId,
            type: "TRANSFER_SENT",
            title: "Transfer sent",
            message: `You sent ${formatCurrencyAmount(amount, sender.currency)} to ${recipient.name}. They received ${formatCurrencyAmount(recipientAmount, recipient.wallet.currency)} `,
          },
          {
            userId: recipient.id,
            type: "TRANSFER_RECEIVED",
            title: "Money received",
            message: `You received ${formatCurrencyAmount(recipientAmount, recipient.wallet.currency)} from ${sender.user.name}. The sender sent ${formatCurrencyAmount(amount, sender.currency)} `,
          },
        ],
      });

      return transaction;
    }, { timeout: 15_000 });

    return res.status(201).json(transfer);
  } catch (error) {
    if (error instanceof TransferError) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

router.get("/", requireAuth, async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const transactions = await prisma.transaction.findMany({
    where: {
      OR: [{ senderId: req.userId }, { receiverId: req.userId }],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      sender: { select: { id: true, name: true, email: true } },
      receiver: { select: { id: true, name: true, email: true } },
    },
  });
  return res.json(transactions);
});

export default router;
