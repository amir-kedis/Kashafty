import { Router } from "express";
import campController from "../controllers/camp.controller";

const campRouter = Router();

campRouter.get("/", campController.listCamps);
campRouter.post("/", campController.createCamp);
campRouter.get("/receipts", campController.getMyReceipts);
campRouter.delete("/participant/:id", campController.removeParticipant);
campRouter.patch("/participant/:id", campController.setDiscount);
campRouter.post("/participant/:id/payment", campController.addPayment);
campRouter.delete("/payment/:id", campController.deletePayment);
campRouter.delete("/handover/:id", campController.deleteHandover);
campRouter.delete("/expense/:id", campController.deleteExpense);
campRouter.post("/handover/:id/confirm", campController.confirmHandover);
campRouter.patch("/:campId", campController.updateCamp);
campRouter.delete("/:campId", campController.deleteCamp);
campRouter.get("/:campId/sector", campController.getSectorCamp);
campRouter.get("/:campId/summary", campController.getSummary);
campRouter.post("/:campId/participant", campController.addParticipant);
campRouter.post("/:campId/handover", campController.addHandover);
campRouter.post("/:campId/expense", campController.addExpense);

export default campRouter;
