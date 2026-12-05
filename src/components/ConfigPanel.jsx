import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, Trash2, X } from "lucide-react";
import { getFx, toast } from "@/lib/feedback";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  SheetContent,
} from "@/components/ui/dialog";
import { SakugaInput, SakugaSlider, SakugaToggle } from "@/components/ui/sakuga-controls";
import { cn } from "@/lib/utils";
import {
  DEFAULT_ITEMS,
  MAX_GROUPS,
  MAX_ITEMS,
  MAX_WEIGHT,
  MIN_WEIGHT,
  PALETTES,
} from "@/lib/wheel";

let rowSequence = 0;
let groupSequence = 0;

function nextId(prefix) {
  rowSequence += 1;
  return `${prefix}-${Date.now()}-${rowSequence}`;
}

function emptyRow() {
  return { id: nextId("row"), name: "", weight: 1, flavor: "", detail: "" };
}

function cloneGroup(group) {
  return {
    id: group.id,
    name: group.name,
    items: group.items.map((item) => ({ ...item, id: nextId("row") })),
  };
}

export default function ConfigPanel({
  open,
  onOpenChange,
  groups,
  activeGroupId,
  removeWinner,
  onSave,
  onPreview,
  onLift,
  closing = false,
  theme = "light",
}) {
  const [draftGroups, setDraftGroups] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draftRemove, setDraftRemove] = useState(false);
  const [activeRowId, setActiveRowId] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [exitingRows, setExitingRows] = useState({});
  const [confirmingId, setConfirmingId] = useState(null);
  const [exitingGroupId, setExitingGroupId] = useState(null);
  const listRef = useRef(null);
  const chipRowRef = useRef(null);
  const addGroupRef = useRef(null);
  const addRowRef = useRef(null);
  const colors = (PALETTES[theme] || PALETTES.light).colors;

  const selectedGroup =
    draftGroups.find((group) => group.id === selectedId) ?? draftGroups[0] ?? null;
  const confirmingGroup = draftGroups.find((group) => group.id === confirmingId) ?? null;

  useEffect(() => {
    if (!open) return;
    const initialId = groups.some((group) => group.id === activeGroupId)
      ? activeGroupId
      : groups[0]?.id ?? null;

    setDraftGroups(groups.map(cloneGroup));
    setSelectedId(initialId);
    setDraftRemove(removeWinner);
    setActiveRowId(null);
    setExpanded({});
    setExitingRows({});
    setConfirmingId(null);
    setExitingGroupId(null);
  }, [open]); // 仅在打开时同步一次，避免编辑中被覆盖

  // 编辑即预览：转盘实时跟随当前分组的草稿变化
  useEffect(() => {
    if (!open) return;
    const group = draftGroups.find((entry) => entry.id === selectedId);
    onPreview(group ? group.items : []);
  }, [draftGroups, selectedId, open, onPreview]);

  const totalWeight = selectedGroup
    ? selectedGroup.items.reduce((sum, row) => sum + row.weight, 0) || 1
    : 1;

  function updateItems(mapper) {
    setDraftGroups((prev) =>
      prev.map((group) =>
        group.id === selectedId ? { ...group, items: mapper(group.items) } : group
      )
    );
  }

  function updateRow(id, patch) {
    updateItems((items) => items.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function removeRow(id, trigger) {
    if (exitingRows[id]) return;
    if (activeRowId === id) {
      setActiveRowId(null);
      onLift(null);
    }

    const fx = getFx();
    if (fx && trigger) {
      const point = fx.at(trigger);
      fx.puff(point.x, point.y, { size: 8, n: 4, life: 0.5 });
      fx.sfx("zuza", point.x, point.y - 26, { size: 54, life: 0.55 });
    }

    setExitingRows((prev) => ({ ...prev, [id]: true }));
    // 先播收回动画，再从草稿里移除
    window.setTimeout(() => {
      updateItems((items) => items.filter((row) => row.id !== id));
      setExitingRows((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 250);
  }

  function markActive(rowId, index) {
    setActiveRowId(rowId);
    onLift(index);
  }

  function toggleRow(id) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function addRow() {
    if (!selectedGroup) return;
    if (selectedGroup.items.length >= MAX_ITEMS) {
      toast(`每个分组最多只能设置 ${MAX_ITEMS} 个选项。`);
      return;
    }
    updateItems((items) => [...items, emptyRow()]);
    window.requestAnimationFrame(() => {
      const el = listRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });

    const fx = getFx();
    const el = addRowRef.current;
    if (fx && el) {
      const point = fx.at(el);
      fx.puff(point.x, point.y, { size: 8, n: 4, vx: 0, vy: -30, life: 0.5 });
      fx.sfx("pon", point.x, point.y - 30, { size: 50, life: 0.55 });
    }
  }

  function selectGroup(id) {
    if (id === selectedId) return;
    setSelectedId(id);
    setActiveRowId(null);
    onLift(null);
  }

  function addGroup() {
    if (draftGroups.length >= MAX_GROUPS) {
      toast(`最多只能设置 ${MAX_GROUPS} 个分组。`);
      return;
    }
    groupSequence += 1;
    const id = `g-${Date.now()}-${groupSequence}`;
    setDraftGroups((prev) => [
      ...prev,
      { id, name: `分组 ${prev.length + 1}`, items: [emptyRow(), emptyRow()] },
    ]);
    setSelectedId(id);
    setActiveRowId(null);
    onLift(null);

    const fx = getFx();
    const el = addGroupRef.current;
    if (fx && el) {
      const point = fx.at(el);
      fx.ticks(point.x, point.y - 10, {
        n: 3,
        r: 4,
        len: 14,
        dir: -Math.PI / 2,
        fan: 0.5,
        life: 0.45,
      });
      fx.sfx("pon", point.x, point.y - 32, { size: 54, life: 0.6 });
    }
  }

  function updateGroupName(name) {
    setDraftGroups((prev) =>
      prev.map((group) => (group.id === selectedId ? { ...group, name } : group))
    );
  }

  function removeGroup() {
    if (!selectedGroup) return;
    if (draftGroups.length <= 1) {
      toast("至少需要保留一个分组。");
      return;
    }
    setConfirmingId(selectedGroup.id);
  }

  function confirmRemoveGroup() {
    const group = draftGroups.find((entry) => entry.id === confirmingId);
    setConfirmingId(null);
    if (!group) return;

    const chip = chipRowRef.current?.querySelector(`[data-group="${group.id}"]`);
    const fx = getFx();
    if (fx && chip) {
      const point = fx.at(chip);
      fx.puff(point.x, point.y, { size: 10, n: 5, life: 0.6 });
      fx.sfx("zuza", point.x, point.y - 30, { size: 74, life: 0.7 });
    }

    setExitingGroupId(group.id);
    const index = draftGroups.findIndex((entry) => entry.id === group.id);
    const next = draftGroups.filter((entry) => entry.id !== group.id);

    // 等分组标签收缩完再真正移除
    window.setTimeout(() => {
      setDraftGroups(next);
      setSelectedId(next[Math.min(index, next.length - 1)].id);
      setActiveRowId(null);
      setExitingGroupId(null);
      onLift(null);
    }, 280);
  }

  function resetDraft() {
    updateItems(() => DEFAULT_ITEMS.map((item) => ({ ...item, id: nextId("row") })));
    setActiveRowId(null);
    onLift(null);
    toast("已填入默认选项，保存后生效");
  }

  const save = useCallback(() => {
    const cleaned = draftGroups.map((group) => ({
      id: group.id,
      name: group.name.trim() || "未命名分组",
      items: group.items
        .map((row) => ({
          name: row.name.trim(),
          weight: row.weight,
          flavor: row.flavor.trim().slice(0, 20),
          detail: row.detail.trim().slice(0, 80),
        }))
        .filter((row) => row.name),
    }));

    if (cleaned.some((group) => group.items.length < 2)) {
      toast("每个分组至少需要两个有效选项。");
      return;
    }

    onSave({ groups: cleaned, activeGroupId: selectedId, removeWinner: draftRemove });
  }, [draftGroups, draftRemove, selectedId, onSave]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        id="config-panel"
        onInteractOutside={(event) => event.preventDefault()}
        className={`inset-x-0 bottom-0 max-h-[64dvh] rounded-t-[24px] border-t-[3px] border-ink bg-panel lg:inset-y-0 lg:left-auto lg:right-0 lg:max-h-none lg:w-[390px] lg:rounded-none lg:border-l-[3px] lg:border-t-0 lg:shadow-[-8px_0_0_var(--soft)] ${
          closing ? "config-panel-closing" : ""
        }`}
      >
        <header className="flex items-start justify-between gap-3 border-b-[3px] border-ink px-5 py-4">
          <div className="min-w-0">
            <DialogTitle>选项管理</DialogTitle>
            <DialogDescription className="mt-1">
              改动实时显示在转盘上 · {selectedGroup?.name || "当前分组"} ·{" "}
              {selectedGroup?.items.length ?? 0}/{MAX_ITEMS} 项
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="关闭选项管理"
              className="grid size-9 shrink-0 place-items-center rounded-[10px] border-[3px] border-ink bg-panel text-ink shadow-[3px_4px_0_var(--soft)] transition hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none focus-visible:outline-none"
            >
              <X className="size-4" />
            </button>
          </DialogClose>
        </header>

        <div className="border-b-2 border-line px-5 py-3">
          <div
            ref={chipRowRef}
            className="scroll-thin flex items-center gap-2 overflow-x-auto px-1 pb-2 pt-2.5"
          >
            {draftGroups.map((group, index) => {
              const active = group.id === selectedId;
              const exiting = exitingGroupId === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  data-group={group.id}
                  aria-pressed={active}
                  disabled={exiting}
                  onClick={() => selectGroup(group.id)}
                  className={cn(
                    "sk-chip sk-chip-sm shrink-0",
                    exiting ? "sk-chip-out" : "sk-chip-in"
                  )}
                  style={
                    exiting
                      ? undefined
                      : { animationDelay: `${Math.min(index, 6) * 30}ms` }
                  }
                >
                  {group.name || "未命名分组"}
                </button>
              );
            })}
            <button
              ref={addGroupRef}
              type="button"
              onClick={addGroup}
              aria-label="新建分组"
              title="新建分组"
              className="grid size-8 shrink-0 place-items-center rounded-full border-[3px] border-dashed border-ink/50 bg-panel text-ink transition hover:border-acc hover:bg-panel-soft focus-visible:outline-none"
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          <div className="mt-1 flex items-center gap-2">
            <SakugaInput
              value={selectedGroup?.name ?? ""}
              maxLength={12}
              placeholder="分组名称"
              label="分组名称"
              onChange={updateGroupName}
            />
            <button
              type="button"
              onClick={removeGroup}
              aria-label="删除当前分组"
              title="删除当前分组"
              className="sk-icon-btn shrink-0 hover:bg-acc/20"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>

        <div
          ref={listRef}
          className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4"
        >
          {(selectedGroup?.items ?? []).map((row, index) => {
            const percent = Math.round((row.weight / totalWeight) * 100);
            const openDetails = Boolean(expanded[row.id]);

            return (
              <div
                key={row.id}
                onFocusCapture={() => markActive(row.id, index)}
                onPointerDownCapture={() => markActive(row.id, index)}
                style={
                  exitingRows[row.id]
                    ? undefined
                    : { animationDelay: `${Math.min(index, 5) * 35}ms` }
                }
                className={cn(
                  "rounded-[15px] border-[3px] bg-panel p-3 transition-[border-color,box-shadow] duration-200",
                  exitingRows[row.id] ? "sk-row-out" : "sk-row-in",
                  activeRowId === row.id
                    ? "border-acc shadow-[5px_6px_0_var(--ink)]"
                    : "border-ink shadow-[4px_5px_0_var(--soft)]"
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-3 shrink-0 rounded-full border-[2.5px] border-ink"
                    style={{ backgroundColor: colors[index % colors.length] }}
                  />
                  <div className="min-w-0 flex-1">
                    <SakugaInput
                      value={row.name}
                      maxLength={12}
                      placeholder="选项名，例如：火锅"
                      label={row.name || "选项名"}
                      onChange={(name) => updateRow(row.id, { name })}
                      onFocus={() => markActive(row.id, index)}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`删除${row.name.trim() || "该选项"}`}
                    onClick={(event) => removeRow(row.id, event.currentTarget)}
                    className="grid size-9 shrink-0 place-items-center rounded-[10px] border-[3px] border-ink bg-panel text-ink transition hover:bg-acc/20 active:translate-y-0.5 focus-visible:outline-none"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="shrink-0 text-[11px] font-bold tracking-[0.16em] text-muted">
                    权重
                  </span>
                  <div className="min-w-0 flex-1">
                    <SakugaSlider
                      value={row.weight}
                      min={MIN_WEIGHT}
                      max={MAX_WEIGHT}
                      step={0.1}
                      label={`${row.name || "该选项"}的权重`}
                      onFocus={() => markActive(row.id, index)}
                      onChange={(value) => {
                        markActive(row.id, index);
                        updateRow(row.id, { weight: Number(value.toFixed(1)) });
                      }}
                    />
                  </div>
                  <span className="shrink-0 rounded-full border-[2.5px] border-ink bg-panel-soft px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-ink">
                    {percent}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleRow(row.id)}
                  aria-expanded={openDetails}
                  className="mt-1 flex w-full items-center justify-between rounded-lg py-1 text-[11px] font-bold text-muted transition hover:text-ink focus-visible:outline-none"
                >
                  <span>口味 / 详情（可选）</span>
                  <ChevronDown
                    className={cn("size-3.5 transition-transform", openDetails && "rotate-180")}
                  />
                </button>

                {openDetails ? (
                  <div className="mt-2 grid gap-2">
                    <SakugaInput
                      value={row.flavor}
                      maxLength={20}
                      placeholder="口味，如：麻辣 / 清淡"
                      label="口味"
                      onChange={(flavor) => updateRow(row.id, { flavor })}
                      onFocus={() => markActive(row.id, index)}
                    />
                    <SakugaInput
                      value={row.detail}
                      maxLength={80}
                      placeholder="详情，如：人均 60 元"
                      label="详情"
                      onChange={(detail) => updateRow(row.id, { detail })}
                      onFocus={() => markActive(row.id, index)}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}

          <button
            ref={addRowRef}
            type="button"
            onClick={addRow}
            disabled={(selectedGroup?.items.length ?? 0) >= MAX_ITEMS}
            className="flex h-12 w-full items-center justify-center gap-1.5 rounded-[15px] border-[3px] border-dashed border-ink/40 bg-panel text-sm font-extrabold text-muted transition hover:border-acc hover:bg-panel-soft hover:text-ink focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="size-4" />
            添加一项
          </button>
        </div>

        <footer className="space-y-3 border-t-[3px] border-ink px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="remove-winner" className="cursor-pointer text-sm font-bold text-ink">
              转中后从转盘移除
            </label>
            <SakugaToggle
              checked={draftRemove}
              onChange={setDraftRemove}
              label="转中后从转盘移除"
              style={{ zoom: 0.72 }}
            />
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" className="px-2.5 text-xs" onClick={resetDraft}>
              恢复默认
            </Button>
            <div className="ml-auto flex gap-2">
              <sakuga-button variant="secondary" onClick={() => onOpenChange(false)}>
                取消
              </sakuga-button>
              <sakuga-button
                disabled={
                  Boolean(exitingGroupId) || Object.keys(exitingRows).length > 0 || undefined
                }
                onClick={save}
              >
                保存
              </sakuga-button>
            </div>
          </div>
        </footer>
      </SheetContent>

      <ConfirmDialog
        open={Boolean(confirmingGroup)}
        title="删除分组？"
        description={
          confirmingGroup
            ? `「${confirmingGroup.name || "未命名分组"}」和它下面的所有选项都会被删除，无法恢复。`
            : ""
        }
        confirmText="删除"
        danger
        onConfirm={confirmRemoveGroup}
        onCancel={() => setConfirmingId(null)}
      />
    </Dialog>
  );
}