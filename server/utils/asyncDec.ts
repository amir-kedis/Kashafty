import { Request, Response, NextFunction } from "express";

// Wraps a handler so errors go to Express. Works for async handlers and for
// plain ones (like checkRankMiddleware): calling .catch on a non-promise used to
// crash after next() had already run, turning allowed requests into 500s.
function asyncDec(fn: Function) {
  return function (req: Request, res: Response, next: NextFunction) {
    Promise.resolve()
      .then(() => fn(req, res, next))
      .catch(next);
  };
}

export default asyncDec;
