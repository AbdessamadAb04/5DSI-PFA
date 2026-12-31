import * as importService from "@/modules/data-import/services/import-service";
import * as intelligenceService from "@/modules/data-import/services/intelligence-service";

export type WorkflowServices = Pick<
  typeof importService,
  | "uploadDataset"
  | "listImports"
  | "deleteImport"
  | "getImport"
  | "getWorkflow"
  | "completeWorkflow"
  | "computeProfile"
  | "getProfile"
  | "getMapping"
  | "confirmMapping"
  | "validateImport"
  | "getQuality"
  | "computeQuality"
  | "persistImport"
  | "runImport"
  | "restartImport"
  | "getExecution"
> &
  Pick<
    typeof intelligenceService,
    | "runAnalysis"
    | "getAnalysisRun"
    | "getAnalysisHistory"
    | "getSegments"
    | "getChurnPredictions"
    | "getRecommendations"
    | "getAnalyticsDashboard"
    | "getPredictionExplanation"
  >;

function bindImport<K extends keyof typeof importService>(
  key: K
): (typeof importService)[K] {
  return ((...args: unknown[]) =>
    (importService[key] as (...callArgs: unknown[]) => unknown)(...args)) as (typeof importService)[K];
}

function bindIntelligence<K extends keyof typeof intelligenceService>(
  key: K
): (typeof intelligenceService)[K] {
  return ((...args: unknown[]) =>
    (intelligenceService[key] as (...callArgs: unknown[]) => unknown)(...args)) as (typeof intelligenceService)[K];
}

export const defaultWorkflowServices: WorkflowServices = {
  uploadDataset: bindImport("uploadDataset"),
  listImports: bindImport("listImports"),
  deleteImport: bindImport("deleteImport"),
  getImport: bindImport("getImport"),
  getWorkflow: bindImport("getWorkflow"),
  completeWorkflow: bindImport("completeWorkflow"),
  computeProfile: bindImport("computeProfile"),
  getProfile: bindImport("getProfile"),
  getMapping: bindImport("getMapping"),
  confirmMapping: bindImport("confirmMapping"),
  validateImport: bindImport("validateImport"),
  getQuality: bindImport("getQuality"),
  computeQuality: bindImport("computeQuality"),
  persistImport: bindImport("persistImport"),
  runImport: bindImport("runImport"),
  restartImport: bindImport("restartImport"),
  getExecution: bindImport("getExecution"),
  runAnalysis: bindIntelligence("runAnalysis"),
  getAnalysisRun: bindIntelligence("getAnalysisRun"),
  getAnalysisHistory: bindIntelligence("getAnalysisHistory"),
  getSegments: bindIntelligence("getSegments"),
  getChurnPredictions: bindIntelligence("getChurnPredictions"),
  getRecommendations: bindIntelligence("getRecommendations"),
  getAnalyticsDashboard: bindIntelligence("getAnalyticsDashboard"),
  getPredictionExplanation: bindIntelligence("getPredictionExplanation")
};
