const TZ = "America/Sao_Paulo";

function partsSP(iso: string) {
  const d = new Date(iso);
  const weekday = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "long" }).format(d).toLowerCase();
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return { weekday, date, time };
}

const NOME_COMPLETO_CLOSER: Record<string, string> = {
  "Luka": "Luka Freitas",
  "Fillipe": "Fillipe Amorim",
  "Danilo Domiciano": "Danilo Domiciano",
};

export function linkReuniaoSeguro(value?: string | null): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function buildLinkfyReuniaoMessage(card: {
  nome: string;
  empresa?: string | null;
  owner?: string | null;
  data_reuniao?: string | null;
  link_reuniao?: string | null;
}, reunioesFarol: number | null): string | null {
  const link = linkReuniaoSeguro(card.link_reuniao);
  if (reunioesFarol !== 0 || !card.data_reuniao || !link) return null;
  return buildReuniaoMessage({
    cliente: card.nome,
    empresa: card.empresa,
    closer: card.owner,
    data_inicio: card.data_reuniao,
    link,
  });
}

export function buildReuniaoMessage(params: {
  cliente: string;
  empresa?: string | null;
  data_inicio: string;
  data_fim?: string | null;
  link: string;
  closer?: string | null;
}): string {
  const { cliente, empresa, data_inicio, data_fim, link, closer } = params;
  const ini = partsSP(data_inicio);
  const horario = data_fim ? `${ini.time} às ${partsSP(data_fim).time}` : `às ${ini.time}`;
  const primeiroNome = (cliente || "").trim().split(/\s+/)[0] || cliente;
  const dataExtenso = `${ini.weekday}, ${ini.date}`;
  const nomeCompletoCloser = closer ? (NOME_COMPLETO_CLOSER[closer] || closer) : "";

  const linhas = [
    "📌 *Reunião confirmada — Pena Quadros Advocacia*",
    "",
    `${primeiroNome}, está tudo certo! Sua reunião está agendada:`,
    "",
  ];
  if (empresa && empresa.trim()) linhas.push(`🏢 *Empresa:* ${empresa}`);
  linhas.push(`🗓️ *Data:* ${dataExtenso}`);
  linhas.push(`🕐 *Horário:* ${horario}`);
  linhas.push(`💻 *Link da reunião:* ${link}`);
  if (nomeCompletoCloser) linhas.push(`🧑‍⚖️ *Especialista:* ${nomeCompletoCloser}`);
  linhas.push("");
  linhas.push("Qualquer dúvida, estou à disposição. Até lá!");
  return linhas.join("\n");
}
