import { Router } from "express";
import dailyController from "../controllers/daily.controller";

const dailyRouter = Router();

dailyRouter.get("/", dailyController.getDaily);
dailyRouter.post("/", dailyController.saveDaily);
dailyRouter.patch("/patrol", dailyController.setPatrol);

export default dailyRouter;
