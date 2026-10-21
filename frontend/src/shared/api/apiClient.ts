import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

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
    const token = localStorage.getItem("access_token");
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const branchId = localStorage.getItem("active_branch_id");
    if (branchId && config.headers) {
      config.headers["X-Branch-Id"] = branchId;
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
      if (error.response.status === 401) {
        localStorage.removeItem("access_token");
        // Có thể chuyển hướng về trang /login nếu đang ở trình duyệt
      }

      const problem = error.response.data;
      const customMessage =
        problem?.detail || problem?.title || error.message || "Đã xảy ra lỗi";

      return Promise.reject(new Error(customMessage, { cause: problem }));
    }

    return Promise.reject(error);
  }
);
