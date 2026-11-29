import { Router } from "express";
import scoreController from "../controllers/score.controller";

const scoreRouter = Router();

scoreRouter.get("/overview", scoreController.getScoresOverview);
scoreRouter.post("/weekly", scoreController.upsertWeeklyEval);
scoreRouter.post("/masses", scoreController.createMass);
scoreRouter.delete("/masses/:massId", scoreController.deleteMass);
scoreRouter.post("/masses/:massId/attendance", scoreController.saveMassAttendance);

export default scoreRouter;
