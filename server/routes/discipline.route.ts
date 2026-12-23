import { Router } from "express";
import disciplineController from "../controllers/discipline.controller";

const disciplineRouter = Router();

disciplineRouter.get("/sector", disciplineController.getSectorDiscipline);
disciplineRouter.get("/log", disciplineController.getDisciplineLog);
disciplineRouter.get("/letters", disciplineController.getLetters);
disciplineRouter.get("/letters/:id", disciplineController.getLetter);
disciplineRouter.post("/scout/:scoutId", disciplineController.addDiscipline);

disciplineRouter.delete("/:id", disciplineController.cancelDiscipline);

export default disciplineRouter;
