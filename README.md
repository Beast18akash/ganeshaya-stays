<div align="center">

# Ganeshaya Stays

**A full-stack hotel booking app with room discovery, availability checks, owner tools, and Stripe Checkout.**

[Live demo](https://ganeshayastays.is-a-dev.site) · [GitHub repository](https://github.com/Beast18akash/ganeshaya-stays)

![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5-222222?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-Checkout-635BFF?logo=stripe&logoColor=white)
![Helmet](https://img.shields.io/badge/Helmet-security-111111)
![Zod](https://img.shields.io/badge/Zod-validation-3E67B1)
![Node test runner](https://img.shields.io/badge/Node.js_test_runner-node%3Atest-339933?logo=nodedotjs&logoColor=white)
![Azure](https://img.shields.io/badge/Azure-hosting-0078D4?logo=microsoftazure&logoColor=white)

</div>

Ganeshaya Stays is a MERN application for browsing hotel rooms and booking dates online. Guests can check availability and pay through Stripe Checkout. Hotel owners can register a property, manage its rooms, and review booking activity. The repository includes the React client, Express API, MongoDB models, external-service integrations, and Azure deployment workflows.

## Features

- Browse room listings and hotel details; search, filter, and sort listings.
- Check date availability and create a booking through Stripe Checkout.
- View booking and payment status in the guest booking area.
- Register a hotel, add rooms with images and amenities, and toggle room availability.
- Sign in with email/password, Google, or GitHub; request password resets by email.
- Send booking confirmation emails after a Stripe payment is confirmed.

## Architecture

```mermaid
flowchart LR
    Browser["React 19 + Vite client"] -->|"REST API"| API["Express 5 API"]
    API --> MongoDB[("MongoDB")]
    API --> Stripe["Stripe Checkout"]
    API --> Cloudinary["Cloudinary"]
    API --> SMTP["Brevo SMTP"]
    Actions["GitHub Actions"] --> Azure["Azure Static Web Apps and App Service"]
```

The client is deployed to Azure Static Web Apps and the API to Azure App Service. The API persists application data in MongoDB, stores room images in Cloudinary, sends email through Brevo SMTP, and integrates with Stripe for online payments.

Room uploads are processed by Multer and uploaded to Cloudinary; MongoDB stores image URLs rather than image binaries.

![Image upload and delivery architecture](docs/image-upload-architecture.png)

## Engineering Highlights

### Payments

- Stripe Checkout sessions use card payments and USD. The API calculates the amount from the room's stored nightly price and the requested stay dates; it does not use a client-supplied total.
- Stripe webhooks are verified with `STRIPE_WEBHOOK_SECRET` against the raw request body. The API checks the paid status, expected amount, and currency before confirming a booking.
- Webhook handling tracks `stripeEventId` in `StripeWebhookEvent`, which has a unique index. Previously processed or ignored events are skipped, and an atomic pending-booking update prevents duplicate confirmation and email sends.
- An authenticated retry endpoint can reactivate an eligible unpaid Stripe booking by creating a new Checkout Session for the existing booking.

### Concurrency and double-booking prevention

- `RoomNightReservation` stores a claim for each room/date pair and enforces a unique `{ room, date }` index. Availability checks are supplemented by this database constraint to prevent concurrent requests from claiming the same night.
- Unpaid Stripe checkouts have expiring room-night leases. Availability reconciliation checks Stripe session state and releases claims when an unpaid session expires.
- If reservation creation conflicts or fails partway through a stay, the availability utility attempts compensating cleanup of created claims and restoration of modified reservation data. This is not a multi-document MongoDB transaction.

### Security

- Owner operations scope room and booking queries to the authenticated owner; resources that are not owned by the caller return 404.
- The authentication middleware excludes password and password-reset fields from the authenticated user document. Hotel booking responses populate only the guest's name and email.
- Helmet is applied globally. Auth endpoints have a 10-request/15-minute limiter that counts failed requests; the API also has a general limiter.
- Zod validates signup fields and room creation inputs. Room uploads accept JPEG, PNG, and WebP MIME types, with a 5 MB per-file limit and at most four files.
- Dynamic names in booking email HTML are escaped.
- The final Express error handler logs forwarded errors and returns a generic response instead of exception details. Some controller-local error handlers still choose their own response; see [Known limitations and roadmap](#known-limitations-and-roadmap).

### Testing and CI/CD

- The server test suite currently reports **26 tests: 25 passing and 1 skipped**. It covers checkout pricing and dates, reservation concurrency, webhook verification and reconciliation, retry ownership, room ownership, booking response privacy and revenue, invalid room IDs, upload filtering, and HTML escaping.
- The backend GitHub Actions workflow runs `npm test` before preparing and uploading the deployment artifact. The frontend and backend have separate Azure deployment workflows.

## Payment flow

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant Stripe
    participant MongoDB
    Browser->>API: POST create-checkout-session
    API->>MongoDB: Read room and check availability
    API->>MongoDB: Save pending booking and reserve nights
    API->>Stripe: Create USD Checkout Session
    Stripe-->>API: Return Checkout URL and expiry
    API-->>Browser: Return Checkout URL
    Browser->>Stripe: Redirect to Checkout
    Stripe->>API: Send signed payment webhook
    API->>API: Verify signature, paid status, amount, and currency
    API->>MongoDB: Mark booking confirmed and paid
    Note over API: Attempt confirmation email through configured SMTP
    API->>MongoDB: Record event under unique stripeEventId
```

The browser's return URL is not the payment authority: the signed webhook updates the booking after Stripe confirms payment. A confirmation email is attempted after the booking update; an email failure does not undo a confirmed payment.

## Design decisions

| Problem | Decision | Why |
|---|---|---|
| Overlapping requests can pass an availability pre-check at the same time. | Persist one reservation per room and date with a unique compound index. | The database constraint closes the race that an availability query alone cannot prevent. |
| A browser can return from Checkout without proving payment. | Confirm Stripe bookings from a signed webhook and verify amount and currency. | Payment state is based on Stripe's verified event, not the redirect. |
| An unpaid Checkout Session can hold inventory after it is no longer usable. | Attach expiring leases to room-night reservations and reconcile them with Stripe session state. | Expired unpaid claims can be released without treating the browser return as proof. |
| Returning 403 for another owner's resource can reveal that it exists. | Scope owner queries by the authenticated owner and return 404 when no owned resource matches. | The caller receives the same not-found result for missing and unowned resources. |

## Technology stack

| Area | Technologies |
|---|---|
| Client | React 19, Vite 8, React Router 7, Tailwind CSS 4, Axios |
| API | Node.js (24.x in CI), Express 5, Mongoose 9 |
| Validation and security | Zod, Helmet, express-rate-limit, JWT, bcryptjs |
| Payments and integrations | Stripe, Cloudinary, Nodemailer with Brevo SMTP, Google Identity, GitHub OAuth |
| Testing and quality | Node.js `node:test` runner, ESLint |
| Hosting and automation | Azure Static Web Apps, Azure App Service, GitHub Actions |

## API Reference

All paths are prefixed with `/api`, except `GET /`, which is the API root health response. `🔒` means a valid session cookie or bearer token is required.

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/auth/signup` | No | Create an account |
| POST | `/auth/signin` | No | Sign in |
| POST | `/auth/logout` | No | Clear the session cookie |
| GET | `/auth/me` | 🔒 | Get the current user |
| POST | `/auth/forgot-password` | No | Request a password reset email |
| POST | `/auth/reset-password/:token` | No | Set a password using a reset token |
| POST | `/auth/google` | No | Sign in with a Google ID token |
| GET | `/auth/github` | No | Start GitHub OAuth |
| GET | `/auth/github/callback` | OAuth state | Complete GitHub OAuth |
| GET | `/user` | 🔒 | Get the user's role and recent searches |
| POST | `/user/store-recent-search` | 🔒 | Save a recently searched city |
| POST | `/hotels` | 🔒 | Register a hotel |
| GET | `/rooms` | No | List available rooms |
| POST | `/rooms` | 🔒 | Create a room with image uploads |
| GET | `/rooms/owner` | 🔒 | List the owner's rooms |
| POST | `/rooms/toggle-availability` | 🔒 | Toggle an owned room's availability |
| POST | `/bookings/check-availability` | No | Check room availability for dates |
| POST | `/bookings/book` | 🔒 | Create a pay-at-hotel booking |
| GET | `/bookings/user` | 🔒 | List the current user's bookings |
| GET | `/bookings/hotel` | 🔒 | Get owner dashboard bookings and revenue |
| POST | `/payments/create-checkout-session` | 🔒 | Create a booking and Stripe Checkout Session |
| GET | `/payments/booking-status/:bookingId` | 🔒 | Get payment status for an owned booking |
| GET | `/payments/session-status/:sessionId` | 🔒 | Get payment status for an owned session |
| POST | `/payments/reactivate-session` | 🔒 | Retry payment for an eligible unpaid booking |
| POST | `/payments/webhook` | Stripe signature | Receive Stripe events; uses the raw request body |
| GET | `/api/health` | No | Return API health and timestamp |
| GET | `/` | No | Return API root status |

## Data model

The schemas use MongoDB ObjectId references; these are application relationships, not SQL foreign keys.

| Model | Important fields and constraints |
|---|---|
| `User` | `fullname`, unique `email`, password hash, linked providers, role, profile picture, recent searches, and password-reset fields. |
| `Hotel` | Property details and `owner` reference to `User`. |
| `Room` | `hotel` reference, room type, nightly price, quantity, amenities, image URLs, and availability. No guest-capacity field is modeled. |
| `Booking` | `user`, `room`, and `hotel` references; stay dates, guests, total price, `paymentMethod`, `isPaid`, and booking `status`. Stripe fields include `paymentStatus`, `currency`, `stripeSessionId`, `stripePaymentIntentId`, `paidAt`, `stripeSessionLockToken`, and `stripeSessionLockExpiresAt`. |
| `RoomNightReservation` | `room`, one UTC `date`, `booking`, `stripeSessionId`, `reservationToken`, and `leaseExpiresAt`; unique index on `{ room: 1, date: 1 }` and an index on `booking`. |
| `StripeWebhookEvent` | `stripeEventId`, event type, processing status, and processed timestamp; unique index on `stripeEventId`. |

## Local development

### Requirements and installation

Node.js 24.x is used in GitHub Actions. MongoDB is required to run the API. Stripe, Cloudinary, SMTP, Google, and GitHub credentials are needed only for the corresponding integrations.

```sh
git clone https://github.com/Beast18akash/ganeshaya-stays.git
cd ganeshaya-stays
npm ci
npm ci --prefix client
npm ci --prefix server
```

Copy `server/.env.example` to `server/.env` and set the values for your environment. The server environment-variable names below match that template:

| Variable | Purpose |
|---|---|
| `PORT` | API port; defaults to `5000`. |
| `NODE_ENV` | Cookie security behavior. |
| `CLIENT_URL` | Frontend origin used for CORS and redirects. |
| `MONGODB_URI` | MongoDB connection string. |
| `JWT_SECRET` | Secret used to sign and verify JWTs. |
| `STRIPE_SECRET_KEY` | Server-side Stripe API key; the template uses an `sk_test_` placeholder. |
| `STRIPE_WEBHOOK_SECRET` | Signing secret used to verify Stripe webhooks. |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret. |
| `SMTP_USER` | SMTP login. |
| `SMTP_PASS` | SMTP password. |
| `SENDER_EMAIL` | Email sender address. |
| `GOOGLE_CLIENT_ID` | Google ID-token audience. |
| `GITHUB_CLIENT_ID` | GitHub OAuth client ID. |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth client secret. |
| `GITHUB_CALLBACK_URL` | GitHub OAuth callback URL. |

The frontend deployment workflow supplies its build-time API URL and Google client ID separately from the server template.

## Scripts

| Command | Run from | Description |
|---|---|---|
| `npm run dev` | Repository root | Start client and API together |
| `npm run client` | Repository root | Start the Vite client |
| `npm run server` | Repository root | Start the API with Nodemon |
| `npm run build` | Repository root | Install client/server dependencies and build the client |
| `npm start` | Repository root | Start the API; it serves `client/dist` when built |
| `npm run build` | `client/` | Build the frontend |
| `npm run lint` | `client/` | Run ESLint |
| `npm test` | `server/` | Run Node's test runner |
| `npm run migrate:stripe-inventory` | `server/` | Create the Stripe session and room-night indexes |

## Testing

Run the backend tests from the server directory:

```sh
cd server
npm test
```

- [`payment.flow.test.js`](server/tests/payment.flow.test.js) covers Checkout pricing and validation, concurrent reservations, webhook signatures and payment reconciliation, duplicate events, email failure, and retry ownership.
- [`security.regression.test.js`](server/tests/security.regression.test.js) covers room ownership, safe booking-user projection and revenue, invalid room IDs, upload MIME rejection, and HTML escaping.

One occupancy-capacity test is intentionally skipped: the room schema has no guest-capacity field or policy, and `totalQuantity` represents inventory rather than the number of guests allowed.

## Known limitations and roadmap

- Room guest capacity (`maxGuests`) is not modeled or enforced.
- Guest cancellation and payment refunds are not implemented.
- Owners can review booking data but cannot manage bookings from an owner-side workflow.
- There is no persisted review model or review API; current rating and testimonial content is static presentation copy.
- `GET /api/rooms` returns the available room list without pagination.
- Some controller-local 500 handlers (including user reads and payment-status reads) still return `error.message`; the final Express error handler only sanitizes errors forwarded to it.

## Deployment

- The frontend workflow builds and deploys `client/` to Azure Static Web Apps on pushes to `main` and handles pull-request previews.
- The backend workflow deploys to Azure App Service on relevant `main` changes or a manual dispatch. It runs the server tests before preparing the deployment artifact and uses Azure OIDC login.
- Configure runtime secrets and origins in the Azure App Service settings rather than committing them.
- [API health endpoint](https://ganeshaya-api-akash-2026-c2bfgwdfcdfxf5f4.indiasouthcentral-01.azurewebsites.net/api/health)

## Try it

- [Open the live demo](https://ganeshayastays.is-a-dev.site).
- For a test-mode backend configured with a Stripe `sk_test_...` key and a matching webhook secret, use card `4242 4242 4242 4242`, any future expiry date, and any CVC. The repository's `.env.example` contains a test-key placeholder; the deployed demo's Stripe key mode is not verifiable from the repository.
- Demo account: `<add credentials here>`

## Screenshots

<p align="center">
  <img src="docs/screenshots/home.png" alt="Ganeshaya Stays homepage with destination search" width="48%" />
  <img src="docs/screenshots/rooms.png" alt="Hotel room listings with filters and nightly rates" width="48%" />
</p>

<p align="center">
  <img src="docs/screenshots/room-booking.png" alt="Room details and booking availability form" width="80%" />
</p>

## Project structure

```text
ganeshaya-stays/
├── .github/
│   ├── modernize/           # Rearchitecture analysis and unit artifacts
│   └── workflows/           # Azure deployment workflows
├── client/                  # React + Vite application
├── docs/                    # Image-upload architecture diagram
├── server/
│   ├── config/              # MongoDB, Stripe, Cloudinary, and SMTP setup
│   ├── controllers/         # API request handlers
│   ├── middleware/          # Authentication and uploads
│   ├── models/              # Mongoose schemas
│   ├── routes/              # Express route definitions
│   ├── tests/               # Node test-runner suites
│   └── utils/               # Availability, cookies, JWT, and email helpers
└── package.json             # Root scripts
```

## Author

**Akash Holsambre**

[GitHub](https://github.com/Beast18akash) · [LinkedIn](https://www.linkedin.com/in/akash-holsambre-202279319/) · [Email](mailto:holsambreakash18@gmail.com)

If you're a recruiter or hiring manager and have questions about any design decision in this project, I'm happy to walk you through it.
