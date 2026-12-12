import { createServerFn } from "@tanstack/react-start";

import { createDemoAccount } from "./demo.server";

// Público de propósito: é o botão "Testar modo demonstração" da tela de entrada.
export const startDemo = createServerFn({ method: "POST" }).handler(async () => createDemoAccount());
