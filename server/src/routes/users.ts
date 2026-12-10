import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";

const router = Router();

router.get("/lookup", requireAuth, async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const parsed = z.string().trim().email().safeParse(req.query.email);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter a valid recipient email" });
  }

  const recipient = await prisma.user.findUnique({
    where: { email: parsed.data.toLowerCase() },
    select: {
      id: true,
      name: true,
      email: true,
      wallet: { select: { currency: true } },
    },
  });
  if (!recipient) return res.status(404).json({ error: "No account found for that email" });
  if (recipient.id === req.userId) {
    return res.status(400).json({ error: "You cannot send money to yourself" });
  }
  if (!recipient.wallet) {
    return res.status(404).json({ error: "Recipient wallet was not found" });
  }
  return res.json(recipient);
});

export default router;
