import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  uncertain,
  type Milestone,
  type MilestoneDraft,
  type Saved,
} from "../lib/projects";

function fields(m?: Milestone): MilestoneDraft {
  return {
    name: m?.name ?? "",
    description: m?.description ?? "",
    due: m?.due?.slice(0, 10) ?? null,
    closed: !!m?.closed,
  };
}

export function MilestoneManager({
  milestones,
  project,
  connected,
  close,
  save,
}: {
  milestones: Milestone[];
  project?: Saved;
  connected: boolean;
  close: () => void;
  save: (old: Milestone | null, draft: MilestoneDraft) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [old, select] = useState<Milestone | null>(null);
  const [draft, update] = useState(fields());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [check, setCheck] = useState(false);
  const readOnly = !connected || old?.inherited;
  const dirty =
    JSON.stringify(fields(old ?? undefined)) !== JSON.stringify(draft);
  const action = !old
    ? "Create milestone"
    : draft.closed !== !!old.closed
      ? draft.closed
        ? "Close milestone"
        : "Reopen milestone"
      : "Save changes";
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit() {
    if (readOnly || check || busy || !draft.name.trim() || !dirty) return;
    setBusy(true);
    setError("");
    try {
      await save(old, { ...draft, name: draft.name.trim() });
    } catch (e) {
      setCheck(uncertain(e));
      setError(
        typeof e === "string"
          ? e
          : "Could not confirm this change. Refresh before trying again.",
      );
      setBusy(false);
    }
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="connection editor"
      aria-labelledby="manage-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header id="manage-title">Manage milestones</header>
      <p className="wrap-anywhere">
        {project
          ? `${project.host}/${project.name}`
          : "Changes stay in this sample session."}
      </p>
      <label>
        Choose milestone
        <select
          disabled={busy || dirty}
          value={old?.id ?? old?.name ?? ""}
          onChange={(e) => {
            const item = milestones.find(
              (m) => String(m.id ?? m.name) === e.target.value,
            );
            select(item ?? null);
            update(fields(item));
            setError("");
          }}
        >
          <option value="">New milestone</option>
          {milestones.map((m) => (
            <option key={m.id ?? m.name} value={m.id ?? m.name}>
              {m.name}
              {m.closed ? " (closed)" : ""}
              {m.inherited ? " · inherited" : ""}
            </option>
          ))}
        </select>
      </label>
      {readOnly && (
        <p>
          {old?.inherited
            ? "Inherited milestones are read-only."
            : "Reconnect to manage milestones."}
        </p>
      )}
      <fieldset disabled={busy || readOnly}>
        <label>
          Title
          <input
            required
            value={draft.name}
            onChange={(e) => update({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          Description
          <textarea
            rows={5}
            value={draft.description}
            onChange={(e) => update({ ...draft, description: e.target.value })}
          />
        </label>
        <label>
          Due date
          <input
            type="date"
            value={draft.due ?? ""}
            onChange={(e) => update({ ...draft, due: e.target.value || null })}
          />
        </label>
        {old && (
          <label>
            <input
              type="checkbox"
              checked={draft.closed}
              onChange={(e) => update({ ...draft, closed: e.target.checked })}
            />{" "}
            Closed
          </label>
        )}
      </fieldset>
      {old && draft.closed !== !!old.closed && (
        <p>Issues keep their current state and assignment.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy} onClick={close}>
          Cancel
        </button>
        {!readOnly && (
          <button
            className="primary"
            disabled={busy || check || !dirty || !draft.name.trim()}
            onClick={submit}
          >
            {busy ? "Saving…" : action}
          </button>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
