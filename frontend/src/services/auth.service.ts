import { apiFetch } from "../lib/api/client";
import type {
  AuthResult,
  AuthUserResponse,
  LoginCredentials,
  RegisterCredentials,
  User,
} from "../types/auth";

export const authService = {
  async login(credentials: LoginCredentials): Promise<User> {
    const result = await apiFetch<AuthResult>("auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });

    return result.data.user;
  },

  async register(credentials: RegisterCredentials): Promise<User> {
    const result = await apiFetch<AuthResult>("auth/register", {
      method: "POST",
      body: JSON.stringify(credentials),
    });

    return result.data.user;
  },

  async getCurrentUser(): Promise<User> {
    const result = await apiFetch<AuthUserResponse>("auth/me");

    return result.data;
  },

  async logout(): Promise<void> {
    await apiFetch("auth/logout", {
      method: "POST",
    });
  },
};