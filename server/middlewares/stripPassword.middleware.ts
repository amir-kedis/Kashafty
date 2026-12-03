import { Request, Response, NextFunction } from "express";

// Never send password hashes to the browser. Prisma returns whole Captain rows
// (password included) from many endpoints, so strip the field from every JSON
// response in one place.
function strip(value: any, seen = new WeakSet()): any {
  if (Array.isArray(value)) return value.map((v) => strip(v, seen));
  if (value && typeof value === "object" && !(value instanceof Date) && !Buffer.isBuffer(value)) {
    if (seen.has(value)) return value;
    seen.add(value);
    const out: any = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === "password") continue;
      out[k] = strip(v, seen);
    }
    return out;
  }
  return value;
}

export default function stripPasswordMiddleware(_req: Request, res: Response, next: NextFunction) {
  const json = res.json.bind(res);
  res.json = (body?: any) => json(strip(body));
  next();
}
