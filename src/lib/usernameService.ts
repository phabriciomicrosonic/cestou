import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9._]/g, "");
}

export async function isUsernameAvailable(
  rawUsername: string,
  ignoreUserId?: string
): Promise<boolean> {
  const clean = normalizeUsername(rawUsername);
  if (clean.length < 3) return false;
  if (!supabase) return true;

  let query = supabase
    .from("profiles" as any)
    .select("id")
    .ilike("username", clean)
    .limit(1);

  if (ignoreUserId) {
    query = query.neq("id", ignoreUserId);
  }

  const { data, error } = await query;
  if (error) return true;
  return !data || data.length === 0;
}

export async function generateUniqueUsername(baseSeed: string): Promise<string> {
  const base = normalizeUsername(baseSeed).slice(0, 14) || "cestou";
  for (let attempt = 0; attempt < 15; attempt++) {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const candidate = `${base}_${suffix}`;
    const available = await isUsernameAvailable(candidate);
    if (available) return candidate;
  }
  return `${base}_${Date.now().toString().slice(-6)}`;
}

export async function resolveLoginIdentifierToEmail(identifier: string): Promise<string | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@") && trimmed.includes(".")) {
    return trimmed.toLowerCase();
  }
  if (!supabase) return null;

  const cleanUsername = normalizeUsername(trimmed);
  const { data, error } = await supabase.rpc("get_email_by_username" as any, {
    p_username: cleanUsername,
  });

  if (error || !data) return null;
  return String(data);
}

export async function ensureUserProfileInDb(user: User): Promise<{
  username: string;
  fullName: string;
  avatarUrl: string;
}> {
  const meta = user.user_metadata || {};
  const defaultFullName =
    meta.full_name || meta.name || user.email?.split("@")[0] || "Usuário Cestou";
  const defaultAvatar = meta.avatar_url || meta.picture || "";

  if (!supabase) {
    return {
      username: normalizeUsername(meta.username || defaultFullName) || "usuario",
      fullName: defaultFullName,
      avatarUrl: defaultAvatar,
    };
  }

  const { data: existing } = await supabase
    .from("profiles" as any)
    .select("username, full_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  if (existing && (existing as any).username) {
    return {
      username: (existing as any).username,
      fullName: (existing as any).full_name || defaultFullName,
      avatarUrl: (existing as any).avatar_url || defaultAvatar,
    };
  }

  let chosenUsername = normalizeUsername(meta.username || "");
  if (chosenUsername.length < 3 || !(await isUsernameAvailable(chosenUsername, user.id))) {
    const seed = meta.full_name || user.email?.split("@")[0] || "cestou";
    chosenUsername = await generateUniqueUsername(seed);
  }

  await supabase.from("profiles" as any).upsert({
    id: user.id,
    email: user.email || "",
    username: chosenUsername,
    full_name: defaultFullName,
    avatar_url: defaultAvatar,
    updated_at: new Date().toISOString(),
  });

  await supabase.auth.updateUser({
    data: {
      username: chosenUsername,
      full_name: defaultFullName,
      avatar_url: defaultAvatar,
    },
  });

  return {
    username: chosenUsername,
    fullName: defaultFullName,
    avatarUrl: defaultAvatar,
  };
}
