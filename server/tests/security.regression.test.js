import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

process.env.STRIPE_SECRET_KEY = "sk_test_unit_test_only";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_unit_test_only";

const state = {
  hotels: new Map(),
  room: null,
  roomQuery: null,
  roomByIdQueries: [],
  savedRooms: 0,
  bookings: [],
  bookingPopulate: [],
};

const Room = {
  async findById(id) {
    state.roomByIdQueries.push(id);
    return null;
  },
  async findOne(filter) {
    state.roomQuery = filter;
    if (
      String(state.room?._id) === String(filter._id) &&
      String(state.room?.hotel) === String(filter.hotel)
    ) {
      return state.room;
    }
    return null;
  },
};

const Hotel = {
  async findOne(filter) {
    return state.hotels.get(String(filter.owner)) || null;
  },
};

const Booking = {
  find() {
    let bookings = state.bookings;
    const query = {
      populate(path, selection) {
        state.bookingPopulate.push([path, selection]);
        if (path === "user" && selection === "fullname email") {
          bookings = bookings.map((booking) => ({
            ...booking,
            user: {
              fullname: booking.user.fullname,
              email: booking.user.email,
            },
          }));
        }
        return query;
      },
      sort() {
        return query;
      },
      then(resolve, reject) {
        return Promise.resolve(bookings).then(resolve, reject);
      },
    };
    return query;
  },
};

mock.module("../models/room.js", { exports: { default: Room } });
mock.module("../models/hotel.js", { exports: { default: Hotel } });
mock.module("../models/booking.js", { exports: { default: Booking } });

const { toggleRoomAvailability } = await import("../controllers/room.controller.js");
const {
  checkAvailabilityAPI,
  createBooking,
  getHotelBookings,
} = await import("../controllers/booking.controller.js");
const { fileFilter } = await import("../middleware/upload.middleware.js");
const escapeHtml = (await import("../utils/escapeHtml.js")).default;

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

beforeEach(() => {
  state.hotels = new Map();
  state.room = null;
  state.roomQuery = null;
  state.roomByIdQueries = [];
  state.savedRooms = 0;
  state.bookings = [];
  state.bookingPopulate = [];
});

test("hotel owner can toggle their room availability", async () => {
  const ownerId = "aaaaaaaaaaaaaaaaaaaaaaaa";
  const hotelId = "bbbbbbbbbbbbbbbbbbbbbbbb";
  const roomId = "cccccccccccccccccccccccc";
  state.hotels.set(ownerId, { _id: hotelId });
  state.room = {
    _id: roomId,
    hotel: hotelId,
    isAvailable: true,
    async save() {
      state.savedRooms += 1;
    },
  };
  const response = makeResponse();

  await toggleRoomAvailability(
    { body: { roomId }, user: { _id: ownerId } },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.equal(state.room.isAvailable, false);
  assert.equal(state.savedRooms, 1);
  assert.deepEqual(state.roomQuery, { _id: roomId, hotel: hotelId });
});

test("another hotel owner receives 404 when toggling someone else's room", async () => {
  const ownerId = "aaaaaaaaaaaaaaaaaaaaaaaa";
  const otherOwnerId = "dddddddddddddddddddddddd";
  const hotelId = "bbbbbbbbbbbbbbbbbbbbbbbb";
  const otherHotelId = "eeeeeeeeeeeeeeeeeeeeeeee";
  const roomId = "cccccccccccccccccccccccc";
  state.hotels.set(otherOwnerId, { _id: otherHotelId });
  state.room = {
    _id: roomId,
    hotel: hotelId,
    isAvailable: true,
    async save() {
      state.savedRooms += 1;
    },
  };
  const response = makeResponse();

  await toggleRoomAvailability(
    { body: { roomId }, user: { _id: otherOwnerId } },
    response
  );

  assert.equal(response.statusCode, 404);
  assert.equal(state.room.isAvailable, true);
  assert.equal(state.savedRooms, 0);
  assert.deepEqual(state.roomQuery, { _id: roomId, hotel: otherHotelId });
});

test("hotel bookings expose safe user fields and count only eligible revenue", async () => {
  const ownerId = "aaaaaaaaaaaaaaaaaaaaaaaa";
  const hotelId = "bbbbbbbbbbbbbbbbbbbbbbbb";
  state.hotels.set(ownerId, { _id: hotelId });
  const makeBooking = (overrides) => ({
    totalPrice: 0,
    status: "confirmed",
    paymentStatus: "pending",
    isPaid: false,
    paymentMethod: "stripe",
    user: {
      fullname: "Guest",
      email: "guest@example.test",
      password: "hashed-password",
    },
    ...overrides,
  });
  state.bookings = [
    makeBooking({ totalPrice: 120, isPaid: true, paymentStatus: "paid" }),
    makeBooking({ totalPrice: 40 }),
    makeBooking({ totalPrice: 80, status: "cancelled", paymentMethod: "pay At Hotel" }),
    makeBooking({ totalPrice: 75, paymentMethod: "pay At Hotel" }),
  ];
  const response = makeResponse();

  await getHotelBookings({ user: { _id: ownerId } }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.dashboardData.totalBookings, 4);
  assert.equal(response.body.dashboardData.totalRevenue, 195);
  assert.deepEqual(state.bookingPopulate, [
    ["room hotel", undefined],
    ["user", "fullname email"],
  ]);
  assert.equal(
    Object.hasOwn(response.body.dashboardData.bookings[0].user, "password"),
    false
  );
  assert.equal(JSON.stringify(response.body).includes("hashed-password"), false);
});

test("availability check rejects an invalid room ID", async () => {
  const response = makeResponse();

  await checkAvailabilityAPI({ body: { room: "invalid-id" } }, response);

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    success: false,
    message: "Invalid room ID.",
  });
  assert.deepEqual(state.roomByIdQueries, []);
});

test("booking creation rejects an invalid room ID", async () => {
  const response = makeResponse();

  await createBooking(
    { body: { room: "invalid-id" }, user: { _id: "aaaaaaaaaaaaaaaaaaaaaaaa" } },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    success: false,
    message: "Invalid room ID.",
  });
  assert.deepEqual(state.roomByIdQueries, []);
});

test("hotel bookings return success false when the owner has no hotel", async () => {
  const response = makeResponse();

  await getHotelBookings(
    { user: { _id: "aaaaaaaaaaaaaaaaaaaaaaaa" } },
    response
  );

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, {
    success: false,
    message: "Hotel not found",
  });
});

test("upload filter rejects non-image MIME types", () => {
  let filterError;
  fileFilter({}, { mimetype: "text/plain", fieldname: "images" }, (error) => {
    filterError = error;
  });

  assert.equal(filterError?.status, 400);
  assert.match(filterError?.message, /JPEG, PNG, and WebP/);
});

test("escapeHtml encodes HTML-significant characters", () => {
  assert.equal(escapeHtml(`&<>"'`), "&amp;&lt;&gt;&quot;&#39;");
});
