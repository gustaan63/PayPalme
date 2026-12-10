import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth";
import adminRoutes from "./routes/admin";
import userRoutes from "./routes/users";
import transferRoutes from "./routes/transfers";
import cryptoDepositRoutes from "./routes/crypto-deposits";
import alertRoutes from "./routes/alerts";

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET must be set before starting the API");
}

const app = express();
app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL ?? "http://localhost:3000",
    credentials: true,
  }),
);
app.use(express.json({ limit: "512kb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/users", userRoutes);
app.use("/api/transfers", transferRoutes);
app.use("/api/crypto-deposits", cryptoDepositRoutes);
app.use("/api/alerts", alertRoutes);
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.use(
  (
    error: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  },
);

app.listen(process.env.PORT || 5000, () => {
  console.log(`API running on port ${process.env.PORT || 5000}`);
});
