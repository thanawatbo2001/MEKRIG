import type { Part } from "./model";
import { detachChild } from "./motion";

// Work from the pre-delete scene so a surviving child keeps its world pose
// even if several ancestors are removed in the same edit.
export function withoutParts(parts: Part[], removed: ReadonlySet<number>) {
  const gone = (id?: number) => id !== undefined && removed.has(id);
  return parts
    .filter((p) => !gone(p.id))
    .map((part) => {
      const p = gone(part.parent)
        ? { ...detachChild(parts, part), batch: undefined }
        : { ...part };
      if (p.mates)
        p.mates = p.mates.filter(
          (m) => !gone(m.b.id) && !gone(m.c?.id) && !gone(m.d?.id),
        );
      if (p.rig && gone(p.rig.robot)) delete p.rig;
      if (p.feed && gone(p.feed.rail)) p.feed = { ...p.feed, rail: 0 };
      // Keep safety interlocks enabled and explicitly missing until reconfigured.
      if (p.rules)
        p.rules = p.rules.map((r) =>
          gone(r.source) ? { ...r, source: 0 } : r,
        );
      if (p.motion) {
        const m = { ...p.motion };
        if (gone(m.target)) delete m.target;
        if (gone(m.reject)) delete m.reject;
        if (m.actions)
          m.actions = m.actions.map((a) => {
            const next = { ...a };
            if (gone(a.item)) delete next.item;
            if (gone(a.table)) {
              delete next.table;
              delete next.station;
              delete next.fixedStation;
            }
            if (a.trigger && gone(a.trigger.belt))
              next.trigger = { ...a.trigger, belt: 0 };
            return next;
          });
        p.motion = m;
      }
      return p;
    });
}
