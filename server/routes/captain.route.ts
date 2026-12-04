import { Router } from "express";
import captainController from "../controllers/captain.controller";
import checkRankMiddleware from "../middlewares/checkRank.middleware";

const captainRouter = Router();

captainRouter.get("/", captainController.getAllCaptains);
captainRouter.get("/unit/:unitCaptainId", captainController.getCaptainsInUnit);
captainRouter.get("/sector/all", captainController.getCaptainsInSector);
captainRouter.get("/sector", captainController.getCaptainsBySector);
captainRouter.get("/stats/all", captainController.getCaptainsStats);
// A captain edits their own name / phone / email (must come before "/:captainId")
captainRouter.patch("/me", captainController.updateMyProfile);
captainRouter.get("/:captainId", captainController.getCaptain);
// Changing a captain's rank is for general leadership only
captainRouter.patch("/:captainId", checkRankMiddleware("general"), captainController.setCaptainType);


export default captainRouter;
