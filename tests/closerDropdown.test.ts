import { describe, expect, test } from "bun:test";
import { fetchVisibleCloserNames } from "../src/lib/closerDropdown";

describe("opções dos filtros de closer", () => {
  test("consulta apenas perfis habilitados, ordenados por nome, sem incluir nomes históricos", async () => {
    const profiles = [
      { nome: "Luka", visivel_dropdown_closer: true },
      { nome: "Contato PQA", visivel_dropdown_closer: false },
      { nome: "Fillipe", visivel_dropdown_closer: true },
      { nome: "IA Kommo", visivel_dropdown_closer: false },
      { nome: "Luiz Eduardo", visivel_dropdown_closer: true },
    ];
    const calls: unknown[] = [];
    const client = { from(table: string) {
      calls.push(table);
      return { select(columns: string) {
        calls.push(columns);
        return { eq(column: string, value: boolean) {
          calls.push([column, value]);
          return { async order(sortColumn: string, options: { ascending: boolean }) {
            calls.push([sortColumn, options]);
            const data = profiles.filter(p => p[column as keyof typeof p] === value)
              .sort((a, b) => String(a[sortColumn as keyof typeof a]).localeCompare(String(b[sortColumn as keyof typeof b])) * (options.ascending ? 1 : -1));
            return { data, error: null };
          } };
        } };
      } };
    } };
    expect(await fetchVisibleCloserNames(client)).toEqual(["Fillipe", "Luiz Eduardo", "Luka"]);
    expect(calls).toEqual(["user_profiles", "nome", ["visivel_dropdown_closer", true], ["nome", { ascending: true }]]);
  });
  test("erro na consulta não recupera nomes de leads como alternativa", async () => {
    const error = new Error("Falha de leitura");
    const client = { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: null, error }) }) }) }) };
    await expect(fetchVisibleCloserNames(client)).rejects.toThrow("Falha de leitura");
  });
});