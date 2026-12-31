type LoadingMessageProps = {
  label: string;
};

export function LoadingMessage({ label }: LoadingMessageProps) {
  return (
    <p className="import-workflow-loading" role="status">
      <span>{label}</span>
      <span className="import-workflow-loading-dots" aria-hidden="true">
        <span className="import-workflow-loading-dot" />
        <span className="import-workflow-loading-dot" />
        <span className="import-workflow-loading-dot" />
      </span>
    </p>
  );
}
