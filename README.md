# GBI Gebeya

A university-focused e-commerce marketplace connecting buyers and sellers within the university community.

> **Status:** Initial shared React + Vite frontend foundation. Application features, Supabase schema/auth integration, and deployment workflows are implemented separately by the team.

## Technology Stack

- **Frontend:** React, Vite, JavaScript
- **Backend & Data (planned integration):** Supabase (PostgreSQL, Authentication, Storage, Row Level Security)
- **Hosting (planned):** Cloudflare Pages
- **Collaboration & CI/CD:** GitHub and GitHub Actions

## Prerequisites

- Node.js (current project environment verified on `v26.13.1`)
- npm (verified on `11.20.0`)
- Git

## Installation

```bash
npm install
```

## Environment Configuration

Copy `.env.example` to `.env` for local configuration and provide your Supabase project values (never commit `.env`):

```bash
cp .env.example .env
```

Required placeholder variables in `.env.example`:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

## Development

```bash
npm run dev
```

## Production Build

```bash
npm run build
```

## Repository Structure

```text
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   ├── features/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── services/
│   ├── styles/
│   ├── utils/
│   ├── App.jsx
│   └── main.jsx
├── General-Instructions/
│   └── task.md
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── vite.config.js
└── README.md
```
