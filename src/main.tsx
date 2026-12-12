import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import { HomeDashboard, type AppTab } from "./components/HomeDashboard";
import { CestouLogo, IconHome } from "./components/CestouIcons";

function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("home");

  if (activeTab === "home") {
    return <HomeDashboard activeTab={activeTab} onSelectTab={setActiveTab} />;
  }

  const titulos: Record<AppTab, string> = {
    home: "Home",
    compras: "Ir às Compras",
    despensa: "Despensa",
    compartilhada: "Compra em Conjunto",
    cardapio: "Cardápio",
    "cardapio-especial": "Cardápio Especial",
    "custo-kg": "Custo por Kg",
    "nota-fiscal": "Nota Fiscal",
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-20">
      <header className="bg-white px-5 py-4 shadow-sm border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CestouLogo size={38} />
          <h1 className="text-lg font-bold text-[#4169E1]">{titulos[activeTab]}</h1>
        </div>
        <button
          onClick={() => setActiveTab("home")}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold"
        >
          <IconHome size={22} />
          Voltar
        </button>
      </header>

      <main className="p-6 text-center mt-10">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs">
          <p className="text-base font-bold text-[#1E293B]">{titulos[activeTab]}</p>
          <p className="text-sm text-[#64748B] mt-2">
            Tela pronta para construirmos esta função passo a passo!
          </p>
          <button
            onClick={() => setActiveTab("home")}
            className="mt-5 w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-sm font-bold"
          >
            Voltar para a Tela Inicial
          </button>
        </div>
      </main>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
