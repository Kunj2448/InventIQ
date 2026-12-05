import React, { useRef, useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { DropdownMenu } from '@/components/ui/Dialog';
import { MetricCard } from '@/components/dashboard/MetricCard';

function FocusTrapHarness() {
  const [open, setOpen] = useState(false);
  const [ticks, setTicks] = useState(0);
  const panelRef = useRef(null);

  // Inline onClose across parent re-renders must NOT steal focus
  useFocusTrap(open, panelRef, () => setOpen(false));

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Trap
      </button>
      {open && (
        <div ref={panelRef} tabIndex={-1} data-testid="trap-panel">
          <button type="button">FirstBtn</button>
          <button type="button" onClick={() => setTicks((t) => t + 1)}>
            SecondBtn {ticks}
          </button>
        </div>
      )}
    </div>
  );
}

describe('Phase 13 Accessibility & Rendering Regressions', () => {
  it('useFocusTrap does not steal focus back to first element when parent re-renders with inline onClose', () => {
    render(<FocusTrapHarness />);
    fireEvent.click(screen.getByText('Open Trap'));

    const secondBtn = screen.getByText(/SecondBtn/);
    secondBtn.focus();
    expect(document.activeElement).toBe(secondBtn);

    // Trigger parent state update (re-creates inline onClose arrow)
    fireEvent.click(secondBtn);
    expect(document.activeElement).toBe(secondBtn);
  });

  it('DropdownMenu supports ArrowDown navigation and Escape closes cleanly', () => {
    const onFirst = vi.fn();
    const onSecond = vi.fn();
    render(
      <DropdownMenu
        trigger={<button type="button">Actions</button>}
        items={[
          { label: 'View', onClick: onFirst },
          { label: 'Delete', danger: true, onClick: onSecond },
        ]}
      />
    );

    const trigger = screen.getByText('Actions');
    fireEvent.click(trigger);

    const viewItem = screen.getByRole('menuitem', { name: 'View' });
    const deleteItem = screen.getByRole('menuitem', { name: 'Delete' });
    viewItem.focus();
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(deleteItem);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('MetricCard pairs growth percentage with directional SVG icon (non-color indicator)', () => {
    const { container } = render(
      <MetricCard title="Revenue" value="₹10,000" growthPct={12.5} />
    );
    expect(screen.getByText('+12.5%')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
