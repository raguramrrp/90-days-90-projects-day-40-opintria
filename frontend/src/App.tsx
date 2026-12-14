import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { DashboardPage } from "./pages/DashboardPage";
import { ReviewAnalyzerPage } from "./pages/ReviewAnalyzerPage";
import { ReviewExplorerPage } from "./pages/ReviewExplorerPage";
import { ReviewDetailPage } from "./pages/ReviewDetailPage";
import { ProductIntelligencePage } from "./pages/ProductIntelligencePage";
import { ProductDetailPage } from "./pages/ProductDetailPage";
import { PriceComparisonPage } from "./pages/PriceComparisonPage";
import { CompareProductsPage } from "./pages/CompareProductsPage";
import { TrustIntelligencePage } from "./pages/TrustIntelligencePage";
import { ReviewerIntelligencePage } from "./pages/ReviewerIntelligencePage";
import { ReviewerDetailPage } from "./pages/ReviewerDetailPage";
import { InvestigationsPage } from "./pages/InvestigationsPage";
import { InvestigationDetailPage } from "./pages/InvestigationDetailPage";
import { ReportsPage } from "./pages/ReportsPage";
import { DataSourcesPage } from "./pages/DataSourcesPage";
import { SettingsPage } from "./pages/SettingsPage";

export function AppRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/review-analyzer" element={<ReviewAnalyzerPage />} />
        <Route path="/reviews" element={<ReviewExplorerPage />} />
        <Route path="/reviews/:id" element={<ReviewDetailPage />} />
        <Route path="/products" element={<ProductIntelligencePage />} />
        <Route path="/products/:id" element={<ProductDetailPage />} />
        <Route path="/price-comparison" element={<PriceComparisonPage />} />
        <Route path="/compare" element={<CompareProductsPage />} />
        <Route path="/trust-intelligence" element={<TrustIntelligencePage />} />
        <Route path="/reviewer-intelligence" element={<ReviewerIntelligencePage />} />
        <Route path="/reviewers/:id" element={<ReviewerDetailPage />} />
        <Route path="/investigations" element={<InvestigationsPage />} />
        <Route path="/investigations/:id" element={<InvestigationDetailPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/data-sources" element={<DataSourcesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}

export default AppRoutes;
