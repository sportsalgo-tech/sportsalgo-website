import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StatusBadge } from '../../src/components/common/StatusBadge';
import { StatsCard } from '../../src/components/common/StatsCard';
import { ConfirmDialog } from '../../src/components/common/ConfirmDialog';
import { SyncStatusBar } from '../../src/components/common/SyncStatusBar';
import { Activity } from 'lucide-react';

describe('UI Components', () => {
  it('renders StatusBadge for supported Google Sheet statuses', () => {
    render(<StatusBadge status="Advance paid" />);
    expect(screen.getByText('Advance paid')).toBeInTheDocument();
  });

  it('renders StatsCard with metric value and subtitle', () => {
    render(
      <StatsCard
        title="New Bookings"
        value={4}
        subtitle="Needs reply"
        icon={Activity}
      />
    );
    expect(screen.getByText('New Bookings')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Needs reply')).toBeInTheDocument();
  });

  it('renders ConfirmDialog and triggers confirm/cancel callbacks', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        title="Confirm Cancellation"
        description="Cancel booking SA-3011-0001?"
        confirmLabel="Cancel Booking"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    fireEvent.click(screen.getByText('Cancel Booking'));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Keep Record'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders SyncStatusBar and triggers manual refresh', () => {
    const onRefresh = vi.fn();
    render(
      <SyncStatusBar
        dataUpdatedAt={Date.now()}
        isFetching={false}
        onRefresh={onRefresh}
      />
    );

    fireEvent.click(screen.getByText('Refresh'));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
