
require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./User");

async function resetAdmin() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const password = await bcrypt.hash("admin123", 10);

    await User.findOneAndUpdate(
      { email: "admin@luxurystay.com" },
      {
        name: "Admin",
        email: "admin@luxurystay.com",
        password,
        role: "Admin"
      },
      { upsert: true, new: true, runValidators: true }
    );

    console.log("Admin password reset successfully!");
  } catch (error) {
    console.log("Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

resetAdmin();
