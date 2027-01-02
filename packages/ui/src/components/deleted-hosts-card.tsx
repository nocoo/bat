import type { DeletedHostItem } from "@bat/shared";
import { Button } from "@nocoo/basalt";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@nocoo/basalt/components/alert-dialog";
import { LayerCard } from "@nocoo/basalt/components/layer-card";
import { RotateCcw } from "@nocoo/basalt/icons";
import { useState } from "react";

import { useRegisterHost } from "@/hooks";
import { formatLastSeen } from "@/lib/host-card-format";

export function DeletedHostsCard({ deletedHosts }: { deletedHosts: DeletedHostItem[] }) {
	const [target, setTarget] = useState<string | null>(null);
	const { registerHost, registeringId, error, clearError } = useRegisterHost();
	const pending = registeringId !== null;

	return (
		<LayerCard data-testid="deleted-hosts-card">
			<LayerCard.Header>
				<h2>Blocked Host IDs</h2>
				<span className="text-basalt-sm text-basalt-muted-foreground">
					{deletedHosts.length} deleted · uploads rejected until re-enabled
				</span>
			</LayerCard.Header>
			<LayerCard.Body className="space-y-basalt-space-lg">
				{error && (
					<p role="alert" className="text-basalt-sm text-basalt-danger">
						{error}
					</p>
				)}
				<div className="divide-y divide-basalt-border">
					{deletedHosts.map((item) => (
						<div
							key={item.host_id}
							className="flex flex-wrap items-center justify-between gap-basalt-space-lg py-3 first:pt-0 last:pb-0"
							data-testid="deleted-host-row"
						>
							<div className="min-w-0">
								<p className="truncate font-mono text-basalt-base font-medium">{item.host_id}</p>
								<p className="text-basalt-sm text-basalt-muted-foreground">
									Deleted {formatLastSeen(item.deleted_at)}
								</p>
							</div>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={pending}
								onClick={() => {
									clearError();
									setTarget(item.host_id);
								}}
							>
								<RotateCcw className="size-3.5" aria-hidden="true" />
								Allow re-registration
							</Button>
						</div>
					))}
				</div>
			</LayerCard.Body>

			<AlertDialog
				open={target !== null}
				onOpenChange={(open) => {
					if (!open && !pending) {
						setTarget(null);
						clearError();
					}
				}}
			>
				<AlertDialogContent
					onEscapeKeyDown={(event) => {
						if (pending) event.preventDefault();
					}}
				>
					<AlertDialogHeader>
						<AlertDialogTitle>Allow {target} to register again?</AlertDialogTitle>
						<AlertDialogDescription>
							Clearing this block lets a new probe with host ID{" "}
							<span className="font-mono">{target}</span> create a fresh host record. Previously
							deleted metrics, webhooks and Connect grants stay deleted.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
						<Button
							disabled={pending || target === null}
							onClick={async () => {
								if (target && (await registerHost(target))) setTarget(null);
							}}
						>
							{pending ? "Enabling…" : "Allow re-registration"}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</LayerCard>
	);
}
