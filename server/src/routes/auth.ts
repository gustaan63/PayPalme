import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  getAdminFundingUpdate,
  getInitialWalletData,
} from "../lib/demo-funding";
import { getCurrencyAmountPrecisionError } from "../lib/currency-transfer";
import { profileImageSchema } from "../lib/profile-image";
import { AuthRequest, requireAuth } from "../middleware/auth";

const router = Router();

const emailSchema = z.string().trim().email().transform((email) => email.toLowerCase());
const signupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(7).max(30),
  address: z.string().trim().min(3).max(250),
});
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(30),
  address: z.string().trim().min(3).max(250),
  currency: z.enum([
    "USD",
    "EUR",
    "GBP",
    "NGN",
    "CAD",
    "AUD",
    "JPY",
    "CNY",
    "INR",
    "ZAR",
    "GHS",
    "KES",
    "BRL",
  ]),
});

const isProd = process.env.NODE_ENV === "production";

const cookieOptions = {
  httpOnly: true,
  sameSite: (isProd ? "none" : "lax") as "none" | "lax",
  secure: isProd,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return secret;
}

function getConfiguredRole(email: string) {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return adminEmail && email === adminEmail ? "ADMIN" : "USER";
}

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  address: true,
  role: true,
  onHold: true,
  holdMessage: true,
  wallet: {
    select: {
      balance: true,
      currency: true,
    },
  },
} as const;

class ProfileUpdateError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

router.post("/signup", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Please check your signup information" });
  }

  const { name, email, password, phone, address } = parsed.data;
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ error: "Email already in use" });

  const hashed = await bcrypt.hash(password, 12);
  const role = getConfiguredRole(email);
  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashed,
        phone,
        address,
        role,
        wallet: { create: getInitialWalletData(role) },
      },
      select: publicUserSelect,
    });

    const token = jwt.sign({ userId: user.id }, getJwtSecret(), {
      expiresIn: "7d",
    });
    res.cookie("token", token, cookieOptions);
    return res.status(201).json(user);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({ error: "Email already in use" });
    }
    throw error;
  }
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter a valid email and password" });
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const role = getConfiguredRole(user.email);
  const updatedUser =
    user.role === role
      ? user
      : await prisma.user.update({
          where: { id: user.id },
          data: { role },
        });

  if (role === "ADMIN") {
    const wallet = await prisma.wallet.findUnique({
      where: { userId: user.id },
      select: { adminFundingGranted: true },
    });
    const fundingUpdate = getAdminFundingUpdate(
      wallet?.adminFundingGranted ?? false,
    );

    if (fundingUpdate) {
      if (wallet) {
        await prisma.wallet.updateMany({
          where: { userId: user.id, adminFundingGranted: false },
          data: fundingUpdate,
        });
      } else {
        await prisma.wallet.upsert({
          where: { userId: user.id },
          create: {
            userId: user.id,
            ...fundingUpdate,
          },
          update: {},
        });
      }
    }
  }

  const token = jwt.sign({ userId: user.id }, getJwtSecret(), {
    expiresIn: "7d",
  });
  res.cookie("token", token, cookieOptions);
  return res.json({
    id: updatedUser.id,
    name: updatedUser.name,
    email: updatedUser.email,
    phone: updatedUser.phone,
    address: updatedUser.address,
    role: updatedUser.role,
    onHold: updatedUser.onHold,
    holdMessage: updatedUser.holdMessage,
    wallet: await prisma.wallet.findUnique({
      where: { userId: updatedUser.id },
      select: { balance: true, currency: true },
    }),
  });
});

router.post("/logout", (_req, res) => {
  res.clearCookie("token", {
    httpOnly: cookieOptions.httpOnly,
    sameSite: cookieOptions.sameSite,
    secure: cookieOptions.secure,
  });
  return res.json({ ok: true });
});

router.get("/me", requireAuth, async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: publicUserSelect,
  });
  if (!user) return res.status(404).json({ error: "Account not found" });
  return res.json(user);
});

router.get("/me/profile-image", requireAuth, async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { profileImage: true },
  });
  if (!user) return res.status(404).json({ error: "Account not found" });
  return res.json({ profileImage: user.profileImage });
});

router.put("/me/profile-image", requireAuth, async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const userId = req.userId;
  const parsed = profileImageSchema.safeParse(req.body?.profileImage);
  if (!parsed.success) {
    return res.status(400).json({ error: "Choose a valid profile image" });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const currentUser = await tx.user.findUnique({
        where: { id: userId },
        select: { profileImage: true },
      });
      if (!currentUser) {
        throw new ProfileUpdateError("Account not found", 404);
      }

      const user = await tx.user.update({
        where: { id: userId },
        data: { profileImage: parsed.data },
        select: { profileImage: true },
      });
      if (currentUser.profileImage !== parsed.data) {
        await tx.notification.create({
          data: {
            userId,
            type: "PROFILE_IMAGE_UPDATED",
            title: "Profile photo updated",
            message: parsed.data
              ? "Your profile photo was updated."
              : "Your profile photo was removed.",
          },
        });
      }
      return user;
    });
    return res.json({ profileImage: result.profileImage });
  } catch (error) {
    if (error instanceof ProfileUpdateError) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

router.patch("/me", requireAuth, async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const userId = req.userId;
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Please check your profile information" });
  }

  try {
    const user = await prisma.$transaction(async (tx) => {
      const currentUser = await tx.user.findUnique({
        where: { id: userId },
        select: { name: true, phone: true, address: true },
      });
      if (!currentUser) {
        throw new ProfileUpdateError("Account not found", 404);
      }

      const currentWallet = await tx.wallet.findUnique({
        where: { userId },
      });
      if (!currentWallet) {
        throw new ProfileUpdateError("Wallet not found", 404);
      }

      if (currentWallet.currency !== parsed.data.currency) {
        const precisionError = getCurrencyAmountPrecisionError(
          currentWallet.balance,
          parsed.data.currency,
        );
        if (precisionError) {
          throw new ProfileUpdateError(precisionError, 400);
        }
        await tx.wallet.update({
          where: { userId },
          data: { currency: parsed.data.currency },
        });
      }

      const changedFields = [
        currentUser.name !== parsed.data.name ? "name" : null,
        currentUser.phone !== parsed.data.phone ? "phone number" : null,
        currentUser.address !== parsed.data.address ? "address" : null,
        currentWallet.currency !== parsed.data.currency ? "wallet currency" : null,
      ].filter((field): field is string => field !== null);

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          name: parsed.data.name,
          phone: parsed.data.phone,
          address: parsed.data.address,
        },
        select: publicUserSelect,
      });
      if (changedFields.length > 0) {
        const currencyChanged = currentWallet.currency !== parsed.data.currency;
        await tx.notification.create({
          data: {
            userId,
            type: "PROFILE_UPDATED",
            title: currencyChanged ? "Wallet currency changed" : "Settings updated",
            message: currencyChanged
              ? `Updated ${changedFields.join(", ")}. Your balance number stayed the same.`
              : `Updated your ${changedFields.join(", ")}.`,
          },
        });
      }
      return updatedUser;
    });
    return res.json(user);
  } catch (error) {
    if (error instanceof ProfileUpdateError) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

export default router;
