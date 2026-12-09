export const Row = ({ isLoading }: { isLoading: boolean }) =>
  isLoading ? <div className="skeleton h-4 w-32 animate-pulse bg-neutral-200" /> : <div>Ready</div>;
