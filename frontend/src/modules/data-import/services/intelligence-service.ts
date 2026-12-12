import { environment } from "@/app/config/environment";
import { apiClient } from "@/shared/services/api-client";
import {
  mockGetAnalysisHistory,
  mockGetAnalysisRun,
  mockGetAnalyticsDashboard,
  mockGetChurnPredictions,
  mockGetPredictionExplanation,
  mockGetRecommendations,
  mockGetSegments,
  mockRunAnalysis
} from "@/modules/data-import/mocks/mockBackend";
import type {
  AnalyticsDashboard,
  AnalysisRunHistoryItem,
  AnalysisRunDetail,
  AnalysisRunResult,
  AnalysisRequest,
  ChurnPrediction,
  PredictionExplanation,
  Recommendation,
  SegmentResult
} from "@/modules/data-import/types/intelligence";

function queryPath(
  path: string,
  workspaceId: string,
  analysisRunId?: string
): string {
  const query = new URLSearchParams({ workspace_id: workspaceId });
  if (analysisRunId) query.set("analysis_run_id", analysisRunId);
  return `${path}?${query.toString()}`;
}

export function runAnalysis(
  workspaceId: string,
  request: AnalysisRequest
): Promise<AnalysisRunResult> {
  if (environment.useMockData) return mockRunAnalysis(workspaceId, request);
  return apiClient.post<AnalysisRunResult>(
    queryPath("/analytics/runs", workspaceId),
    request
  );
}

export function getAnalysisRun(
  workspaceId: string,
  analysisRunId: string
): Promise<AnalysisRunDetail> {
  if (environment.useMockData) return mockGetAnalysisRun(workspaceId);
  return apiClient.get<AnalysisRunDetail>(
    queryPath(
      `/analytics/runs/${encodeURIComponent(analysisRunId)}`,
      workspaceId
    )
  );
}

export function getAnalysisHistory(
  workspaceId: string,
  importId: string
): Promise<AnalysisRunHistoryItem[]> {
  if (environment.useMockData) return mockGetAnalysisHistory(workspaceId, importId);
  const query = new URLSearchParams({
    workspace_id: workspaceId,
    import_id: importId
  });
  return apiClient.get<AnalysisRunHistoryItem[]>(`/analytics/runs?${query.toString()}`);
}

export function getSegments(
  workspaceId: string,
  analysisRunId: string
): Promise<SegmentResult[]> {
  if (environment.useMockData) return mockGetSegments(workspaceId);
  return apiClient.get<SegmentResult[]>(
    queryPath("/analytics/segments", workspaceId, analysisRunId)
  );
}

export function getChurnPredictions(
  workspaceId: string,
  analysisRunId: string
): Promise<ChurnPrediction[]> {
  if (environment.useMockData) return mockGetChurnPredictions(workspaceId);
  return apiClient.get<ChurnPrediction[]>(
    queryPath("/analytics/churn", workspaceId, analysisRunId)
  );
}

export function getPredictionExplanation(
  workspaceId: string,
  predictionId: string
): Promise<PredictionExplanation> {
  if (environment.useMockData) return mockGetPredictionExplanation(workspaceId);
  return apiClient.get<PredictionExplanation>(
    queryPath(
      `/analytics/churn/${encodeURIComponent(predictionId)}/explanation`,
      workspaceId
    )
  );
}

export function getRecommendations(
  workspaceId: string,
  analysisRunId: string
): Promise<Recommendation[]> {
  if (environment.useMockData) return mockGetRecommendations(workspaceId);
  return apiClient.get<Recommendation[]>(
    queryPath("/recommendations", workspaceId, analysisRunId)
  );
}

export function getAnalyticsDashboard(
  workspaceId: string,
  analysisRunId: string
): Promise<AnalyticsDashboard> {
  if (environment.useMockData) return mockGetAnalyticsDashboard(workspaceId);
  return apiClient.get<AnalyticsDashboard>(
    queryPath("/analytics/dashboard", workspaceId, analysisRunId)
  );
}
