import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { ListChecks, LogOut } from "lucide-react";

import { Logo } from "@/components/logo";
import { PagePending } from "@/components/route-states";
import { supabase } from "@/integrations/supabase/client";

// Usuário já conferido com o servidor nesta visita; as trocas de aba usam a sessão local.
let verifiedUserId: string | null = null;

async function ensureProfile(user: User) {
  const meta = user.user_metadata as Record<string, unknown>;
  const text = (key: string) => (typeof meta[key] === "string" ? (meta[key] as string) : null);
  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    email: user.email ?? null,
    full_name: text("full_name") ?? text("name"),
    avatar_url: text("avatar_url") ?? text("picture"),
  });
  if (error) console.error("[perfil]", error.message);
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: local } = await supabase.auth.getSession();
    let user = local.session?.user ?? null;
    if (user && verifiedUserId !== user.id) {
      const { data } = await supabase.auth.getUser();
      user = data.user;
      if (user) {
        verifiedUserId = user.id;
        await ensureProfile(user);
      }
    }
    if (!user) {
      verifiedUserId = null;
      throw redirect({
        to: "/auth",
        search: location.pathname === "/lista" ? {} : { redirect: location.href },
      });
    }
    return { user };
  },
  pendingComponent: PagePending,
  component: AppLayout,
});

const tabs = [
  // As abas Compras, Despensa e Comparar entram aqui quando as telas forem criadas.
  { to: "/lista", label: "Lista", icon: ListChecks },
] as const;

function AppLayout() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const meta = user.user_metadata as Record<string, unknown>;
  const name =
    (typeof meta["full_name"] === "string" && meta["full_name"]) || user.email || "Você";

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="mx-auto min-h-dvh max-w-md">
      <header className="flex items-center gap-3 px-4 pb-2 pt-4">
        <Logo className="size-9 rounded-[0.7rem]" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold leading-tight tracking-tight text-primary">Cestou</p>
          <p className="truncate text-xs text-muted-foreground">{name}</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          aria-label="Sair"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <LogOut className="size-5" />
        </button>
      </header>

      <main className="px-4 pb-safe-nav">
        <Outlet />
      </main>

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-md grid-flow-col auto-cols-fr px-2 pb-[env(safe-area-inset-bottom)]">
          {tabs.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-semibold text-muted-foreground"
              activeProps={{ className: "text-primary", "aria-current": "page" }}
            >
              <span className="flex h-8 w-14 items-center justify-center rounded-full transition-colors group-aria-[current=page]:bg-accent">
                <Icon className="size-[1.35rem]" />
              </span>
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
