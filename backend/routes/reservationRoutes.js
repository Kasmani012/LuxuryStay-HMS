const express = require("express");
const router = express.Router();

const {
  addReservation,
  getReservations,
  getReservationById,
  updateReservation,
  deleteReservation
} = require("../controllers/reservationController");

const { protect, adminOnly } = require("../middleware/authMiddleware");

// Only Admin can create reservations. Guest accounts have view-only access.
router.post("/", protect, adminOnly, addReservation);

// Admin sees all reservations; Guest sees only their own reservations.
router.get("/", protect, getReservations);
router.get("/:id", protect, getReservationById);

// Only Admin can update or delete reservations.
router.put("/:id", protect, adminOnly, updateReservation);
router.delete("/:id", protect, adminOnly, deleteReservation);

module.exports = router;
