type ProfileQuery = {
  select: (columns: string) => {
    eq: (column: string, value: boolean) => {
      order: (column: string, options: { ascending: boolean }) => PromiseLike<{
        data: { nome: string }[] | null;
        error: unknown;
      }>;
    };
  };
};

export async function fetchVisibleCloserNames(client: { from: (table: string) => ProfileQuery }): Promise<string[]> {
  const { data, error } = await client.from("user_profiles")
    .select("nome")
    .eq("visivel_dropdown_closer", true)
    .order("nome", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(profile => profile.nome);
}