"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { t } from "@microbeta/i18n";
import { GripVerticalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/*
 * Liste réordonnable (corpus, questions) : souris, tactile et clavier (poignée, Espace, flèches,
 * Espace), avec des annonces en français pour les lecteurs d'écran. L'ordre affiché change tout
 * de suite ; si le serveur le refuse, notification et rechargement de la page.
 */

interface SortableListProps<T extends { id: string }> {
  items: T[];
  /** Nom de l'élément dans les annonces et sur la poignée. */
  label: (item: T) => string;
  /** Libellé de la poignée, ex. « Déplacer « Inscription » ». */
  handleLabel: (item: T) => string;
  /** Enregistre le nouvel ordre ; `false` si le serveur le refuse. */
  onReorder: (orderedIds: string[]) => Promise<boolean>;
  /** Message affiché si le nouvel ordre est refusé. */
  reorderFailedMessage: string;
  renderItem: (item: T, index: number) => ReactNode;
  listTestId?: string;
  itemTestId?: string;
}

function SortableItem({
  id,
  handleLabel,
  testId,
  children,
}: {
  id: string;
  handleLabel: string;
  testId?: string;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={testId}
      className={cn(
        "flex items-start gap-3 rounded-lg border bg-card p-4 shadow-sm",
        isDragging && "relative z-10 shadow-md ring-2 ring-primary/40",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={handleLabel}
        className="mt-0.5 cursor-grab touch-none rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon aria-hidden className="size-4" />
      </button>
      <div className="flex min-w-0 flex-1 items-start gap-3">{children}</div>
    </li>
  );
}

export function SortableList<T extends { id: string }>({
  items,
  label,
  handleLabel,
  onReorder,
  reorderFailedMessage,
  renderItem,
  listTestId,
  itemTestId,
}: SortableListProps<T>) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Identifiant stable entre serveur et navigateur pour les attributs ARIA de dnd-kit
  // (sinon son compteur global diffère et React signale une erreur d'hydratation).
  const dndId = useId();

  // Ordre local, remis à jour quand le serveur renvoie une autre liste (ajout, suppression…).
  const serverOrder = items.map((item) => item.id).join(",");
  const [order, setOrder] = useState({ key: serverOrder, ids: items.map((item) => item.id) });
  const ids = order.key === serverOrder ? order.ids : items.map((item) => item.id);
  const byId = new Map(items.map((item) => [item.id, item]));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const title = (id: UniqueIdentifier) => {
    const item = byId.get(String(id));
    return item ? label(item) : "";
  };
  const place = (id: UniqueIdentifier) => ({
    position: ids.indexOf(String(id)) + 1,
    total: ids.length,
  });

  // dnd-kit signale aussi, dès la prise, le survol de sa propre place : on ne l'annonce pas
  // (le lecteur d'écran garderait « déplacé » au lieu de « saisi »), tant que rien n'a bougé.
  const moved = useRef(false);
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      moved.current = false;
      return t("web.ui.dnd.start", { title: title(active.id), ...place(active.id) });
    },
    onDragOver: ({ active, over }) => {
      if (!over || (!moved.current && over.id === active.id)) return undefined;
      moved.current = true;
      return t("web.ui.dnd.over", { title: title(active.id), ...place(over.id) });
    },
    onDragEnd: ({ active, over }) =>
      t("web.ui.dnd.end", { title: title(active.id), ...place(over?.id ?? active.id) }),
    onDragCancel: ({ active }) =>
      t("web.ui.dnd.cancel", { title: title(active.id), ...place(active.id) }),
  };

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setOrder({ key: serverOrder, ids: next });
    startTransition(async () => {
      if (!(await onReorder(next))) {
        toast.error(reorderFailedMessage);
        router.refresh();
      }
    });
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t("web.ui.dnd.instructions") },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col gap-3" data-testid={listTestId}>
          {ids.map((id, index) => {
            const item = byId.get(id);
            return item ? (
              <SortableItem key={id} id={id} handleLabel={handleLabel(item)} testId={itemTestId}>
                {renderItem(item, index)}
              </SortableItem>
            ) : null;
          })}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
