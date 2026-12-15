/** Un testeur Discord créé par un test, avec son compte typé comme renseigné (facultatif depuis #107). */
export function discordTester<T extends { discordUserId: string | null }>(
  tester: T,
): T & { discordUserId: string } {
  const { discordUserId } = tester;
  if (discordUserId === null) throw new Error("Testeur de test sans compte Discord.");
  return { ...tester, discordUserId };
}
