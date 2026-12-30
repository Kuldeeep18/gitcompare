interface ComparisonStatusProps {
  loading: boolean;
  error: string | null;
  /** Names of the two compared users or repositories, once their data has loaded. */
  names: [string, string] | null;
}

/**
 * Announces comparison progress to screen readers. Keep it mounted while the
 * data loads: a live region added together with its text is often not read out.
 */
export function ComparisonStatus({ loading, error, names }: ComparisonStatusProps) {
  let message = '';
  if (loading) {
    message = 'Loading comparison results.';
  } else if (error) {
    message = `Comparison failed: ${error}`;
  } else if (names) {
    message = `Comparison results loaded for ${names[0]} and ${names[1]}.`;
  }

  return (
    <div role="status" aria-live="polite" className="sr-only">
      {message}
    </div>
  );
}
