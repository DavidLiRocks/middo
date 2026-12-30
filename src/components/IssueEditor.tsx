import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  uncertain,
  type Issue,
  type IssueDetails,
  type Milestone,
  type Saved,
} from "../lib/projects";

function values(text: string) {
  return [
    ...new Set(
      text
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

export function IssueEditor({
  issue,
  project,
  milestones,
  cancel,
  save,
}: {
  issue?: Issue;
  milestones: Milestone[];
  project?: Saved;
  cancel: () => void;
  save: (details: IssueDetails, milestone?: Milestone) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(issue?.title ?? "");
  const [body, setBody] = useState(issue?.body ?? "");
  const [target, setTarget] = useState("");
  const milestone = milestones.find((m) => String(m.id ?? m.name) === target);
  const [check, setCheck] = useState(false);
  const [labels, setLabels] = useState(
    issue?.labels.map((l) => l.name).join("\n") ?? "",
  );
  const [assignees, setAssignees] = useState(
    issue?.assignees?.join("\n") ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty =
    !issue ||
    title !== issue.title ||
    body !== issue.body ||
    labels !== issue.labels.map((l) => l.name).join("\n") ||
    assignees !== (issue.assignees ?? []).join("\n");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const disabled =
    busy || check || !title.trim() || !dirty || (!!target && !milestone);
  async function submit() {
    if (disabled) return;
    setBusy(true);
    setError("");
    try {
      await save(
        {
          title: title === issue?.title ? title : title.trim(),
          body,
          labels: values(labels),
          assignees: values(assignees).map((s) => s.replace(/^@/, "")),
        },
        milestone,
      );
    } catch (e) {
      if (!issue && uncertain(e)) setCheck(true);
      setError(
        typeof e === "string"
          ? e
          : "Could not confirm the change. Refresh before trying again.",
      );
      setBusy(false);
    }
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="connection editor"
      aria-labelledby="editor-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) cancel();
      }}
    >
      <header id="editor-title">
        {issue ? `Edit issue #${issue.number}` : "New issue"}
      </header>
      <p className="wrap-anywhere">
        {project
          ? `Save to ${project.host}/${project.name}`
          : "Changes stay in this sample session."}
      </p>
      <fieldset disabled={busy}>
        <label>
          Title
          <input
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Description
          <textarea
            rows={10}
            placeholder="Write Markdown…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label>
            Labels
            <textarea
              rows={3}
              placeholder="One label per line"
              value={labels}
              onChange={(e) => setLabels(e.target.value)}
            />
          </label>
          <label>
            Assignees
            <textarea
              rows={3}
              placeholder="One username per line"
              value={assignees}
              onChange={(e) => setAssignees(e.target.value)}
            />
          </label>
        </div>
        {!issue && (
          <label>
            Milestone
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">No Milestone</option>
              {target && !milestone && (
                <option value={target} disabled>
                  Milestone no longer available
                </option>
              )}
              {milestones.map((m) => (
                <option key={m.id ?? m.name} value={m.id ?? m.name}>
                  {m.name}
                  {m.closed ? " (closed)" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button className="primary" disabled={disabled} onClick={submit}>
          {busy ? "Saving…" : issue ? "Save changes" : "Create issue"}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
