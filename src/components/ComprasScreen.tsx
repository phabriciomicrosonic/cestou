import React, { useEffect, useRef, useState } from "react";
import {
  CestouLogo,
  IconCompraCompartilhada,
  IconCustoKg,
  IconHome,
} from "./CestouIcons";
import { extractSmartProductData } from "@/lib/photoAiExtractor";
import {
  cleanReceiptText,
  compareReceiptWithShoppingList,
  scanQrFromFile,
  type ListComparisonEntry,
  type QrScanResult,
} from "@/lib/qrAndReceiptService";
import {
  SUPERMARKET_CATEGORIES,
  detectCategoryByName,
} from "@/lib/categories";
import { supabase } from "@/integrations/supabase/client";
import {
  type FriendProfile,
  type FriendshipRecord,
  type SessionMode,
  type SharedSession,
  type SharedSessionItem,
  generateRoomCode,
  listFriendships,
  sendAppNotification,
} from "@/lib/sharedPurchaseService";
import type { User } from "@supabase/supabase-js";

export interface ShoppingItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  checked: boolean;
  category?: string;
  photoUrl?: string;
}

interface ComprasScreenProps {
  user: User | null;
  currentUsername: string;
  budget: number;
  onChangeBudget: (value: number) => void;
  items: ShoppingItem[];
  onChangeItems: (items: ShoppingItem[]) => void;
  onFinishPurchase: (purchasedItems: ShoppingItem[], totalPaid: number) => void;
  initialSharedIntent?: { friend: FriendProfile; mode: SessionMode } | null;
  onClearSharedIntent?: () => void;
  onOpenAmigos: () => void;
  onBackHome: () => void;
}

export const ComprasScreen: React.FC<ComprasScreenProps> = ({
  user,
  currentUsername,
  budget,
  onChangeBudget,
  items,
  onChangeItems,
  onFinishPurchase,
  initialSharedIntent,
  onClearSharedIntent,
  onOpenAmigos,
  onBackHome,
}) => {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(budget));
  const [name, setName] = useState("");
  const [category, setCategory] = useState("mercearia");
  const [manualCategory, setManualCategory] = useState(false);
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [selectedFilterCat, setSelectedFilterCat] = useState<string>("all");

  // Modal de Conferencia da Lista por QR Code / Cupom Fiscal
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [qrScanResult, setQrScanResult] = useState<QrScanResult | null>(null);
  const [receiptRawInput, setReceiptRawInput] = useState("");
  const [auditEntries, setAuditEntries] = useState<ListComparisonEntry[]>([]);
  const [auditFeedback, setAuditFeedback] = useState<string | null>(null);
  const [scanningQr, setScanningQr] = useState(false);

  // Modal rapido de Custo por Kg dentro de Ir as Compras
  const [showKgModal, setShowKgModal] = useState(false);
  const [kgUnit, setKgUnit] = useState<"g" | "kg" | "ml" | "L">("g");
  const [prodAName, setProdAName] = useState("Opção A");
  const [prodAWeight, setProdAWeight] = useState("");
  const [prodAPrice, setProdAPrice] = useState("");
  const [prodBName, setProdBName] = useState("Opção B");
  const [prodBWeight, setProdBWeight] = useState("");
  const [prodBPrice, setProdBPrice] = useState("");

  // Confirmacao de finalizar compra
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);

  // Estado da Compra em Conjunto
  const [showSharedModal, setShowSharedModal] = useState(false);
  const [friends, setFriends] = useState<FriendshipRecord[]>([]);
  const [selectedFriendId, setSelectedFriendId] = useState<string>("");
  const [createMode, setCreateMode] = useState<SessionMode>("combined");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [sharedLoading, setSharedLoading] = useState(false);
  const [sharedError, setSharedError] = useState<string | null>(null);

  const [activeSession, setActiveSession] = useState<SharedSession | null>(null);
  const [sharedItems, setSharedItems] = useState<SharedSessionItem[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!user || !supabase) return;

    listFriendships(user.id).then((list) => {
      const accepted = list.filter((f) => f.status === "accepted");
      setFriends(accepted);
      if (accepted.length > 0 && !selectedFriendId) {
        setSelectedFriendId(accepted[0].friend.id);
        setCreateMode(accepted[0].relation_type === "household" ? "combined" : "helper");
      }
    });

    supabase
      .from("shared_sessions" as any)
      .select("*")
      .eq("status", "active")
      .or(`host_id.eq.${user.id},guest_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setActiveSession(data as any);
        }
      });
  }, [user?.id]);

  useEffect(() => {
    if (initialSharedIntent) {
      setSelectedFriendId(initialSharedIntent.friend.id);
      setCreateMode(initialSharedIntent.mode);
      setShowSharedModal(true);
      onClearSharedIntent?.();
    }
  }, [initialSharedIntent]);

  useEffect(() => {
    if (!activeSession || !supabase) return;

    const loadSessionItems = async () => {
      const { data } = await supabase
        .from("shared_session_items" as any)
        .select("*")
        .eq("session_id", activeSession.id)
        .order("created_at", { ascending: true });
      if (data) {
        setSharedItems(data as any[]);
      }
    };

    loadSessionItems();

    const channel = supabase
      .channel(`shared-room-${activeSession.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shared_session_items",
          filter: `session_id=eq.${activeSession.id}`,
        },
        () => {
          loadSessionItems();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "shared_sessions",
          filter: `id=eq.${activeSession.id}`,
        },
        (payload) => {
          const updated = payload.new as SharedSession;
          setActiveSession(updated);
          if (updated.status === "finished" || updated.status === "closed") {
            setActiveSession(null);
            setSharedItems([]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeSession?.id]);

  const isSharedActive = Boolean(activeSession);
  const isGuestHelper =
    Boolean(activeSession) &&
    activeSession?.mode === "helper" &&
    activeSession?.guest_id === user?.id;

  const activeBudget = isSharedActive ? Number(activeSession!.budget || budget) : budget;

  const effectiveItems: (ShoppingItem & {
    addedBy?: string | null;
    checkedBy?: string | null;
  })[] = isSharedActive
    ? sharedItems.map((si) => ({
        id: si.id,
        name: si.name,
        qty: Number(si.qty),
        price: Number(si.price),
        checked: Boolean(si.checked),
        category: si.category || "mercearia",
        addedBy: si.added_by_username,
        checkedBy: si.checked_by_username,
      }))
    : items;

  const checkedItems = effectiveItems.filter((i) => i.checked);
  const totalCarrinho = checkedItems.reduce((acc, item) => acc + item.qty * item.price, 0);
  const totalLista = effectiveItems.reduce((acc, item) => acc + item.qty * item.price, 0);

  const percentual =
    activeBudget > 0 ? Math.min(100, Math.round((totalCarrinho / activeBudget) * 100)) : 0;
  const estourou = activeBudget > 0 && totalCarrinho > activeBudget;

  const formatMoney = (val: number) =>
    val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const handleNameChange = (value: string) => {
    setName(value);
    if (!manualCategory) {
      setCategory(detectCategoryByName(value));
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(budgetInput.replace(",", "."));
    if (!isNaN(parsed) && parsed >= 0) {
      if (isSharedActive && activeSession && supabase) {
        setActiveSession({ ...activeSession, budget: parsed });
        await supabase
          .from("shared_sessions" as any)
          .update({ budget: parsed, updated_at: new Date().toISOString() })
          .eq("id", activeSession.id);
      } else {
        onChangeBudget(parsed);
      }
    }
    setEditingBudget(false);
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReadingPhoto(true);
    setPhotoNotice(null);

    try {
      const extracted = await extractSmartProductData(file);
      setPhotoPreview(extracted.previewUrl);
      if (extracted.name) {
        setName(extracted.name);
        if (!manualCategory) {
          setCategory(extracted.category || detectCategoryByName(extracted.name));
        }
      }
      if (extracted.price) setPrice(extracted.price);

      if (extracted.name || extracted.price) {
        setPhotoNotice(
          extracted.source === "ai"
            ? "Dados essenciais extraídos com IA! Confira nome, corredor e preço."
            : "Dados extraídos da foto! Confira nome, corredor e preço antes de incluir."
        );
      } else {
        setPhotoNotice("Foto anexada! Preencha os dados abaixo.");
      }
    } catch {
      setPhotoNotice("Não foi possível ler a foto, mas você pode preencher manualmente.");
    } finally {
      setReadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  // Escanear QR Code de Cupom Fiscal / Produto
  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanningQr(true);
    setAuditFeedback(null);

    try {
      const decoded = await scanQrFromFile(file);
      if (decoded) {
        setQrScanResult(decoded);
        setAuditFeedback(
          decoded.isFiscalQr
            ? "QR Code fiscal lido! Cole as linhas do cupom abaixo para cruzar com sua lista."
            : "QR Code lido! Se quiser conferir itens do cupom, cole o texto abaixo."
        );
      } else {
        setAuditFeedback(
          "Nenhum QR Code detectado na imagem. Você pode colar os itens do cupom diretamente abaixo."
        );
      }
    } catch {
      setAuditFeedback("Erro ao ler o arquivo de QR Code.");
    } finally {
      setScanningQr(false);
      if (qrFileInputRef.current) qrFileInputRef.current.value = "";
    }
  };

  const handleRunListComparison = () => {
    const cleaned = cleanReceiptText(receiptRawInput);
    if (cleaned.length === 0) {
      setAuditFeedback(
        "Nenhum item válido identificado. Cole linhas com produto e valor (ex: Arroz 5kg 24,90)."
      );
      return;
    }
    const entries = compareReceiptWithShoppingList(cleaned, effectiveItems);
    setAuditEntries(entries);
    setAuditFeedback(
      `${cleaned.length} item(ns) extraído(s) do cupom e cruzados com sua lista.`
    );
  };

  // Corrigir item na lista selecionada a partir da conferencia
  const handleApplyComparisonFix = async (entry: ListComparisonEntry) => {
    if (isSharedActive && activeSession && supabase) {
      if (entry.listItemId && entry.status === "price_or_qty_diff") {
        const nextQty = entry.receiptQty ?? entry.listQty ?? 1;
        const nextPrice = entry.receiptPrice ?? entry.listPrice ?? 0;
        setSharedItems((prev) =>
          prev.map((si) =>
            si.id === entry.listItemId
              ? { ...si, qty: nextQty, price: nextPrice, checked: true, checked_by_username: currentUsername }
              : si
          )
        );
        await supabase
          .from("shared_session_items" as any)
          .update({
            qty: nextQty,
            price: nextPrice,
            checked: true,
            checked_by_username: currentUsername,
            updated_at: new Date().toISOString(),
          })
          .eq("id", entry.listItemId);
      } else if (entry.listItemId && entry.status === "matched") {
        setSharedItems((prev) =>
          prev.map((si) =>
            si.id === entry.listItemId
              ? { ...si, checked: true, checked_by_username: currentUsername }
              : si
          )
        );
        await supabase
          .from("shared_session_items" as any)
          .update({
            checked: true,
            checked_by_username: currentUsername,
            updated_at: new Date().toISOString(),
          })
          .eq("id", entry.listItemId);
      } else if (entry.status === "extra_in_receipt") {
        await supabase.from("shared_session_items" as any).insert({
          session_id: activeSession.id,
          name: entry.name,
          category: entry.category,
          qty: entry.receiptQty || 1,
          price: entry.receiptPrice || 0,
          checked: true,
          added_by_user_id: user?.id || null,
          added_by_username: currentUsername,
          checked_by_username: currentUsername,
        });
      } else if (entry.listItemId && entry.status === "missing_in_receipt") {
        setSharedItems((prev) => prev.filter((si) => si.id !== entry.listItemId));
        await supabase.from("shared_session_items" as any).delete().eq("id", entry.listItemId);
      }
    } else {
      if (entry.listItemId && entry.status === "price_or_qty_diff") {
        onChangeItems(
          items.map((it) =>
            it.id === entry.listItemId
              ? {
                  ...it,
                  qty: entry.receiptQty ?? it.qty,
                  price: entry.receiptPrice ?? it.price,
                  checked: true,
                }
              : it
          )
        );
      } else if (entry.listItemId && entry.status === "matched") {
        onChangeItems(
          items.map((it) => (it.id === entry.listItemId ? { ...it, checked: true } : it))
        );
      } else if (entry.status === "extra_in_receipt") {
        onChangeItems([
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: entry.name,
            qty: entry.receiptQty || 1,
            price: entry.receiptPrice || 0,
            checked: true,
            category: entry.category,
          },
          ...items,
        ]);
      } else if (entry.listItemId && entry.status === "missing_in_receipt") {
        onChangeItems(items.filter((it) => it.id !== entry.listItemId));
      }
    }

    setAuditEntries((prev) => prev.filter((e) => e.id !== entry.id));
    setAuditFeedback(`Lista atualizada para "${entry.name}".`);
  };

  const handleCreateSharedSession = async () => {
    if (!user || !supabase) {
      setSharedError("Entre com sua conta para usar a Compra em Conjunto.");
      return;
    }

    setSharedLoading(true);
    setSharedError(null);

    const roomCode = generateRoomCode();
    const guestId = selectedFriendId || null;

    const { data: sessionData, error } = await supabase
      .from("shared_sessions" as any)
      .insert({
        room_code: roomCode,
        host_id: user.id,
        guest_id: guestId,
        mode: createMode,
        status: "active",
        budget,
      })
      .select("*")
      .single();

    if (error || !sessionData) {
      setSharedLoading(false);
      setSharedError("Não foi possível criar a sala compartilhada.");
      return;
    }

    if (items.length > 0) {
      const rowsToInsert = items.map((it) => ({
        session_id: (sessionData as any).id,
        name: it.name,
        category: it.category || detectCategoryByName(it.name),
        qty: it.qty,
        price: it.price,
        checked: it.checked,
        added_by_user_id: user.id,
        added_by_username: currentUsername,
        checked_by_username: it.checked ? currentUsername : null,
      }));

      await supabase.from("shared_session_items" as any).insert(rowsToInsert);
    }

    if (guestId) {
      await sendAppNotification({
        recipientId: guestId,
        senderId: user.id,
        type: "session_invite",
        title: "Convite para Compra em Conjunto!",
        body: `@${currentUsername} iniciou uma compra (${
          createMode === "combined" ? "Lista Combinada" : "Ajuda nas Compras"
        }). Código: ${roomCode}`,
        metadata: { room_code: roomCode, mode: createMode },
      });
    }

    setActiveSession(sessionData as any);
    setSharedLoading(false);
    setShowSharedModal(false);
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !supabase) {
      setSharedError("Entre com sua conta para entrar em uma sala.");
      return;
    }
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (!cleanCode) return;

    setSharedLoading(true);
    setSharedError(null);

    const { data: found, error } = await supabase
      .from("shared_sessions" as any)
      .select("*")
      .eq("room_code", cleanCode)
      .eq("status", "active")
      .maybeSingle();

    if (error || !found) {
      setSharedLoading(false);
      setSharedError("Código de sala não encontrado ou compra já encerrada.");
      return;
    }

    const session = found as SharedSession;
    if (session.host_id !== user.id && !session.guest_id) {
      await supabase
        .from("shared_sessions" as any)
        .update({ guest_id: user.id, updated_at: new Date().toISOString() })
        .eq("id", session.id);
      session.guest_id = user.id;
    }

    if (session.mode === "combined" && session.host_id !== user.id && items.length > 0) {
      const guestRows = items.map((it) => ({
        session_id: session.id,
        name: it.name,
        category: it.category || detectCategoryByName(it.name),
        qty: it.qty,
        price: it.price,
        checked: it.checked,
        added_by_user_id: user.id,
        added_by_username: currentUsername,
        checked_by_username: it.checked ? currentUsername : null,
      }));
      await supabase.from("shared_session_items" as any).insert(guestRows);
    }

    setActiveSession(session);
    setJoinCodeInput("");
    setSharedLoading(false);
    setShowSharedModal(false);
  };

  const handleLeaveSharedSession = async () => {
    if (!activeSession || !supabase) {
      setActiveSession(null);
      return;
    }
    if (activeSession.host_id === user?.id) {
      await supabase
        .from("shared_sessions" as any)
        .update({ status: "closed", updated_at: new Date().toISOString() })
        .eq("id", activeSession.id);
    }
    setActiveSession(null);
    setSharedItems([]);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedQty = Math.max(0.01, parseFloat(qty.replace(",", ".")) || 1);
    const parsedPrice = Math.max(0, parseFloat(price.replace(",", ".")) || 0);

    if (isSharedActive && activeSession && supabase) {
      const tempId = "temp-" + Date.now();
      const optimistic: SharedSessionItem = {
        id: tempId,
        session_id: activeSession.id,
        name: name.trim(),
        category,
        qty: parsedQty,
        price: parsedPrice,
        checked: false,
        added_by_user_id: user?.id || null,
        added_by_username: currentUsername,
        checked_by_username: null,
      };
      setSharedItems((prev) => [...prev, optimistic]);
      if (!isOnline) setPendingSyncCount((c) => c + 1);

      await supabase.from("shared_session_items" as any).insert({
        session_id: activeSession.id,
        name: name.trim(),
        category,
        qty: parsedQty,
        price: parsedPrice,
        checked: false,
        added_by_user_id: user?.id || null,
        added_by_username: currentUsername,
      });
      if (isOnline) setPendingSyncCount(0);
    } else {
      const newItem: ShoppingItem = {
        id: Date.now().toString(),
        name: name.trim(),
        qty: parsedQty,
        price: parsedPrice,
        checked: false,
        category,
        photoUrl: photoPreview || undefined,
      };
      onChangeItems([newItem, ...items]);
    }

    setName("");
    setQty("1");
    setPrice("");
    setCategory("mercearia");
    setManualCategory(false);
    setPhotoPreview("");
    setPhotoNotice(null);
  };

  const toggleItem = async (id: string) => {
    if (isSharedActive && supabase) {
      const target = sharedItems.find((i) => i.id === id);
      if (!target) return;
      const nextChecked = !target.checked;
      const nextCheckedBy = nextChecked ? currentUsername : null;

      setSharedItems((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, checked: nextChecked, checked_by_username: nextCheckedBy } : i
        )
      );
      if (!isOnline) setPendingSyncCount((c) => c + 1);

      await supabase
        .from("shared_session_items" as any)
        .update({
          checked: nextChecked,
          checked_by_username: nextCheckedBy,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
    } else {
      onChangeItems(
        items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
      );
    }
  };

  const removeItem = async (id: string) => {
    if (isSharedActive && supabase) {
      setSharedItems((prev) => prev.filter((i) => i.id !== id));
      await supabase.from("shared_session_items" as any).delete().eq("id", id);
    } else {
      onChangeItems(items.filter((item) => item.id !== id));
    }
  };

  const toBaseFactor = kgUnit === "g" || kgUnit === "ml" ? 1000 : 1;
  const baseLabel = kgUnit === "g" || kgUnit === "kg" ? "kg" : "L";

  const wA = parseFloat(prodAWeight.replace(",", ".")) || 0;
  const pA = parseFloat(prodAPrice.replace(",", ".")) || 0;
  const unitCostA = wA > 0 && pA > 0 ? (pA / wA) * toBaseFactor : 0;

  const wB = parseFloat(prodBWeight.replace(",", ".")) || 0;
  const pB = parseFloat(prodBPrice.replace(",", ".")) || 0;
  const unitCostB = wB > 0 && pB > 0 ? (pB / wB) * toBaseFactor : 0;

  const applyWinnerToForm = (winnerLabel: string, winnerWeight: string, winnerPrice: string) => {
    const fullLabel = `${winnerLabel} (${winnerWeight}${kgUnit})`;
    setName(fullLabel);
    setCategory(detectCategoryByName(fullLabel));
    setPrice(winnerPrice);
    setQty("1");
    setShowKgModal(false);
  };

  const handleConfirmFinish = async () => {
    if (checkedItems.length === 0) return;

    if (isSharedActive && activeSession && supabase) {
      await supabase
        .from("shared_sessions" as any)
        .update({
          status: "finished",
          total_paid: totalCarrinho,
          updated_at: new Date().toISOString(),
        })
        .eq("id", activeSession.id);

      const otherUserId =
        activeSession.host_id === user?.id ? activeSession.guest_id : activeSession.host_id;

      if (otherUserId && user) {
        await sendAppNotification({
          recipientId: otherUserId,
          senderId: user.id,
          type: "purchase_finished",
          title: "Compra em Conjunto finalizada!",
          body: `@${currentUsername} finalizou a compra (${checkedItems.length} itens • ${formatMoney(
            totalCarrinho
          )}).`,
        });
      }

      setActiveSession(null);
      setSharedItems([]);
    }

    onFinishPurchase(checkedItems, totalCarrinho);
    setShowFinishConfirm(false);
  };

  const filteredItems =
    selectedFilterCat === "all"
      ? effectiveItems
      : effectiveItems.filter((i) => (i.category || "mercearia") === selectedFilterCat);

  const groupedCategories = SUPERMARKET_CATEGORIES.map((cat) => ({
    category: cat,
    items: filteredItems.filter((i) => (i.category || "mercearia") === cat.id),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-28">
      <header className="bg-white px-5 pt-5 pb-5 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={38} />
            <h1 className="text-lg font-extrabold text-[#4169E1]">Ir às Compras</h1>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold"
          >
            <IconHome size={20} />
            Home
          </button>
        </div>

        {isSharedActive && activeSession && (
          <div className="mt-3 p-3 rounded-2xl bg-[#EEF3FF] border border-[#4169E1]/30 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#4169E1]">
                {activeSession.mode === "combined"
                  ? "Compra Combinada (Moram Juntos)"
                  : "Compra Assistida (Ajudante)"}{" "}
                • Sala {activeSession.room_code}
              </span>
              <button
                type="button"
                onClick={handleLeaveSharedSession}
                className="text-[11px] font-bold text-red-600 underline"
              >
                Sair
              </button>
            </div>
            <p className="text-[11px] text-[#1E293B]">
              {isGuestHelper
                ? "Você está ajudando nesta compra. Sua lista pessoal continua intacta!"
                : activeSession.mode === "combined"
                ? `Rateio 50/50 até agora: ${formatMoney(totalCarrinho / 2)} para cada`
                : "Sincronizado ao vivo — qualquer participante pode marcar itens e finalizar."}
            </p>
            <p className="text-[10px] font-bold text-[#64748B]">
              {isOnline
                ? "Sincronizado em tempo real"
                : `Sem sinal no mercado (${pendingSyncCount} alteração(ões) salva(s) localmente)`}
            </p>
          </div>
        )}

        {/* Cartao de Pre-orcamento */}
        <div
          className={`mt-4 rounded-2xl p-4 text-white shadow-sm transition-colors ${
            estourou ? "bg-red-600" : "bg-[#4169E1]"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-blue-100">
            <span>
              {isSharedActive ? "Pré-orçamento compartilhado" : "Pré-orçamento no carrinho"}
            </span>
            <button
              type="button"
              onClick={() => {
                setBudgetInput(String(activeBudget));
                setEditingBudget(!editingBudget);
              }}
              className="underline font-semibold text-white"
            >
              {editingBudget ? "Cancelar" : "Definir limite"}
            </button>
          </div>

          {editingBudget ? (
            <form onSubmit={handleSaveBudget} className="mt-2 flex gap-2">
              <input
                type="number"
                step="0.01"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="w-full rounded-xl px-3 py-1.5 text-sm text-[#1E293B] bg-white font-bold"
                placeholder="Ex: 500.00"
                autoFocus
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-white text-[#4169E1] font-bold text-xs"
              >
                Salvar
              </button>
            </form>
          ) : (
            <>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold">{formatMoney(totalCarrinho)}</span>
                <span className="text-xs text-blue-100">
                  de {formatMoney(activeBudget)} ({percentual}%)
                </span>
              </div>

              <div className="mt-3 h-2 w-full rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: `${percentual}%` }}
                />
              </div>

              <div className="mt-2 flex justify-between text-[11px] text-blue-100">
                <span>
                  {estourou
                    ? `Passou ${formatMoney(totalCarrinho - activeBudget)} do limite`
                    : `Restam ${formatMoney(Math.max(0, activeBudget - totalCarrinho))}`}
                </span>
                <span>Total previsto: {formatMoney(totalLista)}</span>
              </div>
            </>
          )}
        </div>

        {/* Atalhos internos: Custo por Kg + Compra em Conjunto + Conferir Cupom/QR */}
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setShowKgModal(true)}
            className="py-2 px-2 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-[10px] flex items-center justify-center gap-1 transition"
          >
            <IconCustoKg size={20} />
            Custo/Kg
          </button>

          <button
            type="button"
            onClick={() => setShowSharedModal(true)}
            className="py-2 px-2 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-[10px] flex items-center justify-center gap-1 transition"
          >
            <IconCompraCompartilhada size={20} />
            {isSharedActive ? activeSession?.room_code : "Em Conjunto"}
          </button>

          <button
            type="button"
            onClick={() => {
              setAuditFeedback(null);
              setShowAuditModal(true);
            }}
            className="py-2 px-2 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-[10px] flex items-center justify-center gap-1 transition"
          >
            QR / Cupom
          </button>
        </div>
      </header>

      <main className="px-5 mt-5 space-y-4">
        <form
          onSubmit={handleAddItem}
          className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#1E293B]">
              {isGuestHelper ? "Adicionar item na lista do anfitrião" : "Adicionar item à lista"}
            </p>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={readingPhoto}
              className="px-2.5 py-1 rounded-lg bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] text-[11px] font-bold flex items-center gap-1.5 transition disabled:opacity-60"
            >
              {readingPhoto ? "Analisando..." : "Foto / Etiqueta"}
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelected}
              className="hidden"
            />
          </div>

          {photoNotice && (
            <p className="text-[11px] text-[#4169E1] bg-[#EEF3FF] px-3 py-1.5 rounded-lg">
              {photoNotice}
            </p>
          )}

          {photoPreview && (
            <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2">
                <img
                  src={photoPreview}
                  alt="Prévia do produto"
                  className="w-10 h-10 rounded-lg object-cover"
                />
                <span className="text-[11px] text-[#64748B]">Foto vinculada ao item</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPhotoPreview("");
                  setPhotoNotice(null);
                }}
                className="text-xs text-red-500 font-bold px-2"
              >
                Remover
              </button>
            </div>
          )}

          <input
            type="text"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Nome do produto (ex: Arroz 5kg, Frango, Leite)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
          />

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setManualCategory(true);
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1E293B] bg-white focus:outline-none focus:border-[#4169E1]"
          >
            {SUPERMARKET_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="0.01"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="Qtd"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
            />
            <input
              type="number"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Preço R$"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#4169E1] text-white font-bold text-sm hover:bg-[#3155C7] transition"
            >
              + Incluir
            </button>
          </div>
        </form>

        {effectiveItems.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedFilterCat("all")}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
                selectedFilterCat === "all"
                  ? "bg-[#4169E1] text-white"
                  : "bg-white text-[#64748B] border border-slate-200"
              }`}
            >
              Todos ({effectiveItems.length})
            </button>
            {SUPERMARKET_CATEGORIES.filter((c) =>
              effectiveItems.some((i) => (i.category || "mercearia") === c.id)
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedFilterCat(cat.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
                  selectedFilterCat === cat.id
                    ? "bg-[#4169E1] text-white"
                    : "bg-white text-[#64748B] border border-slate-200"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-4">
          {effectiveItems.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-100 text-center text-sm text-[#64748B]">
              Sua lista está vazia. Adicione itens acima ou tire foto de um produto/etiqueta!
            </div>
          ) : (
            groupedCategories.map(({ category: cat, items: catItems }) => (
              <div key={cat.id} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-extrabold text-[#4169E1]">{cat.label}</span>
                  <span className="text-[10px] text-[#64748B]">
                    {catItems.length} {catItems.length === 1 ? "item" : "itens"}
                  </span>
                </div>

                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className={`bg-white p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      item.checked ? "border-[#4169E1]/40 bg-[#EEF3FF]/40" : "border-slate-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0"
                    >
                      <span
                        className={`w-5 h-5 shrink-0 rounded-md border flex items-center justify-center text-xs font-bold ${
                          item.checked
                            ? "bg-[#4169E1] border-[#4169E1] text-white"
                            : "border-slate-300 text-transparent"
                        }`}
                      >
                        ✓
                      </span>
                      {item.photoUrl && (
                        <img
                          src={item.photoUrl}
                          alt={item.name}
                          className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200"
                        />
                      )}
                      <div className="truncate">
                        <p
                          className={`text-sm font-bold truncate ${
                            item.checked ? "line-through text-[#64748B]" : "text-[#1E293B]"
                          }`}
                        >
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {item.qty}x {formatMoney(item.price)}
                          {isSharedActive && item.addedBy ? ` • por @${item.addedBy}` : ""}
                          {isSharedActive && item.checked && item.checkedBy
                            ? ` • pegou: @${item.checkedBy}`
                            : ""}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-extrabold text-[#4169E1]">
                        {formatMoney(item.qty * item.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-xs text-slate-400 hover:text-red-500 px-1.5 py-1"
                        title="Remover"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </main>

      {/* Modal de Conferencia da Lista Selecionada por QR Code / Cupom */}
      {showAuditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3.5 shadow-xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#4169E1]">
                Conferir Lista com Cupom / QR
              </h2>
              <button
                type="button"
                onClick={() => setShowAuditModal(false)}
                className="text-xs font-bold text-slate-400 px-2 py-1"
              >
                ✕
              </button>
            </div>

            <p className="text-[11px] text-[#64748B] leading-snug">
              Leia o QR Code do cupom fiscal ou cole as linhas de itens para conferir o que bate
              com a lista selecionada e corrigir diferenças.
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => qrFileInputRef.current?.click()}
                disabled={scanningQr}
                className="flex-1 py-2 px-3 rounded-xl bg-[#EEF3FF] text-[#4169E1] text-xs font-bold"
              >
                {scanningQr ? "Lendo QR..." : "Escanear QR Code"}
              </button>
              <input
                ref={qrFileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleQrFileChange}
                className="hidden"
              />
            </div>

            {qrScanResult && (
              <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[10px] break-all">
                <p className="font-bold text-[#4169E1]">
                  {qrScanResult.isFiscalQr ? "QR Code Fiscal detectado" : "QR Code lido"}
                </p>
                <p className="text-[#64748B] mt-0.5">{qrScanResult.rawValue}</p>
              </div>
            )}

            <textarea
              rows={4}
              value={receiptRawInput}
              onChange={(e) => setReceiptRawInput(e.target.value)}
              placeholder={"Cole as linhas do cupom, ex:\nArroz 5kg 24,90\nLeite 1L 4,79"}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus:border-[#4169E1]"
            />

            <button
              type="button"
              onClick={handleRunListComparison}
              className="w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-xs font-bold"
            >
              Cruzar com a lista selecionada
            </button>

            {auditFeedback && (
              <p className="text-[11px] font-bold text-[#4169E1] bg-[#EEF3FF] px-3 py-2 rounded-xl">
                {auditFeedback}
              </p>
            )}

            {auditEntries.length > 0 && (
              <div className="space-y-2 pt-1">
                {auditEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#1E293B]">{entry.name}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          entry.status === "matched"
                            ? "bg-emerald-100 text-emerald-700"
                            : entry.status === "price_or_qty_diff"
                            ? "bg-amber-100 text-amber-800"
                            : entry.status === "extra_in_receipt"
                            ? "bg-blue-100 text-[#4169E1]"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {entry.status === "matched"
                          ? "Bateu"
                          : entry.status === "price_or_qty_diff"
                          ? "Divergência"
                          : entry.status === "extra_in_receipt"
                          ? "Extra no cupom"
                          : "Não veio no cupom"}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#64748B]">
                      {entry.status === "price_or_qty_diff" &&
                        `Lista: ${entry.listQty}x ${formatMoney(
                          entry.listPrice || 0
                        )} → Cupom: ${entry.receiptQty}x ${formatMoney(entry.receiptPrice || 0)}`}
                      {entry.status === "matched" &&
                        `Confirmado (${entry.receiptQty}x ${formatMoney(entry.receiptPrice || 0)})`}
                      {entry.status === "extra_in_receipt" &&
                        `Comprado fora da lista: ${entry.receiptQty}x ${formatMoney(
                          entry.receiptPrice || 0
                        )}`}
                      {entry.status === "missing_in_receipt" &&
                        "Item estava na lista, mas não apareceu no cupom."}
                    </p>

                    <button
                      type="button"
                      onClick={() => handleApplyComparisonFix(entry)}
                      className="w-full py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold"
                    >
                      {entry.status === "price_or_qty_diff"
                        ? "Atualizar preço/qtd e marcar"
                        : entry.status === "matched"
                        ? "Marcar como conferido"
                        : entry.status === "extra_in_receipt"
                        ? "Incluir na lista como comprado"
                        : "Remover item da lista"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {checkedItems.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 p-4 z-20 shadow-lg">
          <button
            type="button"
            onClick={() => setShowFinishConfirm(true)}
            className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-sm transition flex items-center justify-between px-5"
          >
            <span>Finalizar compra ({checkedItems.length})</span>
            <span>{formatMoney(totalCarrinho)}</span>
          </button>
        </div>
      )}

      {showSharedModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconCompraCompartilhada size={28} />
                <h2 className="text-base font-extrabold text-[#4169E1]">Compra em Conjunto</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSharedModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 px-2 py-1"
              >
                ✕
              </button>
            </div>

            {sharedError && (
              <p className="text-xs font-bold text-red-600 bg-red-50 px-3 py-2 rounded-xl">
                {sharedError}
              </p>
            )}

            {isSharedActive && activeSession ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-[#EEF3FF] text-center space-y-1">
                  <p className="text-xs text-[#64748B]">Código da sala ativa:</p>
                  <p className="text-2xl font-extrabold text-[#4169E1] tracking-wider">
                    {activeSession.room_code}
                  </p>
                  <p className="text-[11px] text-[#1E293B]">
                    Modo:{" "}
                    <strong>
                      {activeSession.mode === "combined"
                        ? "Lista Combinada (Moram Juntos)"
                        : "Compra Assistida (Ajudante)"}
                    </strong>
                  </p>
                </div>

                {activeSession.mode === "combined" && (
                  <div className="p-3 rounded-2xl border border-slate-200 text-xs space-y-1">
                    <p className="font-bold text-[#1E293B]">Resumo de divisão (50/50):</p>
                    <p className="text-[#64748B]">
                      Total no carrinho: <strong>{formatMoney(totalCarrinho)}</strong>
                    </p>
                    <p className="text-[#4169E1] font-extrabold">
                      Parte de cada participante: {formatMoney(totalCarrinho / 2)}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleLeaveSharedSession}
                  className="w-full py-2.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold"
                >
                  Encerrar / Sair da sala compartilhada
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl border border-slate-200 space-y-3">
                  <p className="text-xs font-extrabold text-[#1E293B]">
                    1. Iniciar compra compartilhada agora
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCreateMode("combined")}
                      className={`p-2 rounded-xl border text-left transition ${
                        createMode === "combined"
                          ? "border-[#4169E1] bg-[#EEF3FF]"
                          : "border-slate-200"
                      }`}
                    >
                      <p className="text-[11px] font-extrabold text-[#4169E1]">Lista Combinada</p>
                      <p className="text-[10px] text-[#64748B] mt-0.5">
                        Moram juntos: une as duas listas e divide o total
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCreateMode("helper")}
                      className={`p-2 rounded-xl border text-left transition ${
                        createMode === "helper"
                          ? "border-[#4169E1] bg-[#EEF3FF]"
                          : "border-slate-200"
                      }`}
                    >
                      <p className="text-[11px] font-extrabold text-[#4169E1]">Modo Ajudante</p>
                      <p className="text-[10px] text-[#64748B] mt-0.5">
                        Amigo ajuda na sua lista sem alterar a dele
                      </p>
                    </button>
                  </div>

                  {friends.length > 0 ? (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#64748B]">
                        Convidar amigo (opcional — ou use o código da sala):
                      </label>
                      <select
                        value={selectedFriendId}
                        onChange={(e) => setSelectedFriendId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold bg-white"
                      >
                        <option value="">Qualquer pessoa com o código da sala</option>
                        {friends.map((f) => (
                          <option key={f.id} value={f.friend.id}>
                            @{f.friend.username} ({f.friend.full_name})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSharedModal(false);
                        onOpenAmigos();
                      }}
                      className="text-[11px] font-bold text-[#4169E1] underline"
                    >
                      + Adicionar amigos previamente por @username
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCreateSharedSession}
                    disabled={sharedLoading}
                    className="w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-xs font-bold disabled:opacity-60"
                  >
                    {sharedLoading ? "Criando sala..." : "Criar sala e gerar código"}
                  </button>
                </div>

                <form
                  onSubmit={handleJoinByCode}
                  className="p-3.5 rounded-2xl border border-slate-200 space-y-2.5"
                >
                  <p className="text-xs font-extrabold text-[#1E293B]">
                    2. Entrar na compra de um amigo
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value)}
                      placeholder="Código (ex: CESTOU-482)"
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs uppercase font-bold"
                    />
                    <button
                      type="submit"
                      disabled={sharedLoading}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Entrar
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {showFinishConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-5 z-30">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-[#1E293B]">Finalizar compra?</h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Os <strong>{checkedItems.length} itens marcados</strong> (total de{" "}
              <strong className="text-[#4169E1]">{formatMoney(totalCarrinho)}</strong>) serão
              enviados automaticamente para a sua <strong>Despensa</strong> organizados por
              categoria de armazenamento!
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowFinishConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-[#64748B]"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmFinish}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                Confirmar e enviar
              </button>
            </div>
          </div>
        </div>
      )}

      {showKgModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconCustoKg size={28} />
                <h2 className="text-base font-extrabold text-[#4169E1]">Custo por {baseLabel}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowKgModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-1.5 bg-[#F8FAFC] p-1 rounded-xl">
              {(["g", "kg", "ml", "L"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setKgUnit(u)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                    kgUnit === u ? "bg-[#4169E1] text-white" : "text-[#64748B]"
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            <div className="p-3 rounded-2xl border border-slate-200 space-y-2">
              <input
                type="text"
                value={prodAName}
                onChange={(e) => setProdAName(e.target.value)}
                className="w-full text-xs font-bold text-[#1E293B] focus:outline-none"
                placeholder="Nome Opção A"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={prodAWeight}
                  onChange={(e) => setProdAWeight(e.target.value)}
                  placeholder={`Peso/Vol (${kgUnit})`}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  value={prodAPrice}
                  onChange={(e) => setProdAPrice(e.target.value)}
                  placeholder="Preço R$"
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              {unitCostA > 0 && (
                <p className="text-xs font-extrabold text-[#4169E1]">
                  Sai a {formatMoney(unitCostA)} / {baseLabel}
                </p>
              )}
            </div>

            <div className="p-3 rounded-2xl border border-slate-200 space-y-2">
              <input
                type="text"
                value={prodBName}
                onChange={(e) => setProdBName(e.target.value)}
                className="w-full text-xs font-bold text-[#1E293B] focus:outline-none"
                placeholder="Nome Opção B"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={prodBWeight}
                  onChange={(e) => setProdBWeight(e.target.value)}
                  placeholder={`Peso/Vol (${kgUnit})`}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  value={prodBPrice}
                  onChange={(e) => setProdBPrice(e.target.value)}
                  placeholder="Preço R$"
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              {unitCostB > 0 && (
                <p className="text-xs font-extrabold text-[#4169E1]">
                  Sai a {formatMoney(unitCostB)} / {baseLabel}
                </p>
              )}
            </div>

            {unitCostA > 0 && unitCostB > 0 && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <p className="text-xs font-extrabold text-emerald-800">
                  {unitCostA === unitCostB
                    ? "Ambas têm exatamente o mesmo custo!"
                    : unitCostA < unitCostB
                    ? `${prodAName} compensa mais! (Economia de ${formatMoney(
                        unitCostB - unitCostA
                      )}/${baseLabel})`
                    : `${prodBName} compensa mais! (Economia de ${formatMoney(
                        unitCostA - unitCostB
                      )}/${baseLabel})`}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    unitCostA <= unitCostB
                      ? applyWinnerToForm(prodAName, prodAWeight, prodAPrice)
                      : applyWinnerToForm(prodBName, prodBWeight, prodBPrice)
                  }
                  className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Usar o mais barato na lista
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
