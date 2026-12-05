import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

export default function ResultDialog({ open, onOpenChange, result, onAgain }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="max-w-sm overflow-hidden p-0 text-center">
        <div className="relative px-6 pb-6 pt-9">
          <DialogTitle className="sr-only">转动结果：{result?.name}</DialogTitle>
          <DialogDescription className="sr-only">转盘为你选出了今晚的餐厅</DialogDescription>

          <p className="text-[11px] font-extrabold tracking-[0.42em] text-acc-ink">今晚就吃</p>
          <p className="sk-display mt-4 break-words text-ink [text-shadow:4px_4px_0_var(--soft)] text-[clamp(40px,11vw,56px)] leading-tight">
            {result?.name}
          </p>

          {result?.flavor ? (
            <span className="mt-4 inline-flex rounded-full border-[2.5px] border-ink bg-acc px-3 py-1 text-xs font-extrabold tracking-[0.08em] text-ink">
              {result.flavor}
            </span>
          ) : null}

          {result?.detail ? (
            <p className="mt-3 text-sm font-semibold leading-relaxed text-muted">
              {result.detail}
            </p>
          ) : null}

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <sakuga-button onClick={onAgain}>再转一次</sakuga-button>
            <sakuga-button variant="secondary" onClick={() => onOpenChange(false)}>
              收下
            </sakuga-button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}