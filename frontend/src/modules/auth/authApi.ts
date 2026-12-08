import { apiClient } from '@/shared/api/apiClient';

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  userId: string;
  username: string;
  fullName: string;
  tenantId: string;
  roles: string[];
  branchIds: string[];
  mustChangePassword?: boolean;
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>('/auth/login', {
    username,
    password,
  });

  return response.data;
}

export interface CurrentUser {
  userId: string;
  username: string;
  fullName: string;
  tenantId: string;
  status: string;
  roles: string[];
  branchIds: string[];
  mustChangePassword?: boolean;
}

export async function getCurrentUser(): Promise<CurrentUser> {
  return (await apiClient.get<CurrentUser>('/auth/me')).data;
}

export async function logoutCurrentToken(): Promise<void> {
  await apiClient.post('/auth/logout');
}
