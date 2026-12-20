export interface User {
  id: string;
  name: string;
  email: string;
  created_at: string;
  updated_at: string;
}

export interface AuthSession {
  token: string;
  token_type: "Bearer";
  expires_at: string;
  user: User;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  data: AuthSession;
}

export interface AuthResult {
  success: boolean;
  data: {
    user: User;
    expires_at: string;
  };
}

export interface AuthUserResponse {
  success: boolean;
  data: User;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  name: string;
  email: string;
  password: string;
}