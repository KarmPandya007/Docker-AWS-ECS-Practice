import {
  getUsersPageFromDB,
  findUserById,
  createUserInDB,
  updateUserInDB,
  deleteUserInDB,
  findUserByEmail,
} from "../models/User.js";
import bcrypt from "bcrypt";
import redis, { invalidateUsersCache } from "../config/redis.js";

export const getUsers = async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const version = await redis.get("users:list:version").catch(() => null) || "0";
  const cacheKey = `users:list:${version}:${page}:${limit}`;

  try {
    const cached = await redis.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));
  } catch (error) {
    console.warn(`⚠️ Redis read failed; using MongoDB: ${error.message}`);
  }

  const { users, total } = await getUsersPageFromDB((page - 1) * limit, limit);
  const result = { data: users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
  try {
    await redis.set(cacheKey, JSON.stringify(result), "EX", 60);
  } catch (error) {
    console.warn(`⚠️ Redis write failed; response served from MongoDB: ${error.message}`);
  }
  return res.json(result);
};

// Get single user by ID
export const getUserById = async (req, res) => {
    const user = await findUserById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json(user);
};

// Create user
export const createUser = async (req, res) => {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }
    if (typeof email !== "string") {
      return res.status(400).json({ message: "Email must be a string" });
    }

    const existingUser = await findUserByEmail(email.trim().toLowerCase());
    if (existingUser) {
      return res.status(409).json({ message: "User already exists with this email" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await createUserInDB(name, email, hashedPassword, role);
    await invalidateUsersCache();
    res.status(201).json(newUser);
};

// Update user
export const updateUser = async (req, res) => {
    const { name, email, role } = req.body;
    const updatedUser = await updateUserInDB(req.params.id, name, email, role);
    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }
    await invalidateUsersCache();
    res.json(updatedUser);
};

// Delete user
export const deleteUser = async (req, res) => {
    const deletedUser = await deleteUserInDB(req.params.id);
    if (!deletedUser) {
      return res.status(404).json({ message: "User not found" });
    }
    await invalidateUsersCache();
    res.json({ message: "User deleted successfully" });
};
