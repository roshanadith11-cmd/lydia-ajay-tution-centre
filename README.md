# 🎓 Lydia Tuition Portal - Full Stack Web Application

A complete tuition management web application with backend, role-based access control (RBAC), and real-time notifications. Built with **Node.js, Express, SQLite, JWT** and plain **HTML/CSS/JS** frontend.

## 📋 Features

### Role-Based Access Control (RBAC)
| Role | Login Credentials | Capabilities |
|------|------------------|--------------|
| **Student** | Name + DOB | View topics, homework, submit doubts, track progress, notifications |
| **Parent** | Parent name + Child name + DOB | View child's topics/progress, request focus areas, notifications |
| **Teacher** | Name + Serial Code + DOB | Save topics, assign homework, view/resolve doubts, record progress, send notifications |
| **Admin** | Name/Email + DOB | Add/remove users, manage boards/schools/classes, send bulk notifications |

### Student Features
- ✅ View today's topics covered by teachers
- ✅ View & update homework status
- ✅ Submit doubts (notifies teacher)
- ✅ View learning progress & scores
- ✅ Receive notifications

### Teacher Features
- ✅ Save today's topic consumption (notifies students)
- ✅ Assign homework (notifies students)
- ✅ View & resolve student doubts
- ✅ View parent focus requirements
- ✅ Record learning progress (notifies parents)
- ✅ Send notifications to classes/boards/schools/all

### Parent Features
- ✅ View topics covered today for child
- ✅ View child's learning progress
- ✅ Request focus areas (notifies all teachers of that child)
- ✅ Receive notifications

### Admin Features
- ✅ Add/remove/deactivate any user (student, teacher, parent)
- ✅ Manage boards, schools, classes, subjects (grouping system)
- ✅ Send notifications to whole tuition, board, school, class, or individual
- ✅ View system statistics

### Notification System
- Send to: **Whole Tuition** | **Board** | **School** | **Class/Grade** | **Individual** | **Custom (comma-separated IDs)**
- Sent by: **Teacher** or **Admin**
- Student/Parent doubts → notify assigned teacher
- Parent requirements → notify all teachers of that student
- Progress updates → notify parent

## 🗂️ Project Structure

```
lydia-tuition/
├── backend/
│   ├── package.json
│   ├── .env
│   ├── database.sqlite          (auto-created)
│   └── src/
│       ├── server.js            (Express app entry point)
│       ├── config/
│       │   └── db.js            (SQLite connection + seed data)
│       ├── middleware/
│       │   └── auth.js          (JWT verify + RBAC)
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── userController.js
│       │   ├── studentController.js
│       │   └── notificationController.js
│       └── routes/
│           ├── auth.js
│           ├── users.js
│           ├── students.js
│           ├── notifications.js
│           └── master.js
├── frontend/
│   ├── index.html               (Landing page)
│   ├── style.css
│   ├── js/
│   │   └── api.js               (Fetch wrapper + auth helpers)
│   ├── login/
│   │   ├── student-login.html
│   │   ├── teacher-login.html
│   │   ├── parent-login.html
│   │   └── admin-login.html
│   ├── dashboard/
│   │   ├── student-dashboard.html
│   │   ├── teacher-dashboard.html
│   │   ├── parent-dashboard.html
│   │   └── admin-dashboard.html
│   ├── topics.html
│   ├── homework.html
│   ├── doubts.html
│   ├── progress.html
│   ├── requirements.html
│   ├── notifications.html
│   ├── users.html               (Admin user management)
│   └── master.html              (Admin master data)
├── .gitignore
├── README.md
└── DEPLOY.md
```

## 🚀 Quick Start (Local Development)

### Prerequisites
- Node.js (v18 or higher)
- npm

### 1. Install backend dependencies
```bash
cd backend
npm install
```

### 2. Start the server
```bash
npm start
```

Backend runs at: **http://localhost:5000**

### 3. Access the app
Open **http://localhost:5000** in your browser.

### 🔑 Demo Login Credentials

| # | Role | Name / Email | Password (= DOB) | Extra Info |
|---|------|-------------|------------------|------------|
| 1 | Admin | `admin@lydiatuition.com` or `Admin User` | `2000-01-01` | Serial: `ADM001` |
| 2 | Teacher | `Roshan Teacher` | `1985-05-15` | Serial: `TCH001` |
| 3 | Student | `Arjun Kumar` | `2010-03-15` | Roll: `STU001` |
| 4 | Student | `Priya Sharma` | `2011-07-22` | Roll: `STU002` |
| 5 | Parent | `Rajesh Kumar` | `1982-11-10` | Child: `Arjun Kumar` |
| 6 | Parent | `Sunita Sharma` | `1984-04-18` | Child: `Priya Sharma` |

**Login rules (password is always your Date of Birth in `YYYY-MM-DD` format):**
- **Student**: Name + DOB (+ Password=DOB)
- **Parent**: Parent Name + DOB (+ Password=DOB) — child name auto-linked
- **Teacher**: Name + Serial Code + DOB (+ Password=DOB)
- **Admin**: Name or Email + DOB (+ Password=DOB)

## 🌐 Free Deployment & Hosting

See **DEPLOY.md** for step-by-step free hosting instructions.

### Recommended Free Stack
| Component | Free Host | Notes |
|-----------|-----------|-------|
| Frontend (static HTML) | **Netlify** or **Vercel** | Drag-and-drop or Git connect |
| Backend (Node.js API) | **Render** or **Railway** | Free tier (spins down after inactivity) |
| Database | **SQLite** (file) or **Render PostgreSQL** | SQLite for simplicity; PostgreSQL for production |

## 🔐 Security Notes

- Passwords are hashed with **bcrypt** (10 salt rounds)
- Authentication via **JWT** (7-day expiry)
- Role-based access control on all routes
- CORS configured
- ⚠️ Change `JWT_SECRET` in `.env` before production
- ⚠️ For production, use **PostgreSQL** instead of SQLite

## 📧 Email Notifications

The app supports optional SMTP email notifications. Configure in `.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

## 🛠️ Recommended Enhancements (Before Production)

1. **Real-time notifications** - Add Socket.io for instant doubt/progress alerts
2. **Email/SMS integration** - Send actual emails/SMS instead of in-app notifications
3. **File uploads** - Allow teachers to upload worksheets, students to submit homework photos
4. **Payment module** - Track tuition fee payments per student
5. **Attendance tracking** - Mark daily attendance per class
6. **Exam/result module** - Enter exam marks, generate report cards
7. **Password reset** - Email-based password reset flow
8. **Profile photos** - User avatar uploads
9. **Audit log** - Track admin actions (who added/removed whom)
10. **Multi-language support** - For diverse student/parent backgrounds

## 📄 License

MIT License
