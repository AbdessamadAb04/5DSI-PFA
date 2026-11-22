type PlaceholderPageProps = {
  title: string;
};

export function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <section className="page-card">
      <p className="eyebrow">Module</p>
      <h2>{title}</h2>
      <p>This module is scaffolded and ready for its documented API contract.</p>
    </section>
  );
}
