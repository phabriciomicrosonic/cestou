import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { joinListWithCode } from "./lists.server";

export const joinListByCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ code: z.string().trim().regex(/^[a-zA-Z0-9]{4,12}$/) }).parse(d),
  )
  .handler(async ({ data, context }) => joinListWithCode(context.userId, data.code));
