const STEPS = ["Upload", "Review", "Map fields", "Validate", "Quality", "Save", "Done"] as const;

type ImportStepperProps = {
  currentStep: number;
};

export function ImportStepper({ currentStep }: ImportStepperProps) {
  const active = Math.min(Math.max(currentStep, 0), STEPS.length - 1);

  return (
    <ol className="import-stepper" aria-label="Import progress">
      {STEPS.map((step, index) => {
        const state = index < active ? "done" : index === active ? "current" : "upcoming";
        return (
          <li
            key={step}
            className={`import-step import-step--${state}`}
            aria-current={index === active ? "step" : undefined}
          >
            <span className="import-step-marker">{index < active ? "✓" : index + 1}</span>
            <span className="import-step-label">{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
