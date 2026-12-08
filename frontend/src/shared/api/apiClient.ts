import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { endSession, readSession } from "@/modules/auth/session";

/**
 * Định dạng phản hồi lỗi chuẩn RFC 7807 ProblemDetail từ Spring Boot backend.
 */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  timestamp?: string;
  invalidParams?: Array<{
    field: string;
    reason: string;
  }>;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

/**
 * Axios instance chuẩn hóa để giao tiếp với Spring Boot Modular Monolith backend.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

// Request Interceptor: Tự động gán JWT Token và Branch ID (nếu có)
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const session = readSession();
    if (session && config.headers && config.url !== '/auth/login') {
      config.headers.Authorization = `Bearer ${session.accessToken}`;
      const url = config.url ?? '';
      if (session.activeBranchId && !['/auth/me', '/auth/logout', '/auth/password'].includes(url) && !url.startsWith('/admin')) {
        config.headers["X-Branch-Id"] = session.activeBranchId;
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Chuẩn hóa lỗi theo RFC 7807 ProblemDetail
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ProblemDetail>) => {
    if (error.response) {
      // Bắt lỗi 401 Unauthorized: token hết hạn hoặc không hợp lệ
      const session = readSession();
      if (error.response.status === 401 && session &&
          error.config?.headers?.Authorization === `Bearer ${session.accessToken}`) {
        endSession();
      }

      const problem = error.response.data;
      const customMessage =
        problem?.detail || problem?.title || error.message || "Đã xảy ra lỗi";

      return Promise.reject(new Error(customMessage, { cause: problem }));
    }

    return Promise.reject(error);
  }
);
