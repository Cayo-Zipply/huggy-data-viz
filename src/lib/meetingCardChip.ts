const timeZone = "America/Sao_Paulo";
const formatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function parts(date: Date) {
  const values = Object.fromEntries(formatter.formatToParts(date).map(p => [p.type, p.value]));
  return {
    day: values.day, month: values.month, time: `${values.hour}:${values.minute}`,
    // Compare calendar days in São Paulo, not the browser's calendar.
    calendarDay: Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day)),
  };
}

export function meetingCardChip(
  card: { stage: string; data_reuniao?: string | null },
  now = new Date(),
) {
  if (!card.data_reuniao || !["reuniao_marcada", "reuniao_agendada"].includes(card.stage)) return null;
  const meeting = new Date(card.data_reuniao);
  if (!Number.isFinite(meeting.getTime()) || !Number.isFinite(now.getTime())) return null;
  const date = parts(meeting);
  const today = parts(now);
  const isToday = date.calendarDay === today.calendarDay;
  const label = isToday ? "Hoje"
    : date.calendarDay === today.calendarDay + 86400000 ? "Amanhã"
    : `${date.day}/${date.month}`;
  const tone = meeting.getTime() < now.getTime() ? "past" : isToday ? "today" : "future";
  return {
    text: `📅 ${label} · ${date.time}`,
    tone,
    tooltip: tone === "past" ? "Reunião já passou — atualizar etapa" : null,
  };
}