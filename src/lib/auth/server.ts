import { createNeonAuth } from "@neon/auth/next/server";

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});

/**
 * Narrow contract over the Better Auth admin plugin mounted by Neon Auth.
 *
 * `createNeonAuth` widens `.admin` to `unknown` in its published types even
 * though the endpoints exist at runtime (`/api/auth/admin/*`). This facade
 * keeps the routes type-safe without `any`.
 */
export type AuthAdminClient = {
  createUser(input: {
    email: string;
    name: string;
    password?: string;
    role?: string;
  }): Promise<{
    data?: { user?: { id: string } } | null;
    error?: { message?: string } | null;
  }>;
  setRole(input: {
    userId: string;
    role: string;
  }): Promise<{ error?: { message?: string } | null }>;
  setUserPassword(input: {
    userId: string;
    newPassword: string;
  }): Promise<{ error?: { message?: string } | null }>;
  banUser(input: {
    userId: string;
  }): Promise<{ error?: { message?: string } | null }>;
  unbanUser(input: {
    userId: string;
  }): Promise<{ error?: { message?: string } | null }>;
  removeUser(input: {
    userId: string;
  }): Promise<{ error?: { message?: string } | null }>;
};

export const authAdmin = auth.admin as AuthAdminClient;
