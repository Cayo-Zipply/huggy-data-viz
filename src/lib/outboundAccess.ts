export function ownerMatches(cardOwner: string | null, target: string) {
  if (!cardOwner || !target) return false;
  const owner = cardOwner.toLowerCase().trim();
  const name = target.toLowerCase().trim();
  return owner === name || owner.startsWith(name + " ") || owner.includes(name);
}

export function isOutboundOrigin(origem: string | null | undefined) {
  return (origem ?? "").trim().toLowerCase() === "outbound";
}

export function canViewOutbound(isAdmin: boolean, permissoes: string[] | null | undefined) {
  return isAdmin || permissoes?.includes("ver_outbound") === true;
}

export function isOutboundReadOnly(
  card: { origem?: string | null; owner: string | null },
  currentUserName: string,
  isAdmin: boolean,
  permissoes: string[] | null | undefined,
) {
  return !isAdmin
    && canViewOutbound(isAdmin, permissoes)
    && isOutboundOrigin(card.origem)
    && !ownerMatches(card.owner, currentUserName);
}
