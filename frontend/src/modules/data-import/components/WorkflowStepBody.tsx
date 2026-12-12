import type { ReactNode } from "react";

type WorkflowStepBodyProps = {
  children: ReactNode;
};

export function WorkflowStepBody({ children }: WorkflowStepBodyProps) {
  return <div className="workflow-step-body">{children}</div>;
}

type WorkflowSectionProps = {
  title: string;
  id?: string;
  description?: ReactNode;
  action?: ReactNode;
  groupLabel?: string;
  children?: ReactNode;
};

function sectionId(title: string): string {
  return `workflow-section-${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;
}

export function WorkflowSection({
  title,
  id,
  description,
  action,
  groupLabel,
  children
}: WorkflowSectionProps) {
  const headingId = id ?? sectionId(title);

  const content = (
    <>
      <header className="workflow-section-header">
        <div className="workflow-section-copy">
          <h3 id={headingId}>{title}</h3>
          {description ? <p>{description}</p> : null}
        </div>
        {action ? <div className="workflow-section-action">{action}</div> : null}
      </header>
      {children ? <div className="workflow-section-body">{children}</div> : null}
    </>
  );

  if (groupLabel) {
    return (
      <div className="workflow-section" role="group" aria-label={groupLabel}>
        {content}
      </div>
    );
  }

  return (
    <section className="workflow-section" aria-labelledby={headingId}>
      {content}
    </section>
  );
}
