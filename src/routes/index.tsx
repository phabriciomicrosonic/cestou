import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HomeDashboard, type AppTab } from "@/components/HomeDashboard";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Cestou — lista de compras, despensa e orçamento",
      "Sua despensa organizada, compras em conjunto e orçamento no lugar.",
    ),
  component: HomeRoutePage,
});

function HomeRoutePage() {
  const navigate = useNavigate();

  const handleSelectTab = (tab: AppTab) => {
    switch (tab) {
      case "home":
        navigate({ to: "/" });
        break;
      case "compras":
      case "compartilhada":
        navigate({ to: "/lista" });
        break;
      case "despensa":
        navigate({ to: "/despensa" });
        break;
      case "cardapio":
        navigate({ to: "/cardapio" });
        break;
      case "cardapio-especial":
        navigate({ to: "/cardapio-especial" });
        break;
      case "custo-kg":
        navigate({ to: "/custo-kg" });
        break;
      case "nota-fiscal":
        navigate({ to: "/nota-fiscal" });
        break;
    }
  };

  return <HomeDashboard activeTab="home" onSelectTab={handleSelectTab} />;
}