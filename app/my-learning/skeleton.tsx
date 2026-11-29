/** Placeholder heading and cards while the learner's courses load. */
export function MyLearningSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="mt-8 h-9 w-52 rounded-xs bg-neutral-200/70" />
      <div className="mt-9 h-7 w-36 rounded-xs bg-neutral-200/70" />
      <div className="mt-5 grid gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-93 rounded-md border border-neutral-200 bg-white" />
        ))}
      </div>
    </div>
  );
}
