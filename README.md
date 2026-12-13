# 🏫 School Management System

A full-stack web application for managing the day-to-day operations of a school — users, classes, subjects, grades, materials, announcements, and more — with dedicated portals for Admins, Teachers, and Students.

---

## ✨ Features

### 🔐 Authentication
- JWT-based login with secure HTTP-only cookies
- Role-based access control: **Admin**, **Teacher**, **Student**
- Suspended-account handling with a dedicated blocked page

### 🛠️ Admin Portal
| Section | Description |
|---|---|
| Dashboard | System overview and quick stats |
| Users | Create and manage admin, teacher, and student accounts |
| Classes | Create classes and assign homeroom teachers |
| Subjects | Manage subjects and link them to classes |
| Assignments | Create and oversee assignments school-wide |
| Materials | Upload and manage learning materials |
| Announcements | Post school-wide announcements |
| Super Settings | System-level configuration |
| Profile | Manage admin profile |

### 👩‍🏫 Teacher Portal
| Section | Description |
|---|---|
| Dashboard | Class summary and upcoming tasks |
| Homeroom | Manage homeroom class and students |
| Students | View student list and details |
| Marks | Record and edit student grades |
| Materials | Upload class materials (PDFs, images, documents) |
| Announcements | Post class-level announcements |
| Schedule | View teaching schedule |
| Analytics | Grade distributions and performance charts |
| Profile | Manage teacher profile |

### 🎒 Student Portal
| Section | Description |
|---|---|
| Dashboard | Enrolled classes, upcoming work, announcements |
| Grades | View grades per subject |
| Materials | Download class materials uploaded by teachers |
| Announcements | Read school and class announcements |
| Report | View and export progress report |
| Profile | Manage student profile |

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 14](https://nextjs.org/) (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Animation | Framer Motion |
| Charts | Recharts |
| Icons | Lucide React |
| Database | MySQL 8 |
| DB Driver | mysql2 |
| Auth | JWT (`jsonwebtoken`) + `bcryptjs` |
| File Uploads | Local filesystem (`public/uploads`) |
| PDF Export | jsPDF + jspdf-autotable |
| Excel Export | ExcelJS, xlsx |
| Testing | Vitest |
| Container | Docker + Docker Compose |

---

## 📁 Project Structure

```
├── database/
│   ├── schema.sql          # All table definitions
│   ├── seed.sql            # Initial/demo data
│   ├── seed_test_data.js   # Script to seed test data
│   └── db-config.js        # DB connection config
├── public/
│   └── uploads/            # Uploaded files (materials, avatars)
├── src/
│   ├── app/
│   │   ├── admin/          # Admin portal pages
│   │   ├── teacher/        # Teacher portal pages
│   │   ├── student/        # Student portal pages
│   │   ├── landing/        # Public landing page
│   │   ├── login/          # Login page
│   │   ├── suspended/      # Suspended account page
│   │   └── api/            # Next.js API routes (REST)
│   ├── components/         # Shared UI components
│   ├── context/            # React context providers
│   ├── hooks/              # Custom React hooks
│   ├── lib/                # Utilities, DB helpers, auth
│   └── middleware.ts       # Route protection middleware
├── .env.example            # Environment variable template
├── .env.local              # Local environment variables (not committed)
├── docker-compose.yml      # Docker orchestration
├── Dockerfile              # Production container build
└── tailwind.config.ts      # Tailwind configuration
```

---

## 🚀 Local Setup

### Prerequisites

- **Node.js** 18+
- **MySQL 8** running locally (or use Docker)

---

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

Edit `.env.local` with your local values:

```env
# Database
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=school_user
DB_PASSWORD=your_password
DB_NAME=school_db

# Auth — generate with: openssl rand -hex 64
JWT_SECRET=replace_with_64_char_random_hex_string

# Next.js
NEXT_PUBLIC_APP_URL=http://localhost:3000
NODE_ENV=development
```

### 3. Set up the database

Create the database in MySQL, then run the schema:

```bash
mysql -u root -p -e "CREATE DATABASE school_db;"
mysql -u root -p school_db < database/schema.sql
```

Optionally seed demo data:

```bash
mysql -u root -p school_db < database/seed.sql
```

### 4. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🐳 Docker Setup

Build and start all services (MySQL + Next.js app) with one command:

```bash
# Copy and configure the env file first
cp .env.example .env.local

docker-compose up --build
```

The app is available at [http://localhost:3000](http://localhost:3000).

> **Note:** `DB_HOST` must be `db` (the Docker service name) when running via Docker Compose, not `127.0.0.1`.

To stop:
```bash
docker-compose down
```

To stop and remove all data volumes:
```bash
docker-compose down -v
```

---

## 🧪 Running Tests

```bash
# Single run
npm test

# Watch mode
npm run test:watch
```

---

## 📦 Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run tests once (Vitest) |
| `npm run test:watch` | Run tests in watch mode |
