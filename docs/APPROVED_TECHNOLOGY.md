# BoardConnect — Complete Technology Stack

## 1. Programming Languages

| Technology | Purpose |
|---|---|
| JavaScript (ES Modules) | Frontend and backend programming |
| JSX | React components |
| HTML5 | Website structure |
| CSS3 | Styling and responsive layouts |
| SQL | Database queries |
| JSON | Game states and API communication |

**Language requirement:** JavaScript only — no TypeScript or TSX.

## 2. Frontend

| Technology | Purpose |
|---|---|
| React | Website interface |
| Vite | Development server and build tool |
| React Router | Page navigation |
| Tailwind CSS | Responsive styling |
| Radix UI | Accessible interface components |
| Lucide React | Icons |
| Motion for React | UI animations and transitions |
| Zustand | Frontend state management |
| TanStack Query | API data fetching and caching |
| React Hook Form | Login and registration forms |
| Zod | Form and data validation |

## 3. Game Development

| Technology | Purpose |
|---|---|
| Phaser 4 | Interactive 2D game rendering |
| WebGL / Canvas | Graphics rendering |
| SVG | Board illustrations and diagrams |
| Howler.js | Game sound effects and audio |
| Phaser Tweens | Game animations |
| JavaScript Game Engines | Individual game rules and mechanics |

## 4. Backend

| Technology | Purpose |
|---|---|
| Node.js 26 LTS | Backend runtime |
| Express.js 5 | REST API |
| Socket.IO | Real-time multiplayer |
| Socket.IO Postgres Adapter | Multiplayer communication across backend instances |
| Node.js Worker Threads | Computationally intensive bot operations |
| node-cron / Render Cron Jobs | Automated background tasks |

## 5. Database

**Primary and only database: Neon Serverless PostgreSQL**

| Technology | Purpose |
|---|---|
| PostgreSQL SQL | Database queries |
| node-postgres (`pg`) | Node.js PostgreSQL client |
| node-pg-migrate | Database migrations |
| PostgreSQL transactions | Reliable multi-step database operations |
| PostgreSQL JSONB | Structured and flexible game-state data |
| PostgreSQL connection pooling | Efficient database connections |

## 6. Authentication and Security

| Technology | Purpose |
|---|---|
| Argon2id | Password hashing |
| Express Session | User sessions |
| connect-pg-simple | Store sessions in PostgreSQL |
| Helmet | HTTP security headers |
| CORS | Cross-origin access control |
| Express Rate Limit | API abuse protection |
| Zod | Input validation |
| Secure HTTP-only cookies | Authentication security |

## 7. Testing and Code Quality

| Technology | Purpose |
|---|---|
| Vitest | Unit and game-logic testing |
| Playwright | Browser testing |
| Supertest | API testing |
| Socket.IO Client | Multiplayer testing |
| ESLint | Code quality and linting |
| Prettier | Code formatting |
| GitHub Actions | Automated testing and CI |

## 8. Hosting and Deployment

| Service | Purpose |
|---|---|
| Vercel | Frontend hosting |
| Render | Backend hosting |
| Neon | PostgreSQL hosting |
| GitHub | Source code and version control |
| Render Cron Jobs | Automated room-code cleanup |
| Pino | Backend logging |

---

## 9. Technology Rules and Architecture Notes

- Use **JavaScript ES Modules** throughout the frontend and backend.
- Do not use **TypeScript** or **TSX**.
- Use **Neon PostgreSQL as the only database**.
- Use **Socket.IO** for real-time multiplayer communication.
- Use the **Socket.IO Postgres Adapter** to support communication across multiple backend instances.
- Use **Phaser 4** for interactive 2D game rendering.
- Keep game rules and mechanics implemented in JavaScript.
- Host the frontend on **Vercel** and the backend on **Render**.
- Use **GitHub Actions** for automated checks and testing.
