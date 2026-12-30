import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { providerOf, type Issue, type Saved } from "../lib/projects";
import { Status } from "./Reader";

export type MoveChoice = { issue: Issue; destination?: string };

export function MilestoneDrag({
  list,
  dragging,
  setDragging,
  drop,
  children,
}: {
  list: RefObject<HTMLDivElement | null>;
  dragging?: Issue;
  setDragging: (issue?: Issue) => void;
  drop: (issue: Issue, destination: string) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const source = useRef<Issue | undefined>(undefined);
  const released = useRef<string | undefined>(undefined);
  useEffect(() => {
    // WebKit can deliver pointerup before the last drag-over render. Hit-test
    // the release itself, including clipping after the list auto-scrolls.
    function release(e: PointerEvent) {
      const container = list.current;
      if (!source.current || !container || !e.isPrimary) return;
      const contains = (node: Element) => {
        const { left, right, top, bottom } = node.getBoundingClientRect();
        return (
          e.clientX >= left &&
          e.clientX < right &&
          e.clientY >= top &&
          e.clientY < bottom
        );
      };
      if (contains(container)) {
        released.current = [
          ...container.querySelectorAll<HTMLElement>("[data-destination]"),
        ].find(contains)?.dataset.destination;
      }
    }
    window.addEventListener("pointerup", release, true);
    return () => window.removeEventListener("pointerup", release, true);
  }, [list]);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={(args) => {
        const rect = list.current?.getBoundingClientRect();
        const point = args.pointerCoordinates;
        if (!rect || !point || point.y < rect.top || point.y > rect.bottom)
          return [];
        return pointerWithin(args);
      }}
      onDragStart={({ active }) => {
        source.current = active.data.current?.issue;
        released.current = undefined;
        setDragging(source.current);
      }}
      onDragCancel={() => {
        source.current = undefined;
        setDragging();
      }}
      onDragEnd={() => {
        const issue = source.current;
        source.current = undefined;
        setDragging();
        if (issue && released.current) drop(issue, released.current);
      }}
    >
      <div className="scroll" ref={list}>
        {children}
      </div>
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div className="issueGhost truncate">
              #{dragging.number} · {dragging.title}
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

export function DropGroup({
  id,
  disabled,
  children,
}: {
  id: string;
  disabled: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      data-destination={disabled ? undefined : id}
      className={isOver && !disabled ? "dropTarget" : undefined}
    >
      {children}
    </div>
  );
}

export function DraggableIssue({
  issue: i,
  selected,
  enabled,
  onClick,
}: {
  issue: Issue;
  selected: boolean;
  enabled: boolean;
  onClick: () => void;
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: i.id ?? i.number,
    data: { issue: i },
    disabled: !enabled,
  });
  return (
    <button
      className="issue"
      ref={setNodeRef}
      {...listeners}
      title={enabled ? "Drag to a milestone or press M" : undefined}
      data-number={i.number}
      data-dragging={isDragging || undefined}
      aria-current={selected}
      onClick={onClick}
    >
      <Status closed={i.closed} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2">{i.title}</span>
        <small>
          #{i.number}
          {i.labels.length > 0 && (
            <>
              <i />
              <span className="truncate">
                {i.labels.map((l) => l.name).join(", ")}
              </span>
            </>
          )}
          <time className="ml-auto">
            {new Date(i.updated).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })}
          </time>
        </small>
      </span>
      {i.unread && <em aria-label="Unread" />}
    </button>
  );
}

export function MoveDialog({
  choice,
  groups,
  project,
  cancel,
  move,
}: {
  choice: MoveChoice;
  groups: { id: string; name: string; items: Issue[] }[];
  project?: Saved;
  cancel: () => void;
  move: (issue: Issue, destination: string) => Promise<void>;
}) {
  const { issue } = choice;
  const [destination, choose] = useState(choice.destination ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const targets = groups.filter(
    (g) => !g.items.some((i) => i.number === issue.number),
  );
  const valid = targets.some((g) => g.id === destination);
  async function submit() {
    if (!valid || busy || error) return;
    setBusy(true);
    try {
      await move(issue, destination);
    } catch (e) {
      setError(
        typeof e === "string"
          ? e
          : "Move could not be confirmed. Refresh the project.",
      );
      setBusy(false);
    }
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="connection moveDialog"
      aria-labelledby="move-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) cancel();
      }}
    >
      <header id="move-title">Move issue #{issue.number}</header>
      <p className="wrap-anywhere">
        <strong>{issue.title}</strong>
        <br />
        From {issue.milestone ?? "No Milestone"}
      </p>
      <label>
        Destination milestone
        <select
          value={destination}
          disabled={busy || !!error}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="" disabled>
            Choose a milestone
          </option>
          {targets.map((g) => (
            <option value={g.id} key={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <p className="wrap-anywhere">
        {project
          ? `This updates ${project.name} on ${providerOf(project.host)} (${project.host}).`
          : "This changes the sample only for this session."}
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy} onClick={cancel}>
          {error ? "Close" : "Cancel"}
        </button>
        {!error && (
          <button
            className="primary"
            disabled={!valid || busy}
            onClick={submit}
          >
            {busy ? "Moving…" : "Move issue"}
          </button>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
