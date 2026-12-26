import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";
import AdminDashboardPage from "../../admin/pages/AdminDashboard.jsx";

export function AdminPage() {
  useDocumentTitle("Admin dashboard");
  return <AdminDashboardPage />;
}

export function AdminSimulatorPage() {
  useDocumentTitle("Simulator controls");
  return <AdminDashboardPage />;
}
