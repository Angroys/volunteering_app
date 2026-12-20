import React, { useState } from 'react';
import { Button } from './Button';
import { BottomSheet } from './Overlays';

/** "Are you sure?" for things that can't be undone. */
export const ConfirmSheet: React.FC<{
  open: boolean; onClose: () => void; title: string; confirm: string; keep: string;
  onConfirm: () => Promise<unknown>; children: React.ReactNode;
}> = ({ open, onClose, title, confirm, keep, onConfirm, children }) => {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    await onConfirm();
    setBusy(false);
    onClose();
  };
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <p className="text-[14px] font-medium text-[#52665D]">{children}</p>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Button size="md" variant="outline" onClick={onClose}>{keep}</Button>
        <Button size="md" variant="danger" disabled={busy} onClick={run}>{confirm}</Button>
      </div>
    </BottomSheet>
  );
};
