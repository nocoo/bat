import { LayerCard } from "@nocoo/basalt";
import { HardDrive } from "@nocoo/basalt/icons";
import { useMemo } from "react";

import { chart, chartMuted } from "../../lib/palette";
import { formatBytes, transformDiskData } from "../../lib/transforms";
import { DonutChart } from "./donut-chart";

export function DiskBars({ diskJson }: { diskJson: string | null | undefined }) {
	const disks = useMemo(() => transformDiskData(diskJson), [diskJson]);

	if (disks.length === 0) {
		return (
			<LayerCard>
				<LayerCard.Body>
					<div className="flex h-32 items-center justify-center text-basalt-sm text-basalt-muted-foreground">
						No disk data
					</div>
				</LayerCard.Body>
			</LayerCard>
		);
	}

	return (
		<LayerCard>
			<LayerCard.Header>
				<h2 className="flex items-center gap-2">
					<HardDrive className="h-4 w-4" />
					Disk Usage
				</h2>
			</LayerCard.Header>
			<LayerCard.Body>
				<div className="flex flex-wrap justify-center gap-x-3 gap-y-3">
					{disks.map((disk) => {
						// Chart palette hues carry the severity: primary → warning → destructive.
						const usedColor =
							disk.used_pct > 90 ? chart.red : disk.used_pct > 80 ? chart.orange : chart.sky;
						const usedBytes =
							disk.total_bytes > 0
								? Math.max(disk.total_bytes - disk.avail_bytes, 0)
								: disk.used_pct;
						const freeBytes = disk.total_bytes > 0 ? disk.avail_bytes : 100 - disk.used_pct;
						const primaryMount = disk.mounts[0] ?? disk.key;
						return (
							<div
								key={disk.key}
								data-testid="disk-donut"
								data-disk-device={disk.device ?? ""}
								className="flex w-24 min-w-0 flex-col items-center text-center"
							>
								<DonutChart
									ariaLabel={`${primaryMount} disk usage`}
									className="h-24 w-24"
									data={[
										{ name: "Used", value: usedBytes },
										{ name: "Free", value: freeBytes },
									]}
									series={[
										{ key: "Used", label: "Used", color: usedColor },
										{ key: "Free", label: "Free", color: chartMuted },
									]}
									valueFormatter={(value) =>
										disk.total_bytes > 0 ? formatBytes(value) : `${value.toFixed(1)}%`
									}
									accessibilityLayer={false}
								/>
								<p className="mt-1 text-basalt-xs font-medium tabular-nums">
									{disk.used_pct.toFixed(1)}% used
								</p>
								<p className="text-basalt-xs tabular-nums text-basalt-muted-foreground">
									{formatBytes(disk.avail_bytes)} free
								</p>
								{disk.device ? (
									<p className="truncate font-mono text-basalt-xs text-basalt-muted-foreground">
										{disk.device}
									</p>
								) : null}
								<div className="space-y-0 text-basalt-xs">
									{disk.mounts.map((mount) => (
										<p
											key={mount}
											className="truncate font-mono text-basalt-muted-foreground"
											title={mount}
										>
											{mount}
										</p>
									))}
								</div>
							</div>
						);
					})}
				</div>
			</LayerCard.Body>
		</LayerCard>
	);
}
