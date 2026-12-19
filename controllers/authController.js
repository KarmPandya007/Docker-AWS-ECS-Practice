import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User, { findUserByEmail, createUserInDB } from "../models/User.js";
import { invalidateUsersCache } from "../config/redis.js";

export const registerUser = async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "Name, email, and password are required" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await findUserByEmail(normalizedEmail);
  if (existingUser) return res.status(409).json({ message: "User already exists" });

  const hashedPassword = await bcrypt.hash(password, 10);
  // Never trust a role supplied by the public registration request.
  const newUser = await createUserInDB(name, normalizedEmail, hashedPassword, "member");
  await invalidateUsersCache();
  const token = jwt.sign(
    { id: newUser._id || newUser.id, role: newUser.role },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );

  return res.status(201).json({ message: "User registered successfully", token, user: newUser });
};

export const loginUser = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  const user = await findUserByEmail(email.trim().toLowerCase());
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  const userId = user._id || user.id;
  const token = jwt.sign(
    { id: userId, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );

  return res.json({
    message: "Login successful",
    token,
    user: { id: userId, name: user.name, email: user.email, role: user.role },
  });
};

export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length < 12) {
    return res.status(400).json({ message: "Provide the current password and a new password of at least 12 characters" });
  }
  const user = await User.findById(req.user.id);
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
    return res.status(401).json({ message: "Current password is incorrect" });
  }
  user.password = await bcrypt.hash(newPassword, 12);
  await user.save();
  return res.json({ message: "Password changed successfully. Existing JWTs remain valid until they expire." });
};

// JWTs are stateless; logout tells the client to discard its token.
export const logoutUser = (req, res) =>
  res.status(200).json({ message: "Logout successful. Remove the token on the client." });
