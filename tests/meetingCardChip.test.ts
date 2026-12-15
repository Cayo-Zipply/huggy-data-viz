import { describe, expect, test } from "bun:test";
import { meetingCardChip } from "../src/lib/meetingCardChip";

const now = new Date("2026-12-15T13:23:00Z"); // 10:23 in São Paulo
const chip = (date: string | null, stage = "reuniao_marcada", current = now) =>
  meetingCardChip({ stage, data_reuniao: date }, current);

describe("etiqueta de reunião", () => {
  test("aparece nas duas etapas de reunião e em nenhuma outra", () => {
    for (const stage of ["reuniao_marcada", "reuniao_agendada"]) {
      expect(chip("2026-12-15T17:00:00Z", stage)?.text).toBe("📅 Hoje · 14:00");
    }
    for (const stage of ["fez_contato", "conectado", "sql", "no_show", "reuniao_realizada", "link_enviado", "contrato_assinado"]) {
      expect(chip("2026-12-15T17:00:00Z", stage)).toBeNull();
    }
  });
  test("sem data ou data inválida não exibe", () => {
    expect(chip(null)).toBeNull();
    expect(chip("inválida")).toBeNull();
  });
  test("hoje futuro é âmbar e amanhã é primário", () => {
    expect(chip("2026-12-15T14:00:00-03:00")).toEqual({ text: "📅 Hoje · 14:00", tone: "today", tooltip: null });
    expect(chip("2026-12-16T14:00:00-03:00")).toEqual({ text: "📅 Amanhã · 14:00", tone: "future", tooltip: null });
  });
  test("outros dias usam DD/MM e horário de São Paulo", () => {
    expect(chip("2026-12-18T17:00:00Z")).toEqual({ text: "📅 18/12 · 14:00", tone: "future", tooltip: null });
  });
  test("horário passado prevalece sobre hoje e recebe aviso", () => {
    expect(chip("2026-12-15T12:00:00Z")).toEqual({ text: "📅 Hoje · 09:00", tone: "past", tooltip: "Reunião já passou — atualizar etapa" });
    expect(chip("2026-12-14T17:00:00Z")?.tone).toBe("past");
  });
  test("Hoje e Amanhã seguem o calendário de São Paulo inclusive na virada do ano", () => {
    const midnightUTC = new Date("2027-01-01T01:00:00Z"); // still Dec 31 in São Paulo
    expect(chip("2027-01-01T02:30:00Z", "reuniao_agendada", midnightUTC)?.text).toBe("📅 Hoje · 23:30");
    expect(chip("2027-01-01T03:00:00Z", "reuniao_agendada", midnightUTC)?.text).toBe("📅 Amanhã · 00:00");
  });
  test("remarcação recalcula o chip sem modificar dados ou tags", () => {
    const card = { stage: "reuniao_agendada", data_reuniao: "2026-12-15T17:00:00Z", tags: ["em-fup"] };
    expect(meetingCardChip(card, now)?.text).toBe("📅 Hoje · 14:00");
    card.data_reuniao = "2026-12-16T18:00:00Z";
    expect(meetingCardChip(card, now)?.text).toBe("📅 Amanhã · 15:00");
    expect(card.tags).toEqual(["em-fup"]);
    expect(card.data_reuniao).toBe("2026-12-16T18:00:00Z");
  });
});