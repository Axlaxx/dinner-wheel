import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// 统一的自绘确认框，替代浏览器原生 confirm
export default function ConfirmDialog({
  open,
  title = "确认操作",
  description = "",
  confirmText = "确认",
  cancelText = "取消",
  danger = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel?.();
      }}
    >
      <DialogContent hideClose className="max-w-sm text-center">
        <div
          aria-hidden="true"
          className={cn(
            "sk-confirm-badge mx-auto grid size-14 place-items-center rounded-full border-[3px] border-ink text-2xl font-black text-ink",
            danger ? "bg-acc" : "bg-panel-soft"
          )}
        >
          !
        </div>
        <DialogTitle className="text-center">{title}</DialogTitle>
        {description ? (
          <DialogDescription className="text-center text-sm leading-relaxed">
            {description}
          </DialogDescription>
        ) : null}
        <div className="mt-2 flex justify-center gap-3">
          <sakuga-button variant="secondary" onClick={onCancel}>
            {cancelText}
          </sakuga-button>
          <sakuga-button
            onClick={onConfirm}
            style={
              danger
                ? { "--sk-btn-line": "var(--acc)", "--sk-btn-sh": "6px 7px 0 var(--acc)" }
                : undefined
            }
          >
            {confirmText}
          </sakuga-button>
        </div>
      </DialogContent>
    </Dialog>
  );
}