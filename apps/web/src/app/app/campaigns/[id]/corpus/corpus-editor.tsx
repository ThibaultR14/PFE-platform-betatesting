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
import { restrictToVerticalAxis, restrictToParentElement } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { t } from "@microbeta/i18n";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import type { CorpusMicroTest } from "@/server/microtests";
import { reorderMicroTestsAction } from "./actions";
import { MicroTestCard } from "./microtest-card";

/**
 * Liste des micro-tests, réordonnable à la souris, au doigt et au clavier.
 * L'ordre affiché change tout de suite ; s'il est refusé par le serveur, la page est rechargée.
 */
export function CorpusEditor({
  campaignId,
  microTests,
}: {
  campaignId: string;
  microTests: CorpusMicroTest[];
}) {
  const router = useRouter();
  // Identifiant stable entre serveur et navigateur pour les attributs ARIA de dnd-kit
  // (sinon son compteur global diffère et React signale une erreur d'hydratation).
  const dndId = useId();
  const [, startTransition] = useTransition();
  // Ordre local, remis à jour quand le serveur renvoie une autre liste (ajout, suppression…).
  const serverOrder = microTests.map((mt) => mt.id).join(",");
  const [order, setOrder] = useState({ key: serverOrder, ids: microTests.map((mt) => mt.id) });
  const ids = order.key === serverOrder ? order.ids : microTests.map((mt) => mt.id);
  const byId = new Map(microTests.map((mt) => [mt.id, mt]));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const title = (id: UniqueIdentifier) => byId.get(String(id))?.title ?? "";
  const place = (id: UniqueIdentifier | undefined) => ({
    position: id === undefined ? 0 : ids.indexOf(String(id)) + 1,
    total: ids.length,
  });
  // dnd-kit signale aussi, dès la prise, le survol de sa propre place : on ne l'annonce pas
  // (le lecteur d'écran garderait « déplacé » au lieu de « saisi »), tant que rien n'a bougé.
  const moved = useRef(false);
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      moved.current = false;
      return t("web.corpus.dnd.start", { title: title(active.id), ...place(active.id) });
    },
    onDragOver: ({ active, over }) => {
      if (!over || (!moved.current && over.id === active.id)) return undefined;
      moved.current = true;
      return t("web.corpus.dnd.over", { title: title(active.id), ...place(over.id) });
    },
    onDragEnd: ({ active, over }) =>
      t("web.corpus.dnd.end", { title: title(active.id), ...place(over?.id ?? active.id) }),
    onDragCancel: ({ active }) =>
      t("web.corpus.dnd.cancel", { title: title(active.id), ...place(active.id) }),
  };

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setOrder({ key: serverOrder, ids: next });
    startTransition(async () => {
      const ok = await reorderMicroTestsAction(campaignId, next);
      if (!ok) {
        toast.error(t("web.corpus.toasts.reorderFailed"));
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
        screenReaderInstructions: { draggable: t("web.corpus.dnd.instructions") },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col gap-3" data-testid="corpus-list">
          {ids.map((id, index) => {
            const microTest = byId.get(id);
            return microTest ? (
              <MicroTestCard key={id} campaignId={campaignId} microTest={microTest} index={index} />
            ) : null;
          })}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
