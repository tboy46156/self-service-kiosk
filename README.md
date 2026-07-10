# Self-Service Kiosk Platform

A modern, enterprise-grade self-service ordering solution designed to transform restaurant operations and maximize customer satisfaction.

## The Problem We Solve

I built this platform after witnessing a genuine operational crisis at a restaurant I had developed a website for. Despite having a strong online presence, they were losing customers due to a critical bottleneck at the point of sale: **overwhelmed staff** struggling to keep up with order volume, resulting in **significant order accuracy issues** and frustrated customers.

The restaurant needed a way to:
- **Decouple customer ordering from staff capacity** — let the kiosk handle order intake while staff focuses on quality and service
- **Eliminate human transcription errors** — orders are digitally submitted directly to the kitchen
- **Streamline kitchen workflows** — real-time visibility into order status and queuing

This platform is the solution to that problem.

## What It Does

A complete, production-ready self-service ordering ecosystem:

- **Customer-Facing Kiosk** — Intuitive digital menu with item customization, cart management, and secure payment integration
- **Kitchen Display System (KDS)** — Real-time order visibility with status tracking and queue management  
- **Admin Dashboard** — Menu management, pricing controls, order analytics, and device administration
- **Multi-Location Support** — Scalable architecture supporting multiple restaurants and locations
- **Enterprise Security** — Device pairing, role-based access control, and comprehensive audit trails

## Key Features

### Operational Excellence
- **Order Accuracy** — 100% digital ordering eliminates transcription errors
- **Capacity Optimization** — Process more orders with the same staffing level
- **Real-Time Insights** — Kitchen staff has immediate visibility into incoming orders
- **Queue Management** — Intelligent order prioritization and fulfillment tracking

### Customer Experience  
- **Frictionless Ordering** — Intuitive interface designed for high throughput
- **Customization & Control** — Full menu customization options with clear pricing
- **Fast Service** — Reduced wait times through parallel order processing
- **Multiple Fulfillment Options** — Support for dine-in, takeout, and future delivery integration

### Business Intelligence
- **Order Analytics** — Track sales, popular items, and customer patterns
- **Menu Optimization** — Data-driven pricing and menu engineering
- **Staff Efficiency** — Measure kitchen throughput and order fulfillment times

## Technology Stack

- **Frontend:** Next.js 16 with React 19 (TypeScript)
- **Backend:** Supabase (PostgreSQL + Auth + Real-time)
- **Infrastructure:** Modern serverless architecture
- **Testing:** Comprehensive unit, component, and E2E test coverage
- **Security:** Industry-standard encryption and access controls

## Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn

### Development Setup

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase credentials

# Run development server
npm run dev

# Open http://localhost:3000
```

### Running Tests

```bash
# Unit and component tests
npm run test

# Database tests
npm run test:db

# End-to-end tests
npm run test:e2e
```

### Seed Data

```bash
# Create admin user
npm run seed:admin

# Create demo devices
npm run seed:devices
```

## Project Status

**v1 Production-Ready** — Fully implemented and stress-tested with:
- ✅ 327 unit tests
- ✅ 112 database tests  
- ✅ 5 comprehensive E2E browser tests
- ✅ Security hardening and penetration testing
- ✅ Multi-language support (English/Danish)
- ✅ Network resilience and rate limiting

Ready for deployment and pilot operations.

## Deployment

Deploy to Vercel with a single click:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FBiggestdaddy101%2Fself-service-kiosk&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY&root-directory=.)

Or deploy to any Node.js hosting platform with:

```bash
npm run build
npm run start
```

## Architecture Overview

The platform follows a three-tier architecture:

1. **Client Tier** — Kiosk UI, Admin Dashboard, KDS Display
2. **Application Tier** — Next.js server with API routes and real-time subscriptions
3. **Data Tier** — Supabase PostgreSQL with row-level security policies

Real-time updates are handled via Supabase's WebSocket subscriptions, ensuring kitchen staff sees orders instantly.

## Security

- Device-based authentication with unique pairing keys
- Restaurant-scoped data isolation  
- Row-level security (RLS) policies on all tables
- Secure payment processing (PCI-compliant)
- Audit logging of all administrative actions
- Protection against common attacks (injection, CSRF, etc.)

## Documentation

- [Demo & Pilot Guide](./docs/DEMO-KLAR.md) — Ready-to-run instructions
- [Architecture & Design](./docs/V1-FAERDIG.md) — Technical deep-dive
- [Integration Guide](./docs/PRINTERE-POS-OG-INTEGRATIONER.md) — POS and hardware integration

## Roadmap

- **Phase 2:** Payment gateway integration (Loomis Pay)
- **Phase 3:** Offline-first functionality with sync
- **Phase 4:** Advanced analytics and reporting
- **Phase 5:** Multi-location management & scaling

## Support & Contribution

This is an active project. For issues, feature requests, or contributions, please open an issue or pull request.

## License

MIT License — See LICENSE file for details

---

**Built with the conviction that technology should solve real business problems.** This platform directly addresses order accuracy and operational bottlenecks that cost restaurants customers and revenue.
