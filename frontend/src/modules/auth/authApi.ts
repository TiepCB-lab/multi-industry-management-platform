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
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>('/auth/login', {
    username,
    password,
  });

  return response.data;
}
