import { Router } from "express";
import photoController from "../controllers/photo.controller";

const photoRouter = Router();

photoRouter.get("/:kind/:id", photoController.getPhoto);
photoRouter.put("/:kind/:id", photoController.setPhoto);
photoRouter.delete("/:kind/:id", photoController.deletePhoto);

export default photoRouter;
