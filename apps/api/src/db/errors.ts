/** Database errors repeat the values they were given, so only their code may reach the log. */
export function withoutDetails(error: unknown, what: string): Error {
  const { code } = ((error as Error).cause ?? error) as { code?: string };
  return new Error(`${what} failed (${code ?? 'no code'})`);
}
