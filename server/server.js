import express from "express";
import "dotenv/config";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import connectDB from "./config/db.js";
import userRouter from "./routes/user.Route.js";
import hotelRouter from "./routes/hotel.Route.js";
import roomRouter from "./routes/roomRoute.js";
import connectCloudinary from "./config/cloudinary.js";
import Bookingrouter from "./routes/booking.Routes.js";
import authRouter from "./routes/authRoutes.js";
import paymentRouter from "./routes/payment.Routes.js";

const app = express();
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const clientDistDirectory = path.resolve(serverDirectory, "../client/dist");
app.set("trust proxy", 1);

 await connectDB();
connectCloudinary();

const allowedOrigins = [
  process.env.CLIENT_URL,
  "http://localhost:5173",
].filter(Boolean);

const rateLimitHandler = (_req, res) => {
  res.status(429).json({
    success: false,
    message: "Too many requests. Please try again later.",
  });
};
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) => req.path === "/payments/webhook",
  handler: rateLimitHandler,
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: rateLimitHandler,
});

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  })
);
app.use("/api", apiLimiter);
app.post("/api/auth/signin", authLimiter);
app.post("/api/auth/signup", authLimiter);
app.post("/api/auth/forgot-password", authLimiter);
app.post("/api/auth/reset-password/:token", authLimiter);
app.post("/api/auth/google", authLimiter);

// ── Stripe webhook — MUST be registered before express.json() ────────────────
// Stripe signature verification requires the raw (unparsed) request body.
// express.raw() captures it as a Buffer on this specific path only;
// every other route continues to use express.json() for parsed JSON bodies.
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json" })
);

app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: Date.now() });
});

app.use("/api/auth", authRouter);
app.use("/api/user", userRouter);
app.use("/api/hotels", hotelRouter);
app.use("/api/rooms", roomRouter);
app.use("/api/bookings", Bookingrouter);
app.use("/api/payments", paymentRouter);

// Root health-check endpoint — returns API status for Azure App Service
// and any direct browser/monitoring requests to the base URL.
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to Ganeshaya Stays API",
    status: "Running",
    version: "1.0.0",
  });
});

app.use(express.static(clientDistDirectory));
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(clientDistDirectory, "index.html"));
});

app.use((error, _req, res, _next) => {
  console.error("Unhandled request error:", error);
  const status = error.statusCode || error.status;
  const statusCode = Number.isInteger(status) && status >= 400 && status <= 599
    ? status
    : 500;
  res.status(statusCode).json({
    success: false,
    message: "Something went wrong",
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

export default app;
