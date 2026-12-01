export interface PendingRegistration {
  id: string;
  email: string;
  password: string; // already bcrypt-hashed
  name: string;
  role: 'COACH' | 'CLIENT';
  birthDate: Date | null;
  gender: string | null;
  otpHash: string; // HMAC of the emailed code, never the code itself
  expiresAt: number;
}

// Pinned to globalThis so every route bundle (and dev hot reload) shares one Map
const g = globalThis as unknown as {
  __pendingRegistrations?: Map<string, PendingRegistration>;
};

export const pendingRegistrations: Map<string, PendingRegistration> =
  g.__pendingRegistrations ?? (g.__pendingRegistrations = new Map());