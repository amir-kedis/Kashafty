import { Router } from "express";
import disciplineController from "../controllers/discipline.controller";

const disciplineRouter = Router();

disciplineRouter.get("/sector", disciplineController.getSectorDiscipline);
disciplineRouter.get("/log", disciplineController.getDisciplineLog);
disciplineRouter.post("/scout/:scoutId", disciplineController.addDiscipline);

export default disciplineRouter;
