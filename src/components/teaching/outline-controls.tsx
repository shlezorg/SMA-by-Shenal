import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "./confirm-button";

type FormAction = (form: FormData) => Promise<void>;

/** Up/down buttons. Each is a real form that reorders on the server. */
export function MoveButtons({
  id,
  back,
  action,
  label,
  isFirst,
  isLast,
}: {
  id: string;
  back: string;
  action: FormAction;
  label: string;
  isFirst: boolean;
  isLast: boolean;
}) {
  return (
    <div className="flex">
      {(["up", "down"] as const).map((direction) => (
        <form key={direction} action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="direction" value={direction} />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            className="size-8"
            disabled={direction === "up" ? isFirst : isLast}
            aria-label={`Move ${label} ${direction}`}
          >
            {direction === "up" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
          </Button>
        </form>
      ))}
    </div>
  );
}

/** Rename in place, folded away until needed. Works without JavaScript. */
export function RenameForm({ id, back, action, title, label }: { id: string; back: string; action: FormAction; title: string; label: string }) {
  return (
    <details className="relative">
      <summary
        className="flex size-8 cursor-pointer list-none items-center justify-center rounded-[var(--radius-control)] text-ink-600 hover:bg-ink-100 [&::-webkit-details-marker]:hidden"
        aria-label={`Rename ${label}`}
        title={`Rename ${label}`}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </summary>
      <form action={action} className="absolute z-10 mt-1 flex w-[min(28rem,80vw)] gap-2 rounded-[var(--radius-card)] border border-ink-200 bg-white p-3 shadow-lg">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="back" value={back} />
        <Input name="title" defaultValue={title} required minLength={2} maxLength={160} aria-label={`New name for ${label}`} className="h-9" />
        <Button type="submit" size="sm">
          Save
        </Button>
      </form>
    </details>
  );
}

export function DeleteForm({ id, back, action, label, message, extra }: { id: string; back: string; action: FormAction; label: string; message: string; extra?: Record<string, string> }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <ConfirmButton message={message} variant="ghost" size="icon" className="size-8 text-danger-700 hover:bg-danger-50 hover:text-danger-700" aria-label={`Delete ${label}`}>
        <Trash2 className="size-4" aria-hidden="true" />
      </ConfirmButton>
    </form>
  );
}

/** One-line "add" form: a title box and a button. */
export function AddForm({
  action,
  back,
  hidden,
  placeholder,
  button,
  label,
}: {
  action: FormAction;
  back: string;
  hidden: Record<string, string>;
  placeholder: string;
  button: string;
  label: string;
}) {
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input type="hidden" name="back" value={back} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Input name="title" required minLength={2} maxLength={160} placeholder={placeholder} aria-label={label} className="h-9 max-w-sm flex-1" />
      <Button type="submit" size="sm" variant="secondary">
        {button}
      </Button>
    </form>
  );
}
