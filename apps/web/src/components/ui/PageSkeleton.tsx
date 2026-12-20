export function PageSkeleton({
  label,
  lines = 4,
}: {
  label: string;
  lines?: number;
}) {
  return (
    <div className="page-skeleton" role="status" aria-label={label}>
      <span className="skeleton-block skeleton-heading" />
      {Array.from({ length: lines }, (_, index) => (
        <span className="skeleton-block" key={index} />
      ))}
      <span className="skeleton-block skeleton-short" />
    </div>
  );
}
