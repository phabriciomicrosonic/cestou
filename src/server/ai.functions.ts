import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  budgetTips,
  identifyProductFromPhoto,
  readPriceLabelFromPhoto,
  readReceiptFromLink,
  readReceiptFromPhoto,
} from "./ai.server";

const photo = z.object({
  image: z.string().startsWith("data:image/").max(6_000_000),
});

export const identifyProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => photo.parse(d))
  .handler(async ({ data }) => identifyProductFromPhoto(data.image));

export const readPriceLabel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => photo.parse(d))
  .handler(async ({ data }) => readPriceLabelFromPhoto(data.image));

export const readReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .union([photo, z.object({ link: z.string().trim().url().max(2000) })])
      .parse(d),
  )
  .handler(async ({ data }) =>
    "image" in data ? readReceiptFromPhoto(data.image) : readReceiptFromLink(data.link),
  );

export const getBudgetTips = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        budget: z.number().min(0).max(1_000_000),
        total: z.number().min(0).max(1_000_000),
        items: z
          .array(
            z.object({
              name: z.string().max(200),
              quantity: z.number(),
              unit: z.string().max(10),
              unit_price: z.number(),
              in_cart: z.boolean(),
              average_price: z.number(),
            }),
          )
          .max(200),
      })
      .parse(d),
  )
  .handler(async ({ data }) => budgetTips(data));
