// When this route is static, a direct visit to ?username=a makes later links to ?username=b show "a" (Next 16.2.6).
export const dynamic = 'force-dynamic';

export default function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
