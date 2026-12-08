import { apiClient } from "@/shared/api/apiClient";

export interface DailyRevenueDto {
  date: string;
  totalRevenue: number;
  productRevenue: number;
  timeServiceRevenue: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  averageOrderValue: number;
}

export interface ResourceUtilizationDto {
  resourceId: string;
  resourceName: string;
  resourceType: string;
  totalAvailableHours: number;
  totalOccupiedHours: number;
  occupancyRatePercentage: number;
  sessionCount: number;
}

export interface TopProductDto {
  productId: string;
  productName: string;
  productCode: string;
  quantitySold: number;
  totalRevenue: number;
}

export interface LatestBatchInfoDto {
  batchId: string;
  startedAt: string;
  completedAt?: string | null;
  status: string;
  lastExtractedTimestamp?: string | null;
  recordsExtracted?: number | null;
  recordsLoaded?: number | null;
  errorMessage?: string | null;
}

export interface BranchSummaryDto {
  branchId: string;
  branchName: string;
  totalRevenue: number;
  completedOrdersCount: number;
}

export interface PaymentMethodDailyRevenueDto {
  date: string;
  cashRevenue: number;
  cashCount: number;
  transferRevenue: number;
  transferCount: number;
  cardRevenue: number;
  cardCount: number;
  totalRevenue: number;
  totalCount: number;
}

export const reportsApi = {
  /**
   * Truy vấn doanh thu theo ngày từ Data Mart (schema analytics.fact_daily_revenue).
   */
  getDailyRevenue: async (
    branchId: string,
    startDate: string,
    endDate: string
  ): Promise<DailyRevenueDto[]> => {
    const res = await apiClient.get<DailyRevenueDto[]>("/analytics/revenue/daily", {
      params: { branchId, startDate, endDate },
    });
    return res.data;
  },

  /**
   * Truy vấn hiệu suất sử dụng bàn/phòng từ analytics.fact_resource_utilization.
   */
  getResourceUtilization: async (
    branchId: string,
    startDate: string,
    endDate: string
  ): Promise<ResourceUtilizationDto[]> => {
    const res = await apiClient.get<ResourceUtilizationDto[]>("/analytics/resources/utilization", {
      params: { branchId, startDate, endDate },
    });
    return res.data;
  },

  /**
   * Truy vấn top sản phẩm bán chạy nhất từ analytics.fact_product_sales_daily.
   */
  getTopProducts: async (
    branchId: string,
    startDate: string,
    endDate: string,
    limit = 5
  ): Promise<TopProductDto[]> => {
    const res = await apiClient.get<TopProductDto[]>("/analytics/products/top", {
      params: { branchId, startDate, endDate, limit },
    });
    return res.data;
  },

  /**
   * Lấy thông tin mẻ ETL mới nhất từ bảng nhật ký analytics.etl_batch_log.
   */
  getLatestBatchInfo: async (): Promise<LatestBatchInfoDto | null> => {
    const res = await apiClient.get<LatestBatchInfoDto | null>("/analytics/batch/latest");
    return res.status === 204 || !res.data ? null : res.data;
  },

  /**
   * Truy vấn so sánh tổng quan doanh thu giữa các chi nhánh trong tenant.
   */
  getBranchesSummary: async (
    startDate: string,
    endDate: string
  ): Promise<BranchSummaryDto[]> => {
    const res = await apiClient.get<BranchSummaryDto[]>("/analytics/branches/summary", {
      params: { startDate, endDate },
    });
    return res.data;
  },

  /**
   * Đối soát doanh thu theo hình thức thanh toán (Tiền mặt, Chuyển khoản, Thẻ) đọc trực tiếp theo ngày Việt Nam.
   */
  getDailyPaymentMethodRevenue: async (
    branchId: string,
    startDate: string,
    endDate: string
  ): Promise<PaymentMethodDailyRevenueDto[]> => {
    const res = await apiClient.get<PaymentMethodDailyRevenueDto[]>("/analytics/revenue/payment-methods", {
      params: { branchId, startDate, endDate },
    });
    return res.data;
  },
};
