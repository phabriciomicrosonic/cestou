import { describe, expect, it } from "vitest";

import {
  budgetSummary,
  cartTotal,
  compareOptions,
  normalizeName,
  parseNumber,
  priceAlert,
  pricePerBase,
} from "@/lib/calc";

describe("total do carrinho", () => {
  it("soma quantidade x preço unitário apenas dos itens marcados", () => {
    const total = cartTotal([
      { is_checked: true, quantity: 2, unit_price: 5.5 },
      { is_checked: true, quantity: 1.5, unit_price: 10 },
      { is_checked: false, quantity: 10, unit_price: 99 },
    ]);
    expect(total).toBe(26);
  });
});

describe("barra de orçamento", () => {
  it("fica azul abaixo de 80% do teto", () => {
    expect(budgetSummary(200, 159.99).status).toBe("ok");
  });
  it("muda para âmbar aos 80%", () => {
    const s = budgetSummary(200, 160);
    expect(s.status).toBe("alerta");
    expect(s.remaining).toBe(40);
  });
  it("continua âmbar com o teto exatamente atingido e fica vermelha se estourar", () => {
    expect(budgetSummary(200, 200).status).toBe("alerta");
    const over = budgetSummary(200, 200.01);
    expect(over.status).toBe("estourado");
    expect(over.remaining).toBeLessThan(0);
    expect(over.progress).toBe(1);
  });
  it("não avalia quando não há teto definido", () => {
    expect(budgetSummary(0, 50).status).toBe("sem-teto");
  });
});

describe("alerta de preço", () => {
  it("avisa quando o preço está acima da média do histórico", () => {
    expect(priceAlert(11, [10, 10, 10]).level).toBe("acima");
  });
  it("avisa quando está mais caro que a última compra mesmo abaixo da média", () => {
    expect(priceAlert(9, [8, 12, 12]).level).toBe("acima");
  });
  it("marca como muito alto a partir de 20% acima da média", () => {
    expect(priceAlert(12, [10, 10]).level).toBe("muito-alto");
  });
  it("reconhece bom preço e ausência de histórico", () => {
    expect(priceAlert(9, [10, 10]).level).toBe("bom");
    expect(priceAlert(9, []).level).toBe("sem-historico");
  });
});

describe("comparador de custo por quilo/litro", () => {
  it("calcula o valor por 1 kg e por 1 L", () => {
    expect(pricePerBase(4.5, 500, "g")).toBe(9);
    expect(pricePerBase(12, 2, "L")).toBe(6);
    expect(pricePerBase(3, 250, "ml")).toBe(12);
  });
  it("destaca a opção mais barata e a porcentagem de economia", () => {
    const r = compareOptions([
      { price: 10, amount: 1, unit: "kg" },
      { price: 4, amount: 500, unit: "g" },
      { price: 3, amount: 250, unit: "g" },
    ]);
    expect(r.bestIndex).toBe(1);
    expect(r.savingsPct[0]).toBeCloseTo(20);
    expect(r.savingsPct[1]).toBeNull();
    expect(r.savingsPct[2]).toBeCloseTo(33.33, 1);
  });
  it("não compara peso com volume", () => {
    const r = compareOptions([
      { price: 10, amount: 1, unit: "kg" },
      { price: 4, amount: 1, unit: "L" },
    ]);
    expect(r.mixed).toBe(true);
    expect(r.bestIndex).toBeNull();
  });
});

describe("entrada de valores", () => {
  it("entende vírgula decimal e normaliza nomes de produto", () => {
    expect(parseNumber("12,50")).toBe(12.5);
    expect(parseNumber("1.234,5")).toBe(1234.5);
    expect(parseNumber("7.9")).toBe(7.9);
    expect(normalizeName("  Feijão   Preto ")).toBe("feijao preto");
  });
});
