# Frontend

React and TypeScript application organized by business module.

## Run locally

```bash
npm install
copy .env.example .env
npm run dev
```

The API base URL defaults to `http://localhost:8000/api/v1` and can be overridden with `VITE_API_BASE_URL`.

## Verify

```bash
npm test
npm run build
```

Feature modules follow the documented boundaries in `../Documentation/06_FRONTEND/`.
