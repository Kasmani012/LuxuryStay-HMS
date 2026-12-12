
const express = require("express");
const router = express.Router();

const {
  addSetting,
  getSettings,
  updateSetting,
  deleteSetting
} = require("../controllers/settingController");

const { protect, adminOnly } = require("../middleware/authMiddleware");

// Admin only: Add, view, update and delete settings
router.post("/", protect, adminOnly, addSetting);
router.get("/", protect, adminOnly, getSettings);
router.put("/:id", protect, adminOnly, updateSetting);
router.delete("/:id", protect, adminOnly, deleteSetting);

module.exports = router;
