import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import User from "./models/User.js";

async function seedAdmin() {
  try {
    if (!process.env.MONGODBURL) {
      throw new Error("MONGODBURL not found in .env");
    }

    await mongoose.connect(process.env.MONGODBURL);
    console.log("Connected to MongoDB.");

    // 1. Promote existing user Ranjit to admin if present
    const existingRanjit = await User.findOne({ email: "ranjipawar222@gmail.com" });
    if (existingRanjit) {
      existingRanjit.role = "admin";
      await existingRanjit.save();
      console.log("Promoted existing user ranjipawar222@gmail.com to admin.");
    }

    // 2. Create or reset dedicated Admin account
    const adminEmail = "admin@realestate.com";
    let adminUser = await User.findOne({ email: adminEmail });

    if (!adminUser) {
      adminUser = new User({
        name: "Super Admin",
        email: adminEmail,
        phone: "+919999999999",
        password: "Admin@123456",
        role: "admin",
        isVerified: true,
        isBlocked: false,
      });
      await adminUser.save();
      console.log("Created new dedicated admin user: admin@realestate.com / Admin@123456");
    } else {
      adminUser.role = "admin";
      adminUser.password = "Admin@123456"; // triggers bcrypt pre-save
      adminUser.isBlocked = false;
      await adminUser.save();
      console.log("Updated dedicated admin user password: admin@realestate.com / Admin@123456");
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
