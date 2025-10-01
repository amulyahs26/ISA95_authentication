# MES-ERP Integration System (ISA95 Factory)

A comprehensive Manufacturing Execution System (MES) and Enterprise Resource Planning (ERP) integration platform following ISA-95 standards. This system enables seamless communication between ERP order management, MES production scheduling, and shopfloor execution through MQTT messaging and RESTful APIs.

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [System Components](#system-components)
- [Technology Stack](#technology-stack)
- [Installation](#installation)
- [Running the Application](#running-the-application)
- [System Flow](#system-flow)
- [User Roles & Access Control](#user-roles--access-control)
- [API Endpoints](#api-endpoints)
- [Database Schema](#database-schema)
- [MQTT Topics](#mqtt-topics)
- [Features](#features)

---

## Overview

This project implements a complete factory automation system with three main layers:

1. **ERP Layer** - Order creation and management
2. **MES Layer** - Production scheduling and allocation across shopfloors
3. **Shopfloor Layer** - Production execution and reporting

The system supports multiple shopfloors (5 configurable shopfloors), real-time capacity monitoring, production reporting, and comprehensive analytics.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Frontend (React)                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │   ERP    │  │   MES    │  │Shopfloor │  │   Dashboard  │   │
│  │  Portal  │  │  Portal  │  │  Portal  │  │   Reports    │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Backend Services Layer                        │
│  ┌──────────────────┐  ┌────────────────┐  ┌─────────────────┐│
│  │  Auth Server     │  │  MES Server    │  │  Heartbeat      ││
│  │  (Port 4100)     │  │  (Port 4000)   │  │  Server         ││
│  │  - JWT Auth      │  │  - Allocation  │  │  (Port 4001)    ││
│  │  - Google OAuth  │  │  - Reports     │  │  - Status Track ││
│  │  - User Mgmt     │  │  - MQTT Bridge │  │                 ││
│  └──────────────────┘  └────────────────┘  └─────────────────┘│
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    MQTT Broker (Port 1883)                       │
│  Topics: mes/order, shopfloor/report, shopfloor/instruction     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Shopfloor Services                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │Shopfloor1│  │Shopfloor2│  │Shopfloor3│  │Shopfloor4│  ...  │
│  │Port 5101 │  │Port 5102 │  │Port 5103 │  │Port 5104 │       │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Database Layer (MongoDB)                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐ │
│  │   authDB     │  │ISA95_Factory │  │    shopfloors DB     │ │
│  │  - Users     │  │  - Reports   │  │  - Capacity Data     │ │
│  │  - Orders    │  │  - Allocations│ │  - Production Logs   │ │
│  └──────────────┘  └──────────────┘  └──────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

---

## System Components

### 1. Frontend (React Application)
**Location:** `/frontend`
**Port:** 3000

#### Pages:
- **Login** - User authentication with JWT and Google OAuth support
- **Dashboard** - Real-time production overview for all user orders
- **ERP Portal** - Order creation and management
- **MES Portal** - Production allocation and scheduling
- **Shopfloor Portal** - Production execution and reporting
- **MES Reports** - Comprehensive analytics and reporting

### 2. Backend Services

#### Authentication Server
**Location:** `/backend/server.js`
**Port:** 4100

**Features:**
- JWT-based authentication with httpOnly cookies
- Google OAuth 2.0 integration
- User registration and login
- Role-based access control (ERP, MES, Shopfloor, Developer)
- Password hashing with bcrypt

#### ERP Router
**Location:** `/backend/erp.js`

**Features:**
- Unique order ID generation
- Order creation and storage
- Order forwarding to MES via HTTP and MQTT
- User-specific order retrieval

#### MES Server
**Location:** `/mqtt/mes.js`
**Port:** 4000

**Features:**
- Order reception from ERP
- Production allocation across shopfloors
- Shopfloor capacity tracking
- Report aggregation and validation
- Combined report generation
- MQTT message handling

#### Heartbeat Server
**Location:** `/mqtt/heartbeatserver.js`
**Port:** 4001

**Features:**
- Real-time shopfloor status monitoring
- Automatic inactive detection (9-second timeout)
- Status API for frontend polling

### 3. Shopfloor Services

**Location:** `/mqtt/shoopfloor[1-5].js`
**Ports:** 5101-5105

**Features:**
- Weekly capacity management
- Production reporting
- MQTT instruction handling
- Capacity heartbeat broadcasting
- MES acceptance message display
- Comment/instruction logging
- MongoDB persistence

### 4. MQTT Broker
**Port:** 1883 (Mosquitto)

Handles real-time messaging between ERP, MES, and Shopfloors.

---

## Technology Stack

### Frontend
- **React** 19.1.1
- **React Router DOM** 7.8.2
- **CSS3** for styling

### Backend
- **Node.js** with Express 5.1.0
- **MongoDB** 6.19.0 (with Mongoose 8.18.1)
- **MQTT** 5.14.1
- **JWT** (jsonwebtoken 9.0.2)
- **Passport.js** with Google OAuth 2.0
- **bcryptjs** for password hashing
- **Axios** for HTTP requests

### Database
- **MongoDB** (3 databases: authDB, ISA95_Factory, shopfloors)

### Message Broker
- **MQTT** (Mosquitto or similar)

---

## Installation

### Prerequisites
- Node.js (v16 or higher)
- MongoDB (v5 or higher)
- MQTT Broker (Mosquitto recommended)

### Step 1: Clone the Repository
```bash
git clone <repository-url>
cd project2
```

### Step 2: Install Root Dependencies
```bash
npm install
```

### Step 3: Install Backend Dependencies
```bash
cd backend
npm install
cd ..
```

### Step 4: Install Frontend Dependencies
```bash
cd frontend
npm install
cd ..
```

### Step 5: Start MongoDB
```bash
# Windows
net start MongoDB

# Linux/Mac
sudo systemctl start mongod
```

### Step 6: Start MQTT Broker
```bash
# Using Mosquitto
mosquitto -v
```

---

## Running the Application

### Start All Services (Recommended Order)

1. **Start MongoDB** (if not already running)

2. **Start MQTT Broker**
   ```bash
   mosquitto -v
   ```

3. **Start Heartbeat Server**
   ```bash
   node mqtt/heartbeatserver.js
   ```

4. **Start MES Server**
   ```bash
   node mqtt/mes.js
   ```

5. **Start Backend Authentication Server**
   ```bash
   cd backend
   node server.js
   ```

6. **Start Shopfloor Services** (in separate terminals)
   ```bash
   node mqtt/shoopfloor1.js
   node mqtt/shoopfloor2.js
   node mqtt/shoopfloor3.js
   node mqtt/shoopfloor4.js
   node mqtt/shoopfloor5.js
   ```

7. **Start Frontend**
   ```bash
   cd frontend
   npm start
   ```

The application will be available at `http://localhost:3000`

---

## System Flow

### 1. Order Creation Flow (ERP → MES)

```
ERP User → Creates Order → Backend (server.js)
                              ↓
                        Saves to MongoDB (authDB.orders)
                              ↓
                        Forwards via HTTP → MES Server (Port 4000)
                              ↓
                        Publishes MQTT → Topic: mes/order
                              ↓
                        MES Server receives order
                              ↓
                        Initializes shopfloor status
```

### 2. Production Allocation Flow (MES → Shopfloors)

```
MES User → Allocates quantities to shopfloors
              ↓
        POST /allocate → MES Server
              ↓
        Saves allocation to MongoDB (ISA95_Factory.reports)
              ↓
        Publishes MQTT → Topic: shopfloor/instruction
              ↓
        Shopfloors receive allocation
              ↓
        Update local capacity and display instructions
```

### 3. Production Reporting Flow (Shopfloors → MES → ERP)

```
Shopfloor User → Submits production report
                      ↓
                POST /report → Shopfloor Server
                      ↓
                Saves to MongoDB (shopfloors.shopfloorX)
                      ↓
                Publishes MQTT → Topic: shopfloor/report
                      ↓
                MES Server receives report
                      ↓
                Validates against allocation
                      ↓
                Stores in MongoDB (ISA95_Factory.reports)
                      ↓
                MES User accepts/rejects report
                      ↓
                POST /updateMESStatus
                      ↓
                Notifies shopfloor via HTTP
                      ↓
                When all reports accepted/rejected:
                      ↓
                Generates combined report
                      ↓
                Publishes MQTT → Topic: mes/report
                      ↓
                ERP Dashboard displays final results
```

### 4. Heartbeat & Status Monitoring

```
Every 2 seconds:
Shopfloor → POST /heartbeat → Heartbeat Server (Port 4001)
                                    ↓
                              Updates status & timestamp
                                    ↓
                              Frontend polls GET /status
                                    ↓
                              Displays active/inactive status
                                    ↓
                              If no heartbeat for 9s → Mark inactive
```

---

## User Roles & Access Control

### Role Definitions

| Role | User ID Prefix | Access |
|------|----------------|--------|
| **ERP** | ERP* | ERP Portal, Dashboard |
| **MES** | MES* | MES Portal, MES Reports, Shopfloor Portal, Dashboard |
| **Shopfloor** | SHF* | Shopfloor Portal only |
| **Developer** | DEV* | Full access to all modules |

### Authentication
- **Local Authentication:** Username/password with JWT tokens
- **Google OAuth:** Automatic user creation with default "erp" role
- **Session Management:** 1-hour token expiry with httpOnly cookies

---

## API Endpoints

### Authentication Server (Port 4100)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/register` | Register new user | No |
| POST | `/login` | Login with credentials | No |
| POST | `/logout` | Logout and clear cookie | No |
| GET | `/api/me` | Get current user info | Yes |
| GET | `/auth/google` | Initiate Google OAuth | No |
| GET | `/auth/google/callback` | OAuth callback | No |

### ERP API (Port 4100)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/api/erp/order-id` | Generate unique order ID | Yes |
| POST | `/api/erp/order` | Create new order | Yes |
| GET | `/api/erp/orders` | Get user's orders | Yes |

### MES Server (Port 4000)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/order` | Receive order from ERP |
| GET | `/order/latest` | Get latest order |
| POST | `/allocate` | Allocate order to shopfloors |
| GET | `/reports` | Get all reports (query: ?source=mongo) |
| GET | `/reports/latest` | Get latest report |
| POST | `/updateMESStatus` | Accept/reject shopfloor report |
| GET | `/combined-reports/user/:userId` | Get user's combined reports |

### Shopfloor API (Ports 5101-5105)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/report` | Submit production report |
| GET | `/getCapacity` | Get current capacity |
| POST | `/setCapacity` | Set weekly capacity |
| GET | `/reports` | Get shopfloor reports |
| GET | `/mes-accepted` | Get MES acceptance message |
| POST | `/mes-accepted` | Receive MES acceptance notification |
| GET | `/comments` | Get instruction comments |

### Heartbeat Server (Port 4001)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/heartbeat` | Receive shopfloor heartbeat |
| GET | `/status` | Get all shopfloor statuses |

---

## Database Schema

### authDB.users
```javascript
{
  userId: String (unique, uppercase),
  password: String (hashed),
  role: String (erp|mes|shopfloor|developer)
}
```

### authDB.orders
```javascript
{
  ProductionScheduleID: String (unique),
  userId: String,
  Product: {
    MaterialID: String,
    Description: String
  },
  Quantity: {
    Requested: Number,
    Unit: String
  },
  timestamp: Date,
  Status: String
}
```

### ISA95_Factory.reports
```javascript
// Allocation Document
{
  type: "allocation",
  OrderID: String,
  MaterialID: String,
  allocations: { shopfloor1: Number, ... },
  lineSelections: { shopfloor1: String, ... },
  timestamp: Date
}

// Shopfloor Report
{
  type: "report",
  OrderID: String,
  ShopFloorID: String,
  Produced: Number,
  Defective: Number,
  Equipment: String,
  Line: String,
  MESStatus: String (Accepted|Rejected),
  timestamp: Date
}

// Combined Report
{
  type: "combined_report",
  ProductionScheduleID: String,
  Status: "Completed",
  Quantity: {
    Produced: Number,
    Defective: Number,
    Unit: String
  },
  EquipmentUsed: [String],
  timestamp: Date,
  userId: String
}

// Shopfloor Status
{
  type: "shopfloor_status",
  ShopFloorID: String,
  Capacity: Number,
  Remaining: Number,
  OrderID: String,
  LastActive: Date
}
```

### shopfloors.[shopfloorX]
```javascript
// Capacity Record
{
  type: "capacity",
  weeklyCapacity: Number,
  remainingCapacity: Number,
  timestamp: Date
}

// Report Record
{
  type: "report",
  OrderID: String,
  Produced: Number,
  Defective: Number,
  Equipment: String,
  Line: String,
  Remaining: Number,
  timestamp: Date
}
```

---

## MQTT Topics

| Topic | Publisher | Subscriber | Payload |
|-------|-----------|------------|---------|
| `mes/order` | ERP Backend | MES Server | Order object |
| `shopfloor/report` | Shopfloors | MES Server | Production report |
| `shopfloor/instruction` | MES Server | Shopfloors | Allocation instructions |
| `shopfloor/capacity` | Shopfloors | MES Server | Capacity heartbeat |
| `mes/report` | MES Server | ERP Backend | Combined report |

---

## Features

### ✅ Core Features
- Multi-user authentication with role-based access
- Google OAuth integration
- Real-time order tracking
- Dynamic production allocation
- Shopfloor capacity management
- Production reporting with accept/reject workflow
- Combined report generation
- Real-time status monitoring
- Comprehensive analytics and reporting

### ✅ Advanced Features
- MQTT-based real-time messaging
- Automatic capacity restoration from database
- Heartbeat-based shopfloor health monitoring
- User-specific order filtering
- Report deduplication and validation
- Defective quantity calculation for rejected reports
- Persistent storage across restarts
- Comment/instruction logging for shopfloors

### 🔒 Security Features
- JWT token authentication
- httpOnly cookies for XSS protection
- Password hashing with bcrypt
- Role-based route protection
- CORS configuration

---

## Project Structure

```
project2/
├── backend/
│   ├── server.js           # Auth server with JWT & OAuth
│   ├── erp.js              # ERP API router
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.js          # Main React app with routing
│   │   ├── pages/          # All page components
│   │   │   ├── Login.js
│   │   │   ├── Dashboard.js
│   │   │   ├── ERP.js
│   │   │   ├── MES.js
│   │   │   ├── Shopfloor.js
│   │   │   └── MESReports.js
│   │   ├── services/
│   │   │   └── api.js      # API service functions
│   │   └── styles/         # CSS files
│   └── package.json
├── mqtt/
│   ├── mes.js              # MES server (Port 4000)
│   ├── heartbeatserver.js  # Heartbeat server (Port 4001)
│   ├── shoopfloor1.js      # Shopfloor 1 (Port 5101)
│   ├── shoopfloor2.js      # Shopfloor 2 (Port 5102)
│   ├── shoopfloor3.js      # Shopfloor 3 (Port 5103)
│   ├── shoopfloor4.js      # Shopfloor 4 (Port 5104)
│   ├── shoopfloor5.js      # Shopfloor 5 (Port 5105)
│   └── lib/
│       └── authdb.js       # Helper for fetching userId from authDB
├── package.json
└── README.md
```

---

## Contributing

This project follows ISA-95 manufacturing standards. When contributing:
1. Maintain separation between ERP, MES, and Shopfloor layers
2. Use MQTT for asynchronous communication
3. Follow the existing authentication patterns
4. Update this README for any architectural changes

---

## License

ISC

---

## Authors

Developed as part of ISA95 Factory Management System implementation.
