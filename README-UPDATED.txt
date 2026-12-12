LuxuryStay HMS - Updated Guest Reservations

IMPORTANT: The original backend/.env file is intentionally not included because it may contain private credentials.

SETUP
1. Install Node.js and MongoDB.
2. Open the backend folder in a terminal and run: npm install
3. Copy backend/.env.example to backend/.env
4. Open backend/.env and set your own JWT_SECRET and MONGO_URI.
5. In the backend folder run: npm run dev
6. Open the frontend folder in another terminal and run: npm install
7. In the frontend folder run: npm run dev

GUEST RESERVATION CHANGES
- Guest registration creates/links a Guest profile to the login account.
- Existing Guest accounts are linked to a Guest profile when they log in.
- Guests can create bookings; their booking status is always Pending.
- Guests can see only their own reservations.
- Admin can see, create, update, and delete all reservations.
- The backend calculates the booking amount from the selected room price and dates.
- The backend checks room availability and enforces Admin-only update/delete permissions.

DATABASE
The update does not delete or reset MongoDB data. The Guest model now supports optional phone/address fields for self-registered Guest accounts and an optional link to the User account.
