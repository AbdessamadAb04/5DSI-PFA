type PlaceholderPageProps = {
  title: string;
};

export function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <section className="page-card">
      <p className="eyebrow">Planned module</p>
      <h2>{title}</h2>
      <p>This area is being prepared. It will connect to the documented API contract and your workspace data.</p>
    </section>
  );
}
