import mongoose from "mongoose";

export const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error("MONGO_URI is not defined in environment variables");
  const conn = await mongoose.connect(mongoUri);
  console.log(`✅ Connected to MongoDB host: ${conn.connection.host}`);
};
