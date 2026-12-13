import { createFileRoute } from "@tanstack/react-router";
import { AdminReceitasScreen } from "../components/AdminReceitasScreen";

export const Route = createFileRoute("/admin-receitas")({
  component: AdminReceitasScreen,
});
