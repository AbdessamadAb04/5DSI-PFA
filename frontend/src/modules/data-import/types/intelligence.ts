export type AnalysisRequest = {
  import_id: string;
  reference_date?: string;
  inactivity_days: number;
  segment_count?: number;
};

export type AnalysisRunResult = {
  id: string;
  status: string;
  experimental: boolean;
  evaluation_status: string;
  model_name: string | null;
  model_version: string | null;
  data_fingerprint: string | null;
};

export type AnalysisRunDetail = AnalysisRunResult & {
  reference_date: string | null;
  configuration: {
    inactivity_days?: number;
    segment_count?: number | null;
  };
  error: string | null;
  source_import_ids: string[] | null;
};

export type AnalysisRunHistoryItem = {
  id: string;
  status: string;
  created_at: string;
  completed_at: string | null;
  error: string | null;
  configuration: {
    inactivity_days?: number;
    segment_count?: number | null;
  };
  data_fingerprint: string | null;
  source_import_ids: string[] | null;
};

export type SegmentResult = {
  analysis_run_id: string;
  customer_id: string;
  cluster: number;
  label: string;
};

export type ChurnPrediction = {
  analysis_run_id: string;
  prediction_id: string;
  customer_id: string;
  probability: number;
  risk_level: string;
  model_name: string;
  experimental: boolean;
  calibrated: boolean;
  evaluation_status: string;
};

export type PredictionContribution = {
  feature: string;
  value: number;
  shap_value: number;
  impact: string;
};

export type PredictionExplanation = {
  prediction_id: string;
  customer_id: string;
  churn_probability: number;
  risk_level: string;
  main_factors: PredictionContribution[];
  inactivity_days: number;
  model_name: string;
  model_version: string;
  experimental: boolean;
  evaluation_status: string;
};

export type Recommendation = {
  id: string;
  analysis_run_id: string;
  customer_id: string;
  recommendation_type: string;
  priority: string;
  reason: string;
  evidence: unknown;
  status: string;
  created_at: string;
};

export type AnalyticsDashboard = {
  analysis_run_id: string | null;
  total_customers: number;
  total_orders: number;
  total_revenue: number;
  average_order_value: number;
  at_risk_customers: number;
  last_updated: string;
  experimental: boolean;
  evaluation_status: string;
};
