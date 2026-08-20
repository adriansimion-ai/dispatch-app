# GoGlobal Dispatch - Fleet Management System

A real-time dispatch system for airport transfer operations with driver PWA interface and admin dashboard.

## Features

- 🚗 **Real-time Fleet Management** - Live vehicle tracking and dispatch
- 👨‍💼 **Driver PWA** - Installable app on driver phones, works offline
- 📊 **Admin Dashboard** - Real-time schedule board (Gantt chart)
- 🌍 **Multi-language** - English & Romanian support
- ✈️ **Flight Integration** - Real-time flight data synchronization
- 📱 **Mobile Ready** - Responsive design, works on all phones
- 🔒 **Secure** - JWT authentication, role-based access control

## Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL 12+
- npm/yarn

### Local Development

```bash
# Backend
cd backend
npm install
npm run dev  # Starts on http://localhost:3001

# Frontend (new terminal)
cd frontend
npm install
npm run dev  # Starts on http://localhost:5173
```

Visit `http://localhost:5173` to access the app.

### Demo Credentials
- **Admin**: admin@goglobal.com / password
- **Driver**: driver@goglobal.com / password

## Deployment

See [DEPLOYMENT_FREE.md](./DEPLOYMENT_FREE.md) for step-by-step free hosting guide:
- Frontend → Vercel
- Backend → Render
- Database → Neon (PostgreSQL)

Your app will be live in under 10 minutes!

## Project Structure

```
dispatch-app/
├── frontend/                 # React + Vite + i18next
│   ├── src/
│   │   ├── components/      # UI components
│   │   ├── hooks/           # Custom hooks
│   │   ├── locales/         # Translations
│   │   └── i18n.js          # i18next config
│   └── package.json
│
├── backend/                  # Node.js + Express
│   ├── src/
│   │   ├── server.js        # Main server
│   │   ├── db.js            # Database connection
│   │   ├── routes/          # API endpoints
│   │   ├── services/        # Business logic
│   │   └── middleware/      # Auth, validation
│   ├── schema.sql           # Database schema
│   └── package.json
│
└── docs/                     # Documentation
```

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout

### Drivers
- `GET /api/drivers/:id/trip` - Get current trip
- `PUT /api/trips/:id/status` - Update trip status

### Vehicles
- `GET /api/vehicles` - List all vehicles
- `POST /api/vehicles` - Add new vehicle
- `PUT /api/vehicles/:id` - Update vehicle

### Manifests
- `GET /api/manifests` - List manifests
- `POST /api/manifests` - Create manifest

### Alerts
- `POST /api/alerts` - Create alert
- `GET /api/alerts` - Get alerts

## WebSocket Events

Real-time updates via Socket.IO:

**Admin Channel**:
- `DB_TRIP_UPDATED` - Trip status changed
- `VEHICLE_ASSIGNED` - New vehicle assignment

**Driver Channel**:
- `PICKUP_SHIFT` - Pickup time adjusted
- `TRIP_ASSIGNED` - New trip assigned

## Translations

Fully translated to English & Romanian. Add more languages:

1. Create `src/locales/[lang].json`
2. Add to `src/i18n.js`
3. Update `LanguageSelector.jsx`

See [ROMANIAN_TRANSLATION_GUIDE.md](./ROMANIAN_TRANSLATION_GUIDE.md) for details.

## Environment Variables

### Backend (.env)
```
DATABASE_URL=postgresql://user:password@host:5432/goglobal_dispatch
JWT_SECRET=your-secret-key
PORT=3000
NODE_ENV=production
FRONTEND_URL=https://your-app.vercel.app
USE_MOCK_FLIGHT_API=true
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
```

### Frontend (.env)
```
VITE_API_URL=https://your-backend.onrender.com
```

## License

Copyright 2026 GoGlobal Transfer. All rights reserved.

## Support

For deployment help, see [DEPLOYMENT_FREE.md](./DEPLOYMENT_FREE.md)
For translation details, see [ROMANIAN_TRANSLATION_GUIDE.md](./ROMANIAN_TRANSLATION_GUIDE.md)
For technical setup, see [TRANSLATION_SETUP.md](./TRANSLATION_SETUP.md)
