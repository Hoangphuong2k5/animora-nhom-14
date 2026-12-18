import type {
  ExpertAppointment,
  ExpertAppointmentStatus,
} from "@/types/expert.type";

function resolveMergedClusterStatus(
  cluster: ExpertAppointment[]
): ExpertAppointmentStatus {
  const statuses = cluster.map((item) => item.status);
  if (statuses.every((st) => st === "cancelled")) return "cancelled";
  if (statuses.every((st) => st === "completed")) return "completed";
  if (statuses.every((st) => st === "pending")) return "pending";

  const hasInProgress = statuses.some((st) => st === "in_progress");
  const hasCompleted = statuses.some((st) => st === "completed");
  const hasWaiting = statuses.some(
    (st) => st === "upcoming" || st === "pending"
  );

  // If any service in the cluster is running or partially completed, treat the cluster as in_progress
  if (hasInProgress || (hasCompleted && hasWaiting)) {
    return "in_progress";
  }

  return "upcoming";
}

function buildClusterSummary(cluster: ExpertAppointment[]): ExpertAppointment {
  if (cluster.length === 1) {
    const single = cluster[0];
    return single.appointmentItemId
      ? {
          ...single,
          mergedAppointmentItemIds: single.mergedAppointmentItemIds ?? [
            single.appointmentItemId,
          ],
        }
      : single;
  }

  const first = cluster[0];
  const last = cluster[cluster.length - 1];
  const mergedIds = cluster
    .map((item) => Number(item.appointmentItemId ?? 0))
    .filter((id) => Number.isInteger(id) && id > 0);

  const serviceNames: string[] = [];
  for (const item of cluster) {
    const label = item.serviceName?.trim();
    if (label && !serviceNames.includes(label)) {
      serviceNames.push(label);
    }
  }

  const totalLineAmount = cluster.reduce(
    (sum, item) => sum + Number(item.lineFinalAmount ?? 0),
    0
  );
  const totalBasePrice = cluster.reduce(
    (sum, item) => sum + Number(item.basePrice ?? 0),
    0
  );
  const totalSurcharge = cluster.reduce(
    (sum, item) => sum + Number(item.preferredStaffSurcharge ?? 0),
    0
  );
  const hasAdjusted = cluster.some((item) => item.adjustedPrice !== undefined);

  const startedAt = cluster.find((item) => item.startedAt)?.startedAt;
  const completedAt = cluster.every((item) => item.completedAt)
    ? last.completedAt
    : undefined;
  const completionNote =
    cluster
      .map((item) => item.completionNote?.trim())
      .filter(Boolean)
      .join(" | ") || undefined;

  return {
    ...first,
    serviceName: serviceNames.join(" + ") || first.serviceName,
    startAt: first.startAt,
    endTime: last.endTime ?? first.endTime,
    status: resolveMergedClusterStatus(cluster),
    isPreferredStaff: cluster.some((item) => Boolean(item.isPreferredStaff)),
    basePrice: totalBasePrice > 0 ? totalBasePrice : first.basePrice,
    preferredStaffSurcharge:
      totalSurcharge > 0 ? totalSurcharge : first.preferredStaffSurcharge,
    lineFinalAmount: totalLineAmount > 0 ? totalLineAmount : first.lineFinalAmount,
    adjustedPrice:
      hasAdjusted && totalLineAmount > 0 ? totalLineAmount : undefined,
    startedAt,
    completedAt,
    completionNote,
    mergedAppointmentItemIds: mergedIds.length > 0 ? mergedIds : undefined,
  };
}

/**
 * Merges consecutive appointment items within the same booking that are assigned to
 * the same staff member, while preserving split rows when another staff member's
 * service sits between them in `bookingItems`.
 */
export function mergeConsecutiveSameStaffAppointments(
  rows: ExpertAppointment[]
): ExpertAppointment[] {
  if (!Array.isArray(rows) || rows.length <= 1) {
    return rows.map((row) =>
      row.appointmentItemId
        ? {
            ...row,
            mergedAppointmentItemIds: row.mergedAppointmentItemIds ?? [
              row.appointmentItemId,
            ],
          }
        : row
    );
  }

  // Group indices by appointmentId so we keep overall list ordering stable
  const byAppointmentId = new Map<number, ExpertAppointment[]>();
  const standaloneRows: Array<{ index: number; row: ExpertAppointment }> = [];
  const firstSeenOrder: Array<{ index: number; appointmentId: number }> = [];

  rows.forEach((row, index) => {
    const aptId = Number(row.appointmentId ?? 0);
    const itemId = Number(row.appointmentItemId ?? 0);
    if (
      !Number.isInteger(aptId) ||
      aptId <= 0 ||
      !Number.isInteger(itemId) ||
      itemId <= 0 ||
      row.status === "cancelled"
    ) {
      standaloneRows.push({
        index,
        row:
          Number.isInteger(itemId) && itemId > 0
            ? {
                ...row,
                mergedAppointmentItemIds: row.mergedAppointmentItemIds ?? [itemId],
              }
            : row,
      });
      return;
    }

    const existing = byAppointmentId.get(aptId);
    if (!existing) {
      byAppointmentId.set(aptId, [row]);
      firstSeenOrder.push({ index, appointmentId: aptId });
    } else {
      existing.push(row);
    }
  });

  const orderedEntries: Array<{ index: number; row: ExpertAppointment }> = [
    ...standaloneRows,
  ];

  for (const { index, appointmentId } of firstSeenOrder) {
    const group = byAppointmentId.get(appointmentId) ?? [];
    if (group.length <= 1) {
      if (group[0]) {
        orderedEntries.push({
          index,
          row: buildClusterSummary([group[0]]),
        });
      }
      continue;
    }

    const refBookingItems = (group[0].bookingItems || [])
      .filter(
        (bi) => String(bi.itemStatus || "").toUpperCase() !== "CANCELLED"
      )
      .slice()
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder);

    const positionMap = new Map<number, number>();
    refBookingItems.forEach((bi, pos) => {
      positionMap.set(Number(bi.appointmentItemId), pos);
    });

    const sortedGroup = group.slice().sort((a, b) => {
      const posA = positionMap.get(Number(a.appointmentItemId ?? 0));
      const posB = positionMap.get(Number(b.appointmentItemId ?? 0));
      if (posA !== undefined && posB !== undefined) return posA - posB;
      return Number(a.appointmentItemId ?? 0) - Number(b.appointmentItemId ?? 0);
    });

    const clusters: ExpertAppointment[][] = [];
    for (const row of sortedGroup) {
      const prevCluster = clusters[clusters.length - 1];
      if (!prevCluster) {
        clusters.push([row]);
        continue;
      }

      const prevRow = prevCluster[prevCluster.length - 1];
      const prevPos = positionMap.get(Number(prevRow.appointmentItemId ?? 0));
      const currPos = positionMap.get(Number(row.appointmentItemId ?? 0));

      // Merge when consecutive in active booking items (or when bookingItems map is unavailable)
      const isConsecutive =
        positionMap.size === 0 ||
        (prevPos !== undefined && currPos !== undefined && currPos === prevPos + 1);

      if (isConsecutive) {
        prevCluster.push(row);
      } else {
        clusters.push([row]);
      }
    }

    clusters.forEach((cluster, clusterIdx) => {
      const merged = buildClusterSummary(cluster);
      // Ensure distinct React keys if a booking ever has 2 non-consecutive clusters for the same staff
      const distinctId =
        clusters.length > 1 && merged.id === String(appointmentId)
          ? `${appointmentId}-${merged.appointmentItemId ?? clusterIdx}`
          : merged.id;
      orderedEntries.push({
        index: index + clusterIdx * 0.001,
        row: { ...merged, id: distinctId },
      });
    });
  }

  orderedEntries.sort((a, b) => a.index - b.index);
  return orderedEntries.map((entry) => entry.row);
}
