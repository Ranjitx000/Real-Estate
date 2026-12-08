import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import User from "./models/User.js";

async function seedAdmin() {
  try {
    const mongoUrl = process.env.MONGODBURL;
    const adminEmail = process.env.SEED_ADMIN_EMAIL?.toLowerCase().trim();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD;
    const adminPhone = process.env.SEED_ADMIN_PHONE || "+919999999999";

    if (!mongoUrl) {
      throw new Error("MONGODBURL not found in environment");
    }
    if (!adminEmail || !adminPassword || adminPassword.length < 10) {
      throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (min 10 chars) in environment before running seedAdmin.js");
    }

    await mongoose.connect(mongoUrl);
    console.log("Connected to MongoDB.");

    let adminUser = await User.findOne({ email: adminEmail });

    if (!adminUser) {
      adminUser = new User({
        name: "Super Admin",
        email: adminEmail,
        phone: adminPhone,
        password: adminPassword,
        role: "admin",
        isVerified: true,
        isBlocked: false,
      });
      await adminUser.save();
      console.log(`Created dedicated admin user: ${adminEmail}`);
    } else {
      adminUser.role = "admin";
      adminUser.password = adminPassword; // triggers bcrypt pre-save
      adminUser.isVerified = true;
      adminUser.isBlocked = false;
      await adminUser.save();
      console.log(`Updated dedicated admin user: ${adminEmail}`);
    }

    console.log("Admin seeding completed successfully.");
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("Failed to seed admin:", err.message);
    process.exit(1);
  }
}

seedAdmin();
