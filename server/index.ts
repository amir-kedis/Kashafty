import express, { Application } from "express";
import cors from "cors";
import passport from "passport";
import apiRouter from "./routes/api.route";
import {
  notFoundHandler,
  errorLogger,
  errorHandler,
} from "./middlewares/error.middleware";
import cookieParser from "cookie-parser";
import cronRouter from "./routes/cron.route";
import JWTPassportConfig from "./config/passport";
import stripPasswordMiddleware from "./middlewares/stripPassword.middleware";

const app: Application = express();
const PORT: Number = process.env.PORT ? parseInt(process.env.PORT) : 5000;

const allowedOrigins = [
  "http://localhost:3000",
  "https://localhost:3000",
  "http://localhost:3001",
  "https://localhost:3001",
  "http://localhost:4173",
  "https://kashafty.vercel.app",
  "https://kashafty-amir-kedis-projects.vercel.app",
  "https://kashafty-git-main-amir-kedis-projects.vercel.app",
  "http://cron-job.org",
  "https://cron-job.org",
  "https://app.demo.kashafty.amirspace.duckdns.org",
  "http://app.demo.kashafty.amirspace.duckdns.org",
  process.env.FRONTEND_URL || "",
];

const corsOptions = {
  origin: (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ) => {
    if (
      !origin ||
      allowedOrigins.includes(origin) ||
      origin.endsWith(".vercel.app")
    ) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  credentials: true,
};

passport.use(JWTPassportConfig);
app.use(passport.initialize({ userProperty: "captain" }));
// Remove password hashes from every JSON response
app.use(stripPasswordMiddleware);
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.options("*", cors(corsOptions));
app.use("/api", apiRouter);
app.use("/test", (_, res) => {
  res.send("Kashafty API nested endpoints is working fine finally");
});
app.use("/cron", cronRouter);
app.get("/", (_, res) => {
  res.send("Kashafty API is working fine ✨");
});

app.use(notFoundHandler);
app.use(errorLogger, errorHandler);

app.listen(PORT, () => {
  console.log(`Server started listening at port ${PORT}`);
});

export default app;
