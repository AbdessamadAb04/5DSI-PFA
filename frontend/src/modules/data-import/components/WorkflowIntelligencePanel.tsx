import { useState } from "react";
import type {
  AnalysisRunDetail,
  AnalysisRunHistoryItem,
  AnalyticsDashboard,
  ChurnPrediction,
  PredictionExplanation,
  Recommendation,
  SegmentResult
} from "@/modules/data-import/types/intelligence";
import {
  getPredictionExplanation
} from "@/modules/data-import/services/intelligence-service";
import { WorkflowSection, WorkflowStepBody } from "@/modules/data-import/components/WorkflowStepBody";

type WorkflowIntelligencePanelProps = {
  activeStep: string;
  workspaceId: string;
  analysisRunId: string | null;
  analysisStatus: string | null;
  analysisRun: AnalysisRunDetail | null;
  analysisHistory: AnalysisRunHistoryItem[];
  segments: SegmentResult[];
  predictions: ChurnPrediction[];
  recommendations: Recommendation[];
  dashboard: AnalyticsDashboard | null;
  referenceDate: string;
  inactivityDays: string;
  segmentCount: string;
  onReferenceDateChange: (value: string) => void;
  onInactivityDaysChange: (value: string) => void;
  onSegmentCountChange: (value: string) => void;
  onRunAnalysis: () => void;
  onReturnToSegmentation: () => void;
  busy: boolean;
  readOnly?: boolean;
  runError: string | null;
  getExplanation?: typeof getPredictionExplanation;
};

function message(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The explanation is unavailable for this prediction.";
}

function displayPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function WorkflowIntelligencePanel({
  activeStep,
  workspaceId,
  analysisRunId,
  analysisStatus,
  analysisRun,
  analysisHistory,
  segments,
  predictions,
  recommendations,
  dashboard,
  referenceDate,
  inactivityDays,
  segmentCount,
  onReferenceDateChange,
  onInactivityDaysChange,
  onSegmentCountChange,
  onRunAnalysis,
  onReturnToSegmentation,
  busy,
  readOnly = false,
  runError,
  getExplanation = getPredictionExplanation
}: WorkflowIntelligencePanelProps) {
  const [selectedPredictionId, setSelectedPredictionId] = useState("");
  const [explanation, setExplanation] = useState<PredictionExplanation | null>(null);
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const [explanationBusy, setExplanationBusy] = useState(false);

  const currentPredictionId =
    selectedPredictionId && predictions.some((item) => item.prediction_id === selectedPredictionId)
      ? selectedPredictionId
      : predictions[0]?.prediction_id ?? "";

  async function loadExplanation() {
    if (!currentPredictionId || readOnly) return;
    setExplanation(null);
    setExplanationError(null);
    setExplanationBusy(true);
    try {
      setExplanation(await getExplanation(workspaceId, currentPredictionId));
    } catch (error) {
      setExplanationError(message(error));
    } finally {
      setExplanationBusy(false);
    }
  }

  function renderAnalysisSetup() {
    return (
      <div className="intelligence-run-setup">
        <p>
          Analysis runs against the current workspace dataset. Results are linked to
          this import workflow for reliable resume and review.
        </p>
        <div className="intelligence-settings">
          <label>
            Reference date
            <input
              type="date"
              value={referenceDate}
              onChange={(event) => onReferenceDateChange(event.target.value)}
              disabled={readOnly}
            />
            <small>Leave blank to use today.</small>
          </label>
          <label>
            Inactivity days
            <input
              type="number"
              min={1}
              step={1}
              value={inactivityDays}
              onChange={(event) => onInactivityDaysChange(event.target.value)}
              disabled={readOnly}
            />
          </label>
          <label>
            Segment count
            <input
              type="number"
              min={2}
              step={1}
              value={segmentCount}
              onChange={(event) => onSegmentCountChange(event.target.value)}
              placeholder="Automatic"
              disabled={readOnly}
            />
            <small>Leave blank for the automatic count.</small>
          </label>
        </div>
        {runError ? <p className="import-alert import-alert--error" role="alert">{runError}</p> : null}
        <button
          type="button"
          className="button button-primary"
          onClick={onRunAnalysis}
          disabled={readOnly || busy || Number(inactivityDays) < 1 || (segmentCount !== "" && Number(segmentCount) < 2)}
        >
          {busy ? "Running workspace analysis…" : analysisRunId ? "Run analysis again" : "Run intelligence analysis"}
        </button>
        {analysisStatus === "FEATURE_ENGINEERING" ? (
          <p role="status">The combined segmentation, churn, and recommendation analysis is running.</p>
        ) : null}
      </div>
    );
  }

  function renderCombinedPending(label: string) {
    return (
      <WorkflowSection
        title={`${label} pending`}
        description="Segmentation, churn, and recommendations are produced by one synchronous workspace analysis. Start or retry that combined run from Customer Segmentation."
      >
        {runError ? <p className="import-alert import-alert--error" role="alert">{runError}</p> : null}
        <button
          type="button"
          className="button button--secondary"
          onClick={onReturnToSegmentation}
          disabled={readOnly}
        >
          Go to Customer Segmentation
        </button>
      </WorkflowSection>
    );
  }

  if (activeStep === "data_intelligence.customer_segmentation") {
    return (
      <WorkflowStepBody>
        <WorkflowSection
          title="Analysis Setup"
          description="Review RFM inputs and K-Means customer segments from the linked run."
        >
          {renderAnalysisSetup()}
        </WorkflowSection>
        {analysisStatus === "COMPLETED" ? (
          <WorkflowSection
            title="Segments"
            description={`${segments.length.toLocaleString()} customer segment assignments`}
          >
            {analysisRun ? (
              <p className="intelligence-run-meta">
                Run {analysisRun.id} · {analysisRun.model_name ?? "Model"}{" "}
                {analysisRun.model_version ?? ""}
              </p>
            ) : null}
            <ul className="intelligence-result-list">
              {segments.slice(0, 12).map((item) => (
                <li key={`${item.analysis_run_id}-${item.customer_id}`}>
                  Customer {item.customer_id}: {item.label} (cluster {item.cluster})
                </li>
              ))}
            </ul>
          </WorkflowSection>
        ) : null}
        {analysisHistory.length > 0 ? (
          <WorkflowSection
            title="Workspace analysis history"
            description="Runs that included this import in their workspace-wide source data."
          >
            <ul className="intelligence-result-list">
              {analysisHistory.map((run) => (
                <li key={run.id}>
                  <strong>{run.id}</strong> · {run.status.replaceAll("_", " ")} ·{" "}
                  {new Date(run.created_at).toLocaleString()}
                  {run.id === analysisRunId ? " · Current run" : ""}
                  {run.error ? <span> · {run.error}</span> : null}
                </li>
              ))}
            </ul>
          </WorkflowSection>
        ) : null}
      </WorkflowStepBody>
    );
  }

  if (activeStep === "data_intelligence.churn_prediction") {
    return (
      <WorkflowStepBody>
        {analysisStatus !== "COMPLETED" ? renderCombinedPending("Churn Prediction") : (
          <WorkflowSection
            title="Predictions"
            description={`${predictions.length.toLocaleString()} customer predictions at risk levels produced by the same workspace analysis run.`}
          >
            <ul className="intelligence-result-list">
              {predictions.slice(0, 12).map((item) => (
                <li key={item.prediction_id}>
                  Customer {item.customer_id}: {item.risk_level} risk ·{" "}
                  {displayPercent(item.probability)}
                </li>
              ))}
            </ul>
          </WorkflowSection>
        )}
      </WorkflowStepBody>
    );
  }

  if (activeStep === "data_intelligence.explainable_ai") {
    return (
      <WorkflowStepBody>
        {analysisStatus !== "COMPLETED" ? (
          renderCombinedPending("Explainable AI")
        ) : predictions.length === 0 ? (
          <WorkflowSection title="Explanation">
            <p className="import-empty">No predictions are available for this run.</p>
          </WorkflowSection>
        ) : (
          <WorkflowSection
            title="Explanation"
            description="Explanations are optional and requested per prediction when supported."
          >
            <div className="explanation-preview">
              <label>
                Prediction
                <select
                  value={currentPredictionId}
                  disabled={readOnly}
                  onChange={(event) => {
                    setSelectedPredictionId(event.target.value);
                    setExplanation(null);
                    setExplanationError(null);
                  }}
                >
                  {predictions.map((item) => (
                    <option key={item.prediction_id} value={item.prediction_id}>
                      Customer {item.customer_id} · {item.risk_level} risk
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => void loadExplanation()}
                disabled={readOnly || explanationBusy}
              >
                {explanationBusy ? "Loading explanation…" : "Show explanation"}
              </button>
              {explanationError ? (
                <p className="import-alert import-alert--warning" role="status">
                  {explanationError} This optional result does not block workflow completion.
                </p>
              ) : null}
              {explanation ? (
                <ul className="intelligence-result-list">
                  {explanation.main_factors.map((item) => (
                    <li key={item.feature}>
                      {item.feature}: {String(item.value)} · {item.impact} impact
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </WorkflowSection>
        )}
      </WorkflowStepBody>
    );
  }

  if (activeStep === "data_intelligence.ai_recommendations") {
    return (
      <WorkflowStepBody>
        {analysisStatus !== "COMPLETED" ? renderCombinedPending("AI Recommendations") : (
          <WorkflowSection
            title="Recommendations"
            description="Suggested actions, priority, and rationale for this run."
          >
            <ul className="intelligence-result-list">
              {recommendations.length === 0 ? (
                <li>No recommendations were generated for this run.</li>
              ) : recommendations.slice(0, 12).map((item) => (
                <li key={item.id}>
                  Customer {item.customer_id}: {item.recommendation_type} · {item.priority}
                  {" — "}{item.reason}
                </li>
              ))}
            </ul>
          </WorkflowSection>
        )}
      </WorkflowStepBody>
    );
  }

  if (activeStep === "data_intelligence.customer_intelligence_dashboard") {
    return (
      <WorkflowStepBody>
        {dashboard ? (
          <WorkflowSection
            title="Workspace KPIs"
            description="Customer/order totals reflect the current workspace dataset; at-risk counts and recommendations are scoped to the linked analysis run."
          >
            <dl className="intelligence-kpis">
              <div><dt>Customers</dt><dd>{dashboard.total_customers.toLocaleString()}</dd></div>
              <div><dt>Orders</dt><dd>{dashboard.total_orders.toLocaleString()}</dd></div>
              <div><dt>Revenue</dt><dd>{dashboard.total_revenue.toLocaleString()}</dd></div>
              <div><dt>Average order value</dt><dd>{dashboard.average_order_value.toLocaleString()}</dd></div>
              <div><dt>At-risk customers</dt><dd>{dashboard.at_risk_customers.toLocaleString()}</dd></div>
              <div><dt>Recommendations</dt><dd>{recommendations.length.toLocaleString()}</dd></div>
            </dl>
          </WorkflowSection>
        ) : analysisStatus === "COMPLETED" ? (
          <WorkflowSection title="Workspace KPIs">
            <p role="status">Loading workspace dashboard…</p>
          </WorkflowSection>
        ) : (
          renderCombinedPending("Customer Intelligence Dashboard")
        )}
      </WorkflowStepBody>
    );
  }

  return (
    <WorkflowStepBody>
      {analysisStatus === "FAILED" ? (
        <p className="import-alert import-alert--error" role="alert">
          {analysisRun?.error ?? runError ?? "The combined workspace analysis failed."}
        </p>
      ) : null}
      {analysisStatus !== "COMPLETED" ? (
        <WorkflowSection
          title="Analysis Setup"
          description="Complete Data Engineering before starting intelligence analysis."
        >
          {renderAnalysisSetup()}
        </WorkflowSection>
      ) : (
        <WorkflowSection title="Analysis Setup">
          <p>Analysis run {analysisRunId} is ready for Review &amp; Complete.</p>
        </WorkflowSection>
      )}
    </WorkflowStepBody>
  );
}
