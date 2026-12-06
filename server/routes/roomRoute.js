import express from 'express';
import { uploadRoomImages } from '../middleware/upload.middleware.js';
import { protect } from '../middleware/auth.middleware.js';
import { createRoom } from '../controllers/room.controller.js';
import { getRooms, getOwnerRooms, toggleRoomAvailability } from '../controllers/room.controller.js';


const roomRouter = express.Router();

roomRouter.post('/' , protect, uploadRoomImages, createRoom);
roomRouter.get('/' ,getRooms);
roomRouter.get('/owner' , protect, getOwnerRooms);
roomRouter.post('/toggle-availability' , protect, toggleRoomAvailability);

export default roomRouter;