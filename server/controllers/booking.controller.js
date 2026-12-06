import Booking from "../models/booking.js"
import Hotel from "../models/hotel.js";
import Room from "../models/room.js"
import mongoose from "mongoose";
import transporter from '../config/nodemailer.js'
import {
    checkBookingAvailability,
    releaseRoomNights,
    reserveRoomNights,
    updateRoomNightLease,
} from "../utils/bookingAvailability.js";
import { randomUUID } from "node:crypto";
import escapeHtml from "../utils/escapeHtml.js";

const validateBookingDates = (checkInDate, checkOutDate, guests) => {
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(checkInDate) || !datePattern.test(checkOutDate)) {
        return "Check-in and check-out dates are required.";
    }

    const checkIn = new Date(`${checkInDate}T00:00:00.000Z`);
    const checkOut = new Date(`${checkOutDate}T00:00:00.000Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    if (Number.isNaN(checkIn.getTime()) || Number.isNaN(checkOut.getTime())) {
        return "Please provide valid dates.";
    }
    if (checkIn < today) {
        return "Check-in date cannot be in the past.";
    }
    if (checkOut <= checkIn) {
        return "Check-out date must be after check-in date.";
    }
    if (!Number.isInteger(Number(guests)) || Number(guests) < 1) {
        return "Guests must be at least 1.";
    }

    return null;
};

const toBookingDate = (date) => new Date(`${date}T00:00:00.000Z`);

//  Api to check Availability of Room
//  POST /api/bookings/check-availability

export const checkAvailabilityAPI = async(req,res) => {
    const {checkInDate , checkOutDate, room} = req.body;
    try {
        if (!mongoose.isValidObjectId(room)) {
            return res.status(400).json({ success: false, message: "Invalid room ID." });
        }

        const validationError = validateBookingDates(checkInDate, checkOutDate, 1);
        if (validationError) {
            return res.status(400).json({success: false, message: validationError});
        }

        const roomData = await Room.findById(room);
        if (!roomData) {
            return res.status(404).json({success: false, message: "Room not found."});
        }
        if (!roomData.isAvailable) {
            return res.json({success: true, isAvailable: false, message: "This room is currently unavailable."});
        }

        const isAvailable = await checkBookingAvailability({checkInDate , checkOutDate, room});
        return res.json({
            success: true,
            isAvailable,
            message: isAvailable ? "Room is available." : "Room is already booked for those dates.",
        });
    } catch (error) {
        console.error("Availability check failed:", error);
        return res.status(500).json({success: false, message: "Something went wrong"})
    }
}

// API to create a new booking
// POST /api/bookings/book

export const createBooking = async (req,res) => {
    const {room,guests,checkInDate, checkOutDate} = req.body;
    const user = req.user._id;
    try {
        if (!mongoose.isValidObjectId(room)) {
            return res.status(400).json({ success: false, message: "Invalid room ID." });
        }

        const validationError = validateBookingDates(checkInDate, checkOutDate, guests);
        if (validationError) {
            return res.status(400).json({success: false, message: validationError});
        }

        const roomData = await Room.findById(room).populate("hotel");
        if (!roomData) {
            return res.status(404).json({success: false, message: "Room not found."});
        }
        if (!roomData.isAvailable) {
            return res.status(400).json({success: false, message: "This room is currently unavailable."});
        }

        const isAvailable = await checkBookingAvailability({checkInDate , checkOutDate, room});
        if(!isAvailable){   
            return res.status(400).json({success: false, message: "Room is not available for those dates."});
        }
        //  Get totalPrice from Room
        let totalPrice = roomData.pricePerNight;


        // Calculate totalPrice based on nights
        const checkIn = toBookingDate(checkInDate)
        const checkOut = toBookingDate(checkOutDate)
        const diff = checkOut.getTime() - checkIn.getTime();
        const nights = Math.ceil(diff / (1000*60*60*24));
        totalPrice = totalPrice * nights;

        const booking = new Booking({
            user,
            room,
            hotel: roomData.hotel._id,
            guests: +guests,
            checkInDate,
            checkOutDate,
            totalPrice,
        });

        const reservationToken = randomUUID();
        const reserved = await reserveRoomNights({
            room,
            checkInDate,
            checkOutDate,
            bookingId: booking._id,
            reservationToken,
            leaseExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        });
        if (!reserved) {
            return res.status(409).json({
                success: false,
                message: "Room is no longer available for those dates.",
            });
        }

        try {
            await booking.save();
        } catch (error) {
            await releaseRoomNights(booking._id, { reservationToken });
            throw error;
        }
        await updateRoomNightLease(booking._id, null);

        // Only send the confirmation email immediately for pay-at-hotel bookings.
        // Stripe bookings receive their confirmation email from the webhook
        // (payment.controller.js → sendBookingConfirmationEmail) after the
        // payment is verified — never before.
        if (booking.paymentMethod === "pay At Hotel") {
            const escapedFullname = escapeHtml(req.user.fullname);
            const escapedHotelName = escapeHtml(roomData.hotel.name);
            const escapedRoomType = escapeHtml(roomData.roomType);
            const mailOptions = {
                from: `Ganeshaya Stays <${process.env.SENDER_EMAIL || process.env.SMTP_USER}>`,
                to: req.user.email,
                subject: "Booking confirmation - Ganeshaya Stays",
                text: `Hello ${req.user.fullname}, your booking at ${roomData.hotel.name} is confirmed.\n\nRoom: ${roomData.roomType}\nCheck-in: ${checkInDate}\nCheck-out: ${checkOutDate}\nGuests: ${guests}\nTotal price: ${totalPrice}`,
                html: `
                    <h2>Booking confirmed</h2>
                    <p>Hello ${escapedFullname},</p>
                    <p>Your booking at <strong>${escapedHotelName}</strong> has been confirmed.</p>
                    <p><strong>Room:</strong> ${escapedRoomType}<br>
                    <strong>Check-in:</strong> ${checkInDate}<br>
                    <strong>Check-out:</strong> ${checkOutDate}<br>
                    <strong>Guests:</strong> ${guests}<br>
                    <strong>Total price:</strong> ${totalPrice}</p>
                    <p>Booking ID: ${booking._id}</p>
                `,
            };
            try {
                await transporter.sendMail(mailOptions);
            } catch (mailError) {
                console.error("Booking confirmation email failed:", mailError);
            }
        }

        return res.status(201).json({success: true, message : "Booking Successfull"});
    } catch (error) {
        console.error("Booking creation failed:", error);
        return res.status(500).json({success: false, message: "Something went wrong"})
    }
}

// API to get all bookings of a user
// GET /api/bookings/user/

export const getBookingsByUser = async (req,res) => {
    try {
        const user = req.user._id;
        const bookings = await Booking.find({user}).populate("room hotel").sort({createdAt : -1});

        return res.json({success:true , bookings});
    } catch (error) {
        console.error("Failed to fetch user bookings:", error);
        res.status(500).json({success: false, message: "Failed to fetch bookings"})
    }
}

export const getHotelBookings = async (req,res) => {
    try {
     const hotel = await Hotel.findOne({owner : req.user._id})
     if (!hotel){
        return res.status(404).json({success: false, message : "Hotel not found"});
     }
     const bookings = await Booking.find({hotel : hotel._id})
        .populate("room hotel")
        .populate("user", "fullname email")
        .sort({createdAt : -1});
    //  Total Bookings 
     const totalBookings = bookings.length;
    //  Total Revenue
    const totalRevenue = bookings.reduce((acc, booking) => {
       if (booking.status === "cancelled" || (!booking.isPaid && booking.paymentMethod === "stripe")) {
            return acc;
        }
        return acc + booking.totalPrice;
    }, 0);
    
     return res.json({success:true , dashboardData : {totalBookings,totalRevenue,bookings}});
    } catch (error) {
        console.error("Failed to fetch hotel bookings:", error);
        res.status(500).json({success: false, message: "Failed to fetch bookings"})
    }
}
