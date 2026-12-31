
import { EmptyState } from '@/components/shared/empty-state';
import { SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center">
      <EmptyState
        title="404 - Page Not Found"
        message="Sorry, the page you're looking for doesn't exist or may have been moved."
        actionLabel="Back to Home"
        actionHref="/"
        icon={<SearchX className="h-8 w-8 text-muted-foreground" />}
      />
    </main>
  );
}
