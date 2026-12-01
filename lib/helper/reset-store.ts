export interface ResetSession {
  token: string;
  otpHash: string;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __resetSessions?: Map<string, ResetSession>;
};

export const resetSessions: Map<string, ResetSession> =
  g.__resetSessions ?? (g.__resetSessions = new Map());