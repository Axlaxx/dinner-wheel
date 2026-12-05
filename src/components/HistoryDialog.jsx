import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function formatWhen(timestamp) {
  if (!timestamp) return "更早";
  const date = new Date(timestamp);
  const now = new Date();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");

  if (date.toDateString() === now.toDateString()) {
    return `今天 ${hh}:${mm}`;
  }
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hh}:${mm}`;
}

export default function HistoryDialog({ open, onOpenChange, history, onClear }) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirmOpen(false);
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>转动记录</DialogTitle>
          <DialogDescription>
            {history.length ? `最近记录了 ${history.length} 次转动` : "还没有转动记录"}
          </DialogDescription>
        </DialogHeader>

        <div className="scroll-thin max-h-[52vh] overflow-y-auto">
          {history.length === 0 ? (
            <p className="py-10 text-center text-sm font-bold text-muted">
              转一次，这里就会记下来。
            </p>
          ) : (
            <ul className="divide-y-2 divide-line">
              {history.map((entry, index) => (
                <li
                  key={`${entry.at ?? "old"}-${index}`}
                  className="flex items-center justify-between gap-4 py-2.5 text-sm"
                >
                  <span className="text-xs font-bold tabular-nums text-muted">
                    {formatWhen(entry.at)}
                  </span>
                  <span className="font-extrabold">{entry.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter className="sm:justify-between">
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={history.length === 0}
            className="rounded-[12px] px-3 py-2 text-sm font-extrabold text-acc-ink underline-offset-4 transition hover:underline disabled:cursor-not-allowed disabled:opacity-40"
          >
            清空记录
          </button>
          <sakuga-button onClick={() => onOpenChange(false)}>关闭</sakuga-button>
        </DialogFooter>
      </DialogContent>

      <ConfirmDialog
        open={confirmOpen}
        title="清空转动记录？"
        description="所有转动记录会一起删除，无法恢复。"
        confirmText="清空"
        danger
        onConfirm={() => {
          onClear();
          setConfirmOpen(false);
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </Dialog>
  );
}