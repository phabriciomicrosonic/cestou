import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Copy,
  Link2,
  Loader2,
  LogOut,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Chips } from "@/components/chips";
import { JoinForm } from "@/components/join-form";
import { PhotoButton } from "@/components/photo-button";
import { PageError, PageNotFound, PagePending } from "@/components/route-states";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { setActiveListId, useActiveList } from "@/hooks/use-active-list";
import { useItemMutations } from "@/hooks/use-list-items";
import { useListRealtime } from "@/hooks/use-list-realtime";
import { supabase } from "@/integrations/supabase/client";
import { identifyProduct } from "@/lib/ai.functions";
import { parseNumber } from "@/lib/calc";
import {
  CATEGORIES,
  UNITS,
  formatBRL,
  formatQty,
  matchCategory,
  matchUnit,
  toInput,
} from "@/lib/cestou";
import { pageHead } from "@/lib/head";
import { itemsQuery, listsQuery, membersQuery, type ShoppingList } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/lista")({
  head: () =>
    pageHead(
      "Lista de compras — Cestou",
      "Monte sua lista de compras e compre em conjunto, com tudo sincronizado ao vivo.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(listsQuery),
  pendingComponent: PagePending,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  component: ListaPage,
});

function ListaPage() {
  const { user } = Route.useRouteContext();
  const { lists, active } = useActiveList();

  if (!active) {
    return (
      <div className="space-y-4 pt-2">
        <section className="surface-card p-5">
          <h1 className="text-xl font-extrabold">Crie sua primeira lista</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Dê um nome e comece a adicionar o que precisa comprar.
          </p>
          <div className="mt-4">
            <NewListForm userId={user.id} />
          </div>
        </section>
        <section className="surface-card p-5">
          <h2 className="font-bold">Recebeu um convite?</h2>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">
            Digite o código para entrar na lista de outra pessoa.
          </p>
          <JoinForm />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-2">
      <ListSwitcher lists={lists} activeId={active.id} userId={user.id} />
      <ActiveList key={active.id} list={active} userId={user.id} />
    </div>
  );
}

function NewListForm({ userId, onCreated }: { userId: string; onCreated?: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const create = useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await supabase
        .from("shopping_lists")
        .insert({ owner_id: userId, title: name })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      setActiveListId(id);
      setTitle("");
      onCreated?.();
    },
    onError: () => {
      toast.error("Não foi possível criar a lista.");
    },
  });

  return (
    <form
      className="flex gap-2"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        create.mutate(title.trim() || "Minha Lista");
      }}
    >
      <Input
        aria-label="Nome da lista"
        placeholder="Ex.: Compras do mês"
        value={title}
        maxLength={60}
        onChange={(e) => setTitle(e.target.value)}
        className="h-12 min-w-0 flex-1 rounded-xl"
      />
      <Button type="submit" className="h-12 rounded-xl px-5" disabled={create.isPending}>
        {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
        Criar
      </Button>
    </form>
  );
}

function ListSwitcher({
  lists,
  activeId,
  userId,
}: {
  lists: ShoppingList[];
  activeId: string;
  userId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="scrollbar-none -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1">
      {lists.map((list) => (
        <button
          key={list.id}
          type="button"
          aria-pressed={list.id === activeId}
          onClick={() => setActiveListId(list.id)}
          className={cn(
            "shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
            list.id === activeId
              ? "border-primary bg-primary text-primary-foreground shadow-brand"
              : "border-border bg-card text-muted-foreground",
          )}
        >
          {list.title}
        </button>
      ))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="flex shrink-0 items-center gap-1 rounded-full border border-dashed border-primary/50 px-4 py-2 text-sm font-semibold text-primary"
          >
            <Plus className="size-4" /> Nova lista
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nova lista</DialogTitle>
            <DialogDescription>Crie uma lista ou entre em uma com o código.</DialogDescription>
          </DialogHeader>
          <NewListForm userId={userId} onCreated={() => setOpen(false)} />
          <div className="flex items-center gap-3 text-xs font-semibold uppercase text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
          </div>
          <JoinForm onJoined={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ActiveList({ list, userId }: { list: ShoppingList; userId: string }) {
  const queryClient = useQueryClient();
  const { live, notify } = useListRealtime(list.id);
  const { data: items = [], isPending } = useQuery(itemsQuery(list.id));
  const { data: memberCount = 0 } = useQuery(membersQuery(list.id));
  const { add, update, remove } = useItemMutations(list.id, userId, notify);
  const [filter, setFilter] = useState("todas");
  const isOwner = list.owner_id === userId;
  const people = memberCount + 1;

  const categories = [...new Set(items.map((i) => i.category ?? "Geral"))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const visible = filter === "todas" ? items : items.filter((i) => (i.category ?? "Geral") === filter);
  const pending = visible.filter((i) => !i.is_checked);
  const done = visible.filter((i) => i.is_checked);

  const leaveOrDelete = useMutation({
    mutationFn: async () => {
      const request = isOwner
        ? supabase.from("shopping_lists").delete().eq("id", list.id)
        : supabase.from("list_members").delete().eq("list_id", list.id).eq("user_id", userId);
      const { error } = await request;
      if (error) throw error;
    },
    onSuccess: async () => {
      notify();
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      toast.success(isOwner ? "Lista excluída." : "Você saiu da lista.");
    },
    onError: () => {
      toast.error(
        isOwner
          ? "Não foi possível excluir. Remova os itens da lista e tente de novo."
          : "Não foi possível sair da lista.",
      );
    },
  });

  return (
    <>
      <section className="surface-card p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold">{list.title}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
              <span
                role="status"
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-2 py-0.5",
                  live ? "bg-success-soft text-success-strong" : "bg-muted text-muted-foreground",
                )}
              >
                <Radio className={cn("size-3.5", live && "animate-pulse")} />
                {live ? "Sincronizado ao vivo" : "Conectando…"}
              </span>
              <span className="flex items-center gap-1 text-muted-foreground">
                <Users className="size-3.5" />
                {people === 1 ? "Só você" : `${people} pessoas`}
              </span>
            </div>
          </div>
          <ShareDialog list={list} />
        </div>
        <AddItemForm
          busy={add.isPending}
          onAdd={(item) => add.mutateAsync(item).then(() => undefined)}
        />
      </section>

      {items.length > 0 && (
        <Chips
          label="Filtrar por categoria"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "todas", label: "Todas", count: items.length },
            ...categories.map((c) => ({
              value: c,
              label: c,
              count: items.filter((i) => (i.category ?? "Geral") === c).length,
            })),
          ]}
        />
      )}

      {isPending ? (
        <PagePending />
      ) : items.length === 0 ? (
        <p className="surface-card p-6 text-center text-sm text-muted-foreground">
          Sua lista está vazia. Digite um item acima ou use a câmera para fotografar um produto.
        </p>
      ) : (
        <ul className="space-y-2">
          {[...pending, ...done].map((item) => (
            <li
              key={item.id}
              className={cn(
                "surface-card grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3",
                item.is_checked && "opacity-60",
              )}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={Boolean(item.is_checked)}
                aria-label={`Marcar ${item.name}`}
                onClick={() =>
                  update.mutate({ id: item.id, patch: { is_checked: !item.is_checked } })
                }
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border-2 transition-colors",
                  item.is_checked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card",
                )}
              >
                {item.is_checked && <Check className="size-4" strokeWidth={3} />}
              </button>
              <div className="min-w-0">
                <p className={cn("truncate font-semibold", item.is_checked && "line-through")}>
                  {item.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatQty(item.quantity)} {item.unit} · {item.category ?? "Geral"}
                  {(item.unit_price ?? 0) > 0 && ` · ${formatBRL(item.unit_price)}`}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Remover ${item.name}`}
                onClick={() => remove.mutate(item.id)}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger-strong"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <button
            type="button"
            className="mx-auto flex items-center gap-1.5 py-2 text-xs font-semibold text-muted-foreground"
          >
            {isOwner ? <Trash2 className="size-3.5" /> : <LogOut className="size-3.5" />}
            {isOwner ? "Excluir esta lista" : "Sair desta lista"}
          </button>
        </AlertDialogTrigger>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isOwner ? `Excluir “${list.title}”?` : `Sair de “${list.title}”?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isOwner
                ? "A lista e todos os itens serão apagados para todos os participantes."
                : "Você deixará de ver esta lista. Para voltar, use o código de convite."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="h-11 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (isOwner) {
                  const { error } = await supabase
                    .from("list_items")
                    .delete()
                    .eq("list_id", list.id);
                  if (error) {
                    toast.error("Não foi possível excluir a lista.");
                    return;
                  }
                  await supabase.from("list_members").delete().eq("list_id", list.id);
                }
                leaveOrDelete.mutate();
              }}
            >
              {isOwner ? "Excluir" : "Sair"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function AddItemForm({
  onAdd,
  busy,
}: {
  onAdd: (item: { name: string; quantity: number; unit: string; category: string }) => Promise<void>;
  busy: boolean;
}) {
  const identify = useServerFn(identifyProduct);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("un");
  const [category, setCategory] = useState("Geral");
  const [suggested, setSuggested] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    await onAdd({ name: clean, quantity: parseNumber(quantity) || 1, unit, category });
    setName("");
    setQuantity("1");
    setSuggested(false);
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-2">
      <div className="flex gap-2">
        <Input
          aria-label="Nome do item"
          placeholder="Adicionar item…"
          value={name}
          maxLength={120}
          onChange={(e) => {
            setName(e.target.value);
            setSuggested(false);
          }}
          className="h-12 min-w-0 flex-1 rounded-xl"
        />
        <PhotoButton
          label="Fotografar produto"
          variant="secondary"
          className="size-12 shrink-0 rounded-xl [&_svg]:size-5"
          onPhoto={async (image) => {
            const result = await identify({ data: { image } });
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            if (!result.data.found || !result.data.name) {
              toast.error("Não reconheci um produto nessa foto. Tente mais de perto.");
              return;
            }
            setName(result.data.name);
            setQuantity(toInput(result.data.quantity) || "1");
            setUnit(matchUnit(result.data.unit));
            setCategory(matchCategory(result.data.category));
            setSuggested(true);
          }}
        />
      </div>
      {suggested && (
        <p className="flex items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground">
          <Sparkles className="size-3.5" /> Sugestão da IA — confira e toque em Adicionar.
        </p>
      )}
      <div className="grid grid-cols-[4.5rem_5rem_minmax(0,1fr)] gap-2">
        <Input
          aria-label="Quantidade"
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="h-11 rounded-xl text-center"
        />
        <Select value={unit} onValueChange={setUnit}>
          <SelectTrigger aria-label="Unidade" className="h-11 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {UNITS.map((u) => (
              <SelectItem key={u} value={u}>
                {u}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger aria-label="Categoria" className="h-11 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" className="h-12 w-full rounded-xl" disabled={busy || !name.trim()}>
        {busy ? <Loader2 className="animate-spin" /> : <Plus />}
        Adicionar
      </Button>
    </form>
  );
}

function ShareDialog({ list }: { list: ShoppingList }) {
  const code = (list.share_code ?? "").toUpperCase();
  const link = `${window.location.origin}/convite/${(list.share_code ?? "").toLowerCase()}`;

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message);
    } catch {
      toast.error("Não foi possível copiar. Copie manualmente.");
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" className="h-10 shrink-0 rounded-xl px-3">
          <Users /> Compartilhar
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogHeader>
          <DialogTitle>Compra em conjunto</DialogTitle>
          <DialogDescription>
            Quem entrar com este código vê e edita “{list.title}” ao mesmo tempo que você.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-2xl bg-accent p-4 text-center">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Código da lista</p>
          <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-primary">{code}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            onClick={() => copy(code, "Código copiado!")}
          >
            <Copy /> Copiar código
          </Button>
          <Button
            className="h-11 rounded-xl"
            onClick={async () => {
              if (typeof navigator.share === "function") {
                try {
                  await navigator.share({
                    title: "Cestou",
                    text: `Entre na minha lista “${list.title}” no Cestou`,
                    url: link,
                  });
                  return;
                } catch {
                  // compartilhamento cancelado: cai para copiar o link
                }
              }
              await copy(link, "Link de convite copiado!");
            }}
          >
            <Link2 /> Enviar link
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
