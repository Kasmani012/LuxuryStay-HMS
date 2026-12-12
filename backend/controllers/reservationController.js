const Reservation = require("../models/Reservation");
const Room = require("../models/Room");
const Guest = require("../models/Guest");

// CHECK ROOM BOOKING AVAILABILITY
const checkRoomAvailability = async (
  roomId,
  checkIn,
  checkOut,
  excludeId = null,
  allowOccupied = false
) => {
  const room = await Room.findById(roomId);

  if (!room) {
    return { error: "Room not found" };
  }

  if (room.status === "Maintenance") {
    return { error: "Room is under maintenance" };
  }

  if (room.status === "Occupied" && !allowOccupied) {
    return { error: "Room is currently occupied" };
  }

  const query = {
    room: roomId,
    status: { $nin: ["Cancelled", "Checked-Out"] },
    checkIn: { $lt: new Date(checkOut) },
    checkOut: { $gt: new Date(checkIn) }
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  const existingBooking = await Reservation.findOne(query);

  if (existingBooking) {
    return { error: "This room is already booked for these dates" };
  }

  return { room };
};

// AUTOMATICALLY UPDATE ROOM STATUS
const syncRoomStatus = async (roomId) => {
  const room = await Room.findById(roomId);

  if (!room || room.status === "Maintenance") {
    return;
  }

  const activeCheckIn = await Reservation.findOne({
    room: roomId,
    status: "Checked-In"
  });

  await Room.findByIdAndUpdate(roomId, {
    status: activeCheckIn ? "Occupied" : "Available"
  });
};

// ADD RESERVATION (ADMIN OR GUEST)
const addReservation = async (req, res) => {
  try {
    const { guest: requestedGuest, room, checkIn, checkOut } = req.body;
    const isAdmin = req.user?.role?.toLowerCase() === "admin";
    if (!isAdmin) {
      return res.status(403).json({ message: "Only Admin can create reservations." });
    }

    if (!room || !checkIn || !checkOut) {
      return res.status(400).json({
        message: "Please provide a room, check-in date and check-out date."
      });
    }

    const startDate = new Date(checkIn);
    const endDate = new Date(checkOut);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({
        message: "Check-out date must be after check-in date."
      });
    }

    let guestId = requestedGuest;

    if (isAdmin && !guestId) {
      return res.status(400).json({ message: "Please select a guest." });
    }

    const availability = await checkRoomAvailability(room, startDate, endDate);

    if (availability.error) {
      return res.status(400).json({ message: availability.error });
    }

    // Calculate the amount on the server; do not trust a price sent by the browser.
    const nights = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
    const totalAmount = nights * Number(availability.room.price);

    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return res.status(400).json({ message: "Unable to calculate reservation amount." });
    }

    // Guest bookings always start as Pending. Only Admin can set a booking status.
    const reservationStatus = req.body.status || "Confirmed";

    const reservation = await Reservation.create({
      guest: guestId,
      room,
      checkIn: startDate,
      checkOut: endDate,
      totalAmount,
      status: reservationStatus
    });

    await syncRoomStatus(room);

    const populatedReservation = await Reservation.findById(reservation._id)
      .populate("guest")
      .populate("room");

    res.status(201).json({
      message: "Reservation added successfully.",
      reservation: populatedReservation
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ALL RESERVATIONS: EVERY AUTHENTICATED USER CAN VIEW ALL RECORDS
const getReservations = async (req, res) => {
  try {
    const reservations = await Reservation.find({})
      .populate("guest")
      .populate("room")
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: reservations.length,
      reservations
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ANY SINGLE RESERVATION: VIEW ONLY FOR ALL AUTHENTICATED USERS
const getReservationById = async (req, res) => {
  try {
    const reservation = await Reservation.findById(req.params.id)
      .populate("guest")
      .populate("room");

    if (!reservation) {
      return res.status(404).json({ message: "Reservation not found" });
    }

    res.status(200).json(reservation);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE RESERVATION (ADMIN ONLY)
const updateReservation = async (req, res) => {
  try {
    const existingReservation = await Reservation.findById(req.params.id);

    if (!existingReservation) {
      return res.status(404).json({ message: "Reservation not found" });
    }

    const oldRoomId = String(existingReservation.room);
    const roomId = req.body.room || existingReservation.room;
    const checkIn = req.body.checkIn || existingReservation.checkIn;
    const checkOut = req.body.checkOut || existingReservation.checkOut;
    const newStatus = req.body.status || existingReservation.status;

    if (new Date(checkOut) <= new Date(checkIn)) {
      return res.status(400).json({
        message: "Check-out date must be after check-in date"
      });
    }

    if (!["Cancelled", "Checked-Out"].includes(newStatus)) {
      const sameRoom = String(roomId) === oldRoomId;
      const allowOccupied = existingReservation.status === "Checked-In" && sameRoom;

      const availability = await checkRoomAvailability(
        roomId,
        checkIn,
        checkOut,
        existingReservation._id,
        allowOccupied
      );

      if (availability.error) {
        return res.status(400).json({ message: availability.error });
      }
    }

    const updateData = { ...req.body };

    // Recalculate amount whenever room or dates are changed.
    if (req.body.room || req.body.checkIn || req.body.checkOut) {
      const selectedRoom = await Room.findById(roomId);
      if (!selectedRoom) {
        return res.status(404).json({ message: "Room not found" });
      }

      const nights = Math.ceil(
        (new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24)
      );
      updateData.totalAmount = nights * Number(selectedRoom.price);
    }

    const reservation = await Reservation.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    const roomsToSync = new Set([oldRoomId, String(reservation.room)]);

    for (const roomIdToSync of roomsToSync) {
      await syncRoomStatus(roomIdToSync);
    }

    res.status(200).json({
      message: "Reservation updated successfully",
      reservation
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE RESERVATION (ADMIN ONLY)
const deleteReservation = async (req, res) => {
  try {
    const reservation = await Reservation.findById(req.params.id);

    if (!reservation) {
      return res.status(404).json({ message: "Reservation not found" });
    }

    const roomId = reservation.room;
    await Reservation.findByIdAndDelete(req.params.id);
    await syncRoomStatus(roomId);

    res.status(200).json({ message: "Reservation deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  addReservation,
  getReservations,
  getReservationById,
  updateReservation,
  deleteReservation
};
