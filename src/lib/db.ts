import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

let connected = false;
export async function connectDb(): Promise<{ connected: boolean; mode: string }> {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes("<user>")) {
    console.log("[NenyaHome] MONGODB_URI not set \u2014 using seeded in-memory store (local/demo mode).");
    return { connected: false, mode: "memory-seed" };
  }
  if (connected) return { connected: true, mode: "mongodb" };
  try {
    await mongoose.connect(uri, { timeoutMS: 20000, maxPoolSize: 10, minPoolSize: 0 });
    connected = true;
    console.log("[NenyaHome] MongoDB Atlas connected.");
    return { connected: true, mode: "mongodb" };
  } catch (err) {
    console.error("[NenyaHome] Mongo connection failed, falling back to seeded memory store:", (err as Error).message);
    return { connected: false, mode: "memory-seed (mongo unavailable)" };
  }
}
export const isDbConnected = () => connected;
