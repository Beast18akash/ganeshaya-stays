//  Api to create a new room for a hotel
import Room from "../models/room.js";
import Hotel from "../models/hotel.js";
import { v2 as cloudinary } from "cloudinary";
import mongoose from "mongoose";
import { promises as fs } from "node:fs";
import { z } from "zod";

const roomSchema = z.object({
    roomType: z.enum(["Single Bed", "Double Bed", "Luxury Room", "Family Suite"]),
    pricePerNight: z.coerce.number().finite().positive(),
    amenities: z.array(z.unknown()).min(1),
});

export const createRoom = async (req, res) => {
    try {
        const { roomType, pricePerNight, amenities } = req.body;
        const hotel = await Hotel.findOne({ owner: req.user._id });
        if (!hotel) {
            return res.status(404).json({ message: "Hotel not found" });
        }

        if (!req.files?.length) {
            return res.status(400).json({ success: false, message: "At least one room image is required" });
        }

        let parsedAmenities;
        try {
            parsedAmenities = JSON.parse(amenities);
        } catch {
            return res.status(400).json({ success: false, message: "Amenities must be valid JSON." });
        }

        const validation = roomSchema.safeParse({ roomType, pricePerNight, amenities: parsedAmenities });
        if (!validation.success) {
            const field = validation.error.issues[0].path[0];
            const message = field === "roomType"
                ? "Room type must be Single Bed, Double Bed, Luxury Room, or Family Suite."
                : field === "pricePerNight"
                    ? "Price per night must be a positive finite number."
                    : "Amenities must be a non-empty array.";
            return res.status(400).json({ success: false, message });
        }

        // Upload images to Cloudinary
        const uploadImages = req.files.map(async (file) => {
            const response = await cloudinary.uploader.upload(file.path, {
                folder: "ganeshaya-stays/rooms",
                transformation: [{ width: 2000, height: 1400, crop: "limit" }],
            });
            return response.secure_url;

        });

        //  wait for all images to be uploaded
        const images = await Promise.all(uploadImages);

        const room = await Room.create({
            hotel: hotel._id,
            ...validation.data,
            images,
        });
        res.status(201).json({ success: true, message: "Room created successfully", });
    } catch (error) {
        console.error("Room creation failed:", error);
        const isCloudinaryUploadError = error.http_code === 403;
        res.status(isCloudinaryUploadError ? 503 : 500).json({
            success: false,
            message: isCloudinaryUploadError
            ? "Cloudinary rejected the image upload because this API key is missing the create permission. Generate an API key with upload/create permissions, update the server .env, and restart the server."
                : "Something went wrong",
        });
    } finally {
        await Promise.all((req.files || []).map((file) =>
            fs.unlink(file.path).catch((error) => {
                if (error.code !== "ENOENT") {
                    console.error("Failed to remove temporary room image:", error);
                }
            })
        ));
    }
}

//  Api to get all rooms for a hotel
export const getRooms = async (req, res) => {
    try {
        const rooms = await Room.find({ isAvailable: true })
            .select("hotel roomType pricePerNight amenities images isAvailable createdAt")
            .populate({
                path: "hotel",
                select: "name address city owner",
                populate: { path: "owner", select: "profilePicture fullname" },
            })
            .sort({ createdAt: -1 })
            .lean();
        res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        res.status(200).json({ success: true, rooms });
    } catch (error) {
        console.error("Failed to fetch rooms:", error);
        res.status(500).json({ success: false, message: "Something went wrong" });
    }
}


//  Api to get all rooms for a  specific hotel
export const getOwnerRooms = async (req, res) => {
    try {
        const hotelData  = await Hotel.findOne({ owner : req.user._id });
        if(!hotelData) {
            return res.status(404).json({ success: false, message: "Hotel not found" });
        }
        const rooms = await Room.find({ hotel : hotelData._id.toString() }).populate("hotel");
        res.status(200).json({ success: true, rooms });
    } catch (error) {
        console.error("Failed to fetch owner rooms:", error);
        res.status(500).json({ success: false, message: "Something went wrong" });
    }
}

// Api to toggle the availability of a room
export const toggleRoomAvailability = async (req, res) => {
    try {
        const {roomId} = req.body;
        if (!mongoose.isValidObjectId(roomId)) {
            return res.status(400).json({ success: false, message: "Invalid room ID" });
        }

        const hotel = await Hotel.findOne({ owner: req.user._id });
        if (!hotel) {
            return res.status(404).json({ success: false, message: "Room not found" });
        }

        const roomData = await Room.findOne({ _id: roomId, hotel: hotel._id });
        if(!roomData) {
            return res.status(404).json({ success: false, message: "Room not found" });
        }
        roomData.isAvailable = !roomData.isAvailable;
        await roomData.save();
        res.status(200).json({ success: true, message: "Room availability updated ", roomData });
    } catch (error) {
        console.error("Failed to toggle room availability:", error);
        res.status(500).json({ success: false, message: "Something went wrong" });
    }
}
