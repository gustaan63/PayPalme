import { Router } from "express";
import { prisma } from "../lib/prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/count", async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const unreadCount = await prisma.notification.count({
    where: { userId: req.userId, readAt: null },
  });
  return res.json({ unreadCount });
});

router.get("/", async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: req.userId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.notification.count({
      where: { userId: req.userId, readAt: null },
    }),
  ]);
  return res.json({ notifications, unreadCount });
});

router.patch("/read-all", async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  await prisma.notification.updateMany({
    where: { userId: req.userId, readAt: null },
    data: { readAt: new Date() },
  });
  return res.json({ ok: true, unreadCount: 0 });
});

router.patch("/:notificationId/read", async (req: AuthRequest, res) => {
  if (!req.userId) return res.status(401).json({ error: "Not authenticated" });
  const notificationId = req.params.notificationId;
  if (typeof notificationId !== "string") {
    return res.status(400).json({ error: "Invalid notification identifier" });
  }
  const result = await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId: req.userId,
      readAt: null,
    },
    data: { readAt: new Date() },
  });
  if (result.count === 0) {
    const exists = await prisma.notification.findFirst({
      where: { id: notificationId, userId: req.userId },
      select: { id: true },
    });
    if (!exists) return res.status(404).json({ error: "Notification not found" });
  }
  const unreadCount = await prisma.notification.count({
    where: { userId: req.userId, readAt: null },
  });
  return res.json({ id: notificationId, unreadCount });
});

export default router;
