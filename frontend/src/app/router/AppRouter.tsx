import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/app/layouts/AppLayout";
import { DashboardPage } from "@/modules/dashboard/pages/DashboardPage";
import { Home } from "@/modules/dashboard/pages/Home";
import { ImportWorkspace } from "@/modules/data-import/pages/ImportWorkspace";
import { PlaceholderPage } from "@/shared/components/feedback/PlaceholderPage";

const placeholderRoutes = [
  { path: "product/segmentation", title: "Customer segmentation" },
  { path: "product/predictions", title: "Churn signals" },
  { path: "product/intelligence", title: "Business intelligence" },
  { path: "solutions/retail", title: "For Retail" },
  { path: "solutions/ecommerce", title: "For E-commerce" },
  { path: "solutions/saas", title: "For SaaS" },
  { path: "solutions/finance", title: "For Financial Services" },
  { path: "solutions/healthcare", title: "For Healthcare" },
  { path: "resources/docs", title: "Documentation" },
  { path: "resources/api", title: "API reference" },
  { path: "resources/blog", title: "Blog" },
  { path: "resources/case-studies", title: "Case studies" },
  { path: "resources/help", title: "Help center" },
  { path: "developers", title: "Developers" },
  { path: "customers", title: "Customers" },
  { path: "pricing", title: "Pricing" },
  { path: "imports", title: "Imports" },
  { path: "analytics", title: "Analytics" },
  { path: "settings", title: "Settings" },
  { path: "login", title: "Sign in" },
  { path: "register", title: "Get started" }
] as const;

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Home />} />
          <Route path="product/overview" element={<DashboardPage />} />
          <Route path="product/data-import" element={<Navigate to="/imports" replace />} />
          <Route path="imports/:importId" element={<ImportWorkspace />} />
          {placeholderRoutes.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={<PlaceholderPage title={route.title} />}
            />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
