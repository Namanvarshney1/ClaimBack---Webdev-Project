import { Link } from 'react-router-dom';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';
import { AppShell } from '../components/layout/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

export function PhasePlaceholderPage({ title, phase, description }) {
  const { user } = useAuth();

  return (
    <AppShell breadcrumb={title}>
      <Card className="max-w-2xl mx-auto my-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <Badge tone="primary">{phase}</Badge>
          <span className="font-mono text-mono-sm text-on-surface-muted">
            Roadmap Scope Boundary
          </span>
        </div>
        <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
        <p className="font-body text-body-md text-on-surface-muted">{description}</p>
        <div className="pt-gutter-sm flex flex-wrap gap-gutter-sm">
          <Link to={getDashboardPathForRole(user?.role)}>
            <Button variant="secondary">Back to dashboard</Button>
          </Link>
          <Link to="/settings/profile">
            <Button variant="outline">Account settings</Button>
          </Link>
        </div>
      </Card>
    </AppShell>
  );
}
