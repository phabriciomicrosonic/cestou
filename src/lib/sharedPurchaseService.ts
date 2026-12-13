import { supabase } from "@/integrations/supabase/client";

export type RelationType = "household" | "helper";
export type SessionMode = "combined" | "helper";

export interface FriendProfile {
  id: string;
  username: string;
  full_name: string;
  avatar_url?: string;
}

export interface FriendshipRecord {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined";
  relation_type: RelationType;
  combine_lists: boolean;
  created_at: string;
  friend: FriendProfile;
  isIncoming: boolean;
}

export interface AppNotification {
  id: string;
  recipient_id: string;
  sender_id: string | null;
  type: "friend_request" | "friend_accepted" | "session_invite" | "purchase_finished";
  title: string;
  body: string;
  metadata: Record<string, any>;
  read: boolean;
  created_at: string;
}

export interface SharedSession {
  id: string;
  room_code: string;
  host_id: string;
  guest_id: string | null;
  mode: SessionMode;
  status: "active" | "finished" | "closed";
  budget: number;
  total_paid?: number | null;
}

export interface SharedSessionItem {
  id: string;
  session_id: string;
  name: string;
  category: string;
  qty: number;
  price: number;
  checked: boolean;
  added_by_user_id: string | null;
  added_by_username: string | null;
  checked_by_username: string | null;
}

export async function requestBrowserPushPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") return "granted";
  return await Notification.requestPermission();
}

export function triggerLocalPushNotification(title: string, body: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "granted") {
    try {
      new Notification(title, {
        body,
        icon: "/favicon.ico",
      });
    } catch {}
  }
}

export async function sendAppNotification(params: {
  recipientId: string;
  senderId: string;
  type: AppNotification["type"];
  title: string;
  body: string;
  metadata?: Record<string, any>;
}) {
  if (!supabase) return;
  await supabase.from("notifications" as any).insert({
    recipient_id: params.recipientId,
    sender_id: params.senderId,
    type: params.type,
    title: params.title,
    body: params.body,
    metadata: params.metadata || {},
  });
}

export async function searchUserByUsername(rawUsername: string): Promise<FriendProfile | null> {
  if (!supabase) return null;
  const clean = rawUsername.trim().replace(/^@+/, "");
  if (!clean) return null;

  const { data, error } = await supabase.rpc("find_profile_by_username" as any, {
    p_username: clean,
  });

  if (error || !data || !Array.isArray(data) || data.length === 0) return null;
  return data[0] as FriendProfile;
}

export async function listFriendships(currentUserId: string): Promise<FriendshipRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("friendships" as any)
    .select("*")
    .or(`requester_id.eq.${currentUserId},addressee_id.eq.${currentUserId}`)
    .neq("status", "declined")
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  const rows = data as any[];
  const otherIds = Array.from(
    new Set(
      rows.map((r) => (r.requester_id === currentUserId ? r.addressee_id : r.requester_id))
    )
  );

  let profilesMap = new Map<string, FriendProfile>();
  if (otherIds.length > 0) {
    const { data: profilesData } = await supabase
      .from("profiles" as any)
      .select("id, username, full_name, avatar_url")
      .in("id", otherIds);

    for (const p of (profilesData as any[]) || []) {
      profilesMap.set(p.id, p);
    }
  }

  return rows.map((r) => {
    const isIncoming = r.addressee_id === currentUserId;
    const friendId = isIncoming ? r.requester_id : r.addressee_id;
    const friend = profilesMap.get(friendId) || {
      id: friendId,
      username: "usuario",
      full_name: "Usuário Cestou",
    };

    return {
      id: r.id,
      requester_id: r.requester_id,
      addressee_id: r.addressee_id,
      status: r.status,
      relation_type: r.relation_type || "helper",
      combine_lists: Boolean(r.combine_lists),
      created_at: r.created_at,
      friend,
      isIncoming,
    };
  });
}

export async function sendFriendRequest(params: {
  requesterId: string;
  requesterUsername: string;
  targetUser: FriendProfile;
  relationType: RelationType;
}): Promise<{ ok: boolean; message: string }> {
  if (!supabase) return { ok: false, message: "Conecte-se ao Supabase para adicionar amigos." };
  if (params.requesterId === params.targetUser.id) {
    return { ok: false, message: "Você não pode adicionar a si mesmo." };
  }

  const combineLists = params.relationType === "household";

  const { data: existingPair } = await supabase
    .from("friendships" as any)
    .select("id, status, requester_id, addressee_id")
    .or(
      `and(requester_id.eq.${params.requesterId},addressee_id.eq.${params.targetUser.id}),and(requester_id.eq.${params.targetUser.id},addressee_id.eq.${params.requesterId})`
    )
    .neq("status", "declined")
    .limit(1);

  if (existingPair && existingPair.length > 0) {
    const row = existingPair[0] as any;
    if (row.status === "accepted") {
      return { ok: false, message: "Vocês já são amigos no Cestou!" };
    }
    return { ok: false, message: "Já existe uma solicitação pendente entre vocês." };
  }

  const { error } = await supabase.from("friendships" as any).insert({
    requester_id: params.requesterId,
    addressee_id: params.targetUser.id,
    status: "pending",
    relation_type: params.relationType,
    combine_lists: combineLists,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: "Já existe uma solicitação ou amizade com esse usuário." };
    }
    return {
      ok: false,
      message: `Não foi possível enviar a solicitação: ${error.message || error.code || "erro desconhecido"}`,
    };
  }

  await sendAppNotification({
    recipientId: params.targetUser.id,
    senderId: params.requesterId,
    type: "friend_request",
    title: "Nova solicitação de amizade no Cestou",
    body: `@${params.requesterUsername} quer adicionar você como ${
      combineLists ? "Moram Juntos (Lista Combinada)" : "Parceiro de Compras"
    }.`,
  });

  return { ok: true, message: `Solicitação enviada para @${params.targetUser.username}!` };
}

export async function respondFriendRequest(params: {
  friendship: FriendshipRecord;
  currentUserId: string;
  currentUsername: string;
  accept: boolean;
}) {
  if (!supabase) return;
  const newStatus = params.accept ? "accepted" : "declined";
  await supabase
    .from("friendships" as any)
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq("id", params.friendship.id);

  if (params.accept) {
    await sendAppNotification({
      recipientId: params.friendship.requester_id,
      senderId: params.currentUserId,
      type: "friend_accepted",
      title: "Solicitação aceita!",
      body: `@${params.currentUsername} aceitou seu convite de amizade no Cestou.`,
    });
  }
}

export async function updateFriendshipSettings(
  friendshipId: string,
  relationType: RelationType
) {
  if (!supabase) return;
  await supabase
    .from("friendships" as any)
    .update({
      relation_type: relationType,
      combine_lists: relationType === "household",
      updated_at: new Date().toISOString(),
    })
    .eq("id", friendshipId);
}

export async function removeFriendship(friendshipId: string) {
  if (!supabase) return;
  await supabase.from("friendships" as any).delete().eq("id", friendshipId);
}

export function generateRoomCode(): string {
  const digits = Math.floor(100 + Math.random() * 900);
  return `CESTOU-${digits}`;
}

