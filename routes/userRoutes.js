import express from "express";
import {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
} from "../controllers/userController.js";
import { protect, requireAdmin, requireSelfOrAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", protect, requireAdmin, getUsers);
router.get("/:id", protect, requireSelfOrAdmin, getUserById);
router.post("/", protect, requireAdmin, createUser);
router.put("/:id", protect, requireAdmin, updateUser);
router.delete("/:id", protect, requireAdmin, deleteUser);

export default router;
