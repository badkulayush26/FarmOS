# FarmOS 🌾

FarmOS is a modern, activity-centric Agricultural Operations Hub and Management Platform built with Next.js App Router, Tailwind CSS, TypeScript, and Supabase.

## ✨ Key Features

- 📊 **Operations Hub & Real-time Dashboard**: Track field KPIs, active machinery, labor allocation, and weather context.
- 📋 **Activity-Centric Management & Planner**: Manage tasks, scheduled agricultural operations, and historical activity feeds.
- ⚠️ **Critical Status & Alerts System**: Automated alerts for equipment maintenance, fuel reserves, soil moisture, and weather alerts.
- 🛰️ **Field Surveillance & Monitoring**: Sector camera feeds and environmental monitoring.
- ⚡ **Supabase Integration**: Data persistence for tasks, activity logs, and system alerts.
- 🎨 **Modern Farm Operations Design System**: Material 3 inspired tokens, custom color palette, responsive bento-grid layouts.

## 🏗️ Architecture & Docs

Detailed Architecture Decision Records (ADRs) are available in the [`docs/`](./docs) folder:
- [ADR-001: Multi-Tenant Schema](./docs/ADR-001-Multi-Tenant.md)
- [ADR-002: Next.js App Router](./docs/ADR-002-NextJS-AppRouter.md)
- [ADR-003: PostGIS Spatial Data](./docs/ADR-003-PostGIS.md)
- [ADR-004: Activity-Centric Architecture](./docs/ADR-004-Activity-Centric-Architecture.md)
- [ADR-005: Role-Based Access Control (RBAC)](./docs/ADR-005-RBAC.md)
- [ADR-006: React Query Integration](./docs/ADR-006-ReactQuery.md)
- [ADR-007: File Storage & Media](./docs/ADR-007-FileStorage.md)
- [ADR-008: Notification System](./docs/ADR-008-NotificationSystem.md)

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/<YOUR_USERNAME>/FarmOS.git
   cd FarmOS
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   Copy `.env` example and configure your Supabase credentials:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

4. Run the development server:
   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) with your browser to view the application.

## 🛠️ Built With

- **Framework**: [Next.js 13](https://nextjs.org/) (App Router)
- **Database / Auth**: [Supabase](https://supabase.com/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **Icons**: [Lucide React](https://lucide.dev/) & Google Material Symbols
- **UI Components**: Radix UI primitives
