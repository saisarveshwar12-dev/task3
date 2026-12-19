# TaskFlow — Collaborative Project Management Tool

TaskFlow is a full-stack SaaS project management web application inspired by Trello, Asana, and Linear. It supports multi-user collaboration, role-based access control, Kanban boards with drag-and-drop, task assignments, threaded comments with edit history, file attachments, in-app notifications, and real-time updates powered by Socket.IO.

## Technology Stack

- **Frontend:** HTML5, CSS3 (Light & Dark themes, responsive layout), Vanilla JavaScript, Day.js
- **Backend:** Node.js, Express.js (REST API), Multer (file uploads)
- **Database:** MongoDB & Mongoose (with automatic `MongoMemoryServer` fallback when `USE_MEMORY_DB=true` or local `mongod` is unavailable)
- **Authentication & Security:** JWT (`jsonwebtoken`), `bcryptjs` password hashing, project membership authorization
- **Real-Time:** Socket.IO with JWT-authenticated connections and authorized project rooms

## Project Structure

```text
taskflow/
├── frontend/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── dashboard.html
│   ├── projects.html
│   ├── project-board.html
│   ├── my-tasks.html
│   ├── profile.html
│   ├── notifications.html
│   ├── css/styles.css
│   ├── js/
│   └── assets/
├── backend/
│   ├── config/db.js
│   ├── models/
│   ├── controllers/
│   ├── routes/
│   ├── middleware/
│   ├── services/
│   ├── sockets/socketHandler.js
│   ├── uploads/
│   ├── tests/api.test.js
│   ├── seed.js
│   └── server.js
├── package.json
├── .env.example
└── README.md
```

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Set `USE_MEMORY_DB=true` to run immediately without a local MongoDB daemon, or set `MONGO_URI` to your MongoDB connection string.

3. **Seed sample data (optional for external MongoDB; automatic for in-memory DB):**
   ```bash
   npm run seed
   ```
   Seeded demo accounts (password: `Password123!`):
   - `alex@taskflow.io` (Product Lead)
   - `maya@taskflow.io` (Senior Frontend Engineer)
   - `liam@taskflow.io` (Backend Architect)
   - `sofia@taskflow.io` (UI/UX Designer)

4. **Start the server:**
   ```bash
   npm start
   ```
   Open `http://localhost:5000` in your browser.

5. **Run integration tests:**
   ```bash
   npm test
   ```

## REST API Reference

### Authentication
- `POST /api/auth/register` — Register a new user (`name`, `username`, `email`, `password`)
- `POST /api/auth/login` — Authenticate and receive a JWT
- `GET /api/auth/me` — Get current authenticated user
- `PUT /api/auth/profile` — Update profile and optional avatar image (`multipart/form-data`)
- `PUT /api/auth/password` — Update password
- `GET /api/auth/users/search?q=` — Search users to invite to a project

### Projects
- `GET /api/projects/dashboard/summary` — Personalized dashboard KPIs, deadlines, and activity feed
- `POST /api/projects` — Create a project
- `GET /api/projects` — List projects accessible to the user
- `GET /api/projects/:id` — Get project details (members/owners only)
- `PUT /api/projects/:id` — Update project (owner only)
- `DELETE /api/projects/:id` — Delete project and its tasks (owner only)
- `POST /api/projects/:id/members` — Add team member (owner only)
- `DELETE /api/projects/:id/members/:userId` — Remove team member (owner only)
- `POST /api/projects/:id/columns` — Add Kanban column
- `PUT /api/projects/:id/columns` — Rename Kanban column
- `DELETE /api/projects/:id/columns/:columnName` — Delete empty Kanban column

### Tasks
- `POST /api/tasks` — Create a task in a project
- `GET /api/tasks/project/:projectId` — List project tasks (supports `priority`, `assignedTo`, `search`, `status` query params)
- `GET /api/tasks/my-tasks` — List tasks assigned to the logged-in user
- `GET /api/tasks/:id` — Get task details
- `PUT /api/tasks/:id` — Update task
- `DELETE /api/tasks/:id` — Delete task (creator or project owner)
- `PATCH /api/tasks/:id/status` — Update task status/column
- `PATCH /api/tasks/:id/assign` — Assign or reassign task to a project member
- `POST /api/tasks/:id/attachments` — Upload a file attachment (`multipart/form-data`, field `file`)

### Comments
- `POST /api/tasks/:id/comments` — Add a comment to a task
- `GET /api/tasks/:id/comments` — List comments for a task
- `PUT /api/comments/:id` — Edit own comment (preserves edit history)
- `DELETE /api/comments/:id` — Delete own comment

### Notifications
- `GET /api/notifications` — List user notifications & unread count
- `PATCH /api/notifications/:id/read` — Mark single notification as read
- `PATCH /api/notifications/read-all` — Mark all notifications as read
