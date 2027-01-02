import type { AlertItem, AllowedPort } from "@bat/shared";
import { Button, Input } from "@nocoo/basalt";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@nocoo/basalt/components/collapsible";
import { LayerCard } from "@nocoo/basalt/components/layer-card";
import { Check, Plus, Radio, Shield, X } from "@nocoo/basalt/icons";
import { useCallback, useMemo, useState } from "react";
import { useSWRConfig } from "swr";

import { deleteAPI, postAPI } from "@/api";
import { useAllowedPorts, useHostTier2 } from "@/hooks";
import { categorizeListening, formatProcess } from "@/lib/listening-ports";

function relativeTime(unixSeconds: number): string {
	const diff = Math.floor(Date.now() / 1000) - unixSeconds;
	if (diff < 60) {
		return "just now";
	}
	if (diff < 3600) {
		return `${Math.floor(diff / 60)}m ago`;
	}
	if (diff < 86400) {
		return `${Math.floor(diff / 3600)}h ago`;
	}
	return `${Math.floor(diff / 86400)}d ago`;
}

function extractAlertingPorts(alerts: AlertItem[]): number[] {
	const ports: number[] = [];
	for (const alert of alerts) {
		if (alert.rule_id !== "public_port" || !alert.message) {
			continue;
		}
		const match = alert.message.match(/Unexpected public ports:\s*(.+)/);
		if (match?.[1]) {
			for (const s of match[1].split(",")) {
				const n = Number(s.trim());
				if (Number.isInteger(n) && n > 0) {
					ports.push(n);
				}
			}
		}
	}
	return ports;
}

interface AllowedPortsPanelProps {
	hostId: string;
	hashedHostId: string;
	hostAlerts: AlertItem[];
}

export function AllowedPortsPanel({ hostId, hashedHostId, hostAlerts }: AllowedPortsPanelProps) {
	const { data: allowedPorts, mutate } = useAllowedPorts(hostId);
	const { data: tier2 } = useHostTier2(hashedHostId);
	const { mutate: globalMutate } = useSWRConfig();
	const [adding, setAdding] = useState(false);
	const [portInput, setPortInput] = useState("");
	const [reasonInput, setReasonInput] = useState("");
	const [quickAllowPort, setQuickAllowPort] = useState<number | null>(null);
	const [quickAllowReason, setQuickAllowReason] = useState("");

	const listening = useMemo(
		() =>
			categorizeListening(tier2?.ports?.listening ?? [], allowedPorts?.map((p) => p.port) ?? []),
		[tier2, allowedPorts],
	);

	const revalidateRelated = useCallback(() => {
		globalMutate("hosts");
		globalMutate("alerts");
		globalMutate("all-allowed-ports");
	}, [globalMutate]);

	const addPort = useCallback(
		async (port: number, reason: string) => {
			setAdding(true);
			try {
				await postAPI<AllowedPort>(`/api/hosts/${hostId}/allowed-ports`, { port, reason });
				await mutate();
				revalidateRelated();
			} catch {
				// TODO: toast
			} finally {
				setAdding(false);
			}
		},
		[hostId, mutate, revalidateRelated],
	);

	const removePort = useCallback(
		async (port: number) => {
			try {
				await deleteAPI(`/api/hosts/${hostId}/allowed-ports/${port}`);
				await mutate();
				revalidateRelated();
			} catch {
				// TODO: toast
			}
		},
		[hostId, mutate, revalidateRelated],
	);

	const handleManualAdd = useCallback(async () => {
		const port = Number(portInput.trim());
		if (!Number.isInteger(port) || port < 1 || port > 65535) {
			return;
		}
		await addPort(port, reasonInput.trim());
		setPortInput("");
		setReasonInput("");
	}, [portInput, reasonInput, addPort]);

	const handleQuickAllow = useCallback(
		async (port: number) => {
			await addPort(port, quickAllowReason.trim());
			setQuickAllowPort(null);
			setQuickAllowReason("");
		},
		[quickAllowReason, addPort],
	);

	const allowedSet = new Set(allowedPorts?.map((p) => p.port) ?? []);
	// Fallback: if tier2 hasn't arrived yet but the worker already raised a
	// public_port alert, surface those ports so quick-allow still works.
	const alertingFallback =
		listening.publicUnallowed.length === 0
			? extractAlertingPorts(hostAlerts).filter((p) => !allowedSet.has(p))
			: [];

	return (
		<LayerCard>
			<LayerCard.Header>
				<h2 className="flex items-center gap-2">
					<Shield className="h-4 w-4" />
					Ports
				</h2>
			</LayerCard.Header>
			<LayerCard.Body>
				<div className="space-y-basalt-layout-sm">
					{(listening.publicUnallowed.length > 0 ||
						listening.publicAllowed.length > 0 ||
						listening.local.length > 0) && (
						<div className="space-y-basalt-space-lg">
							<p className="text-basalt-sm font-medium text-basalt-muted-foreground uppercase tracking-wider flex items-center gap-1">
								<Radio className="h-3 w-3" />
								Listening
							</p>
							{listening.publicUnallowed.length > 0 && (
								<div className="grid min-w-0 grid-cols-1 gap-1">
									{listening.publicUnallowed.map((p) => (
										<div
											key={`pu-${p.port}-${p.bind}-${p.protocol}`}
											className="flex flex-wrap items-center gap-2 text-basalt-md"
										>
											<span className="font-mono font-medium text-basalt-warning w-12 shrink-0">
												{p.port}
											</span>
											<span className="text-basalt-sm text-basalt-muted-foreground font-mono shrink-0">
												{p.bind} {p.protocol}
											</span>
											<span className="text-basalt-sm text-basalt-muted-foreground truncate flex-1">
												{formatProcess(p.process, p.pid)}
											</span>
											{quickAllowPort === p.port ? (
												<div className="flex basis-full items-center gap-2 sm:basis-auto sm:flex-1">
													<Input
														type="text"
														aria-label="Allow port reason"
														placeholder="Reason (optional)…"
														value={quickAllowReason}
														onChange={(e) => setQuickAllowReason(e.target.value)}
														onKeyDown={(e) => {
															if (e.key === "Enter") {
																e.preventDefault();
																handleQuickAllow(p.port);
															}
															if (e.key === "Escape") {
																setQuickAllowPort(null);
																setQuickAllowReason("");
															}
														}}
														disabled={adding}
														size="sm"
														className="flex-1 min-w-0"
														maxLength={200}
													/>
													<Button
														type="button"
														onClick={() => handleQuickAllow(p.port)}
														disabled={adding}
														size="sm"
													>
														Allow
													</Button>
													<Button
														type="button"
														onClick={() => {
															setQuickAllowPort(null);
															setQuickAllowReason("");
														}}
														size="icon-sm"
														variant="ghost"
														aria-label="Cancel allow port"
														disabled={adding}
													>
														<X className="h-3 w-3" />
													</Button>
												</div>
											) : (
												<Button
													type="button"
													onClick={() => {
														setQuickAllowPort(p.port);
														setQuickAllowReason("");
													}}
													size="sm"
													variant="ghost"
												>
													<Plus className="h-3 w-3" />
													Allow
												</Button>
											)}
										</div>
									))}
								</div>
							)}
							{listening.publicAllowed.length > 0 && (
								<div className="grid min-w-0 grid-cols-1 gap-1">
									{listening.publicAllowed.map((p) => (
										<div
											key={`pa-${p.port}-${p.bind}-${p.protocol}`}
											className="flex items-center gap-2 text-basalt-md text-basalt-muted-foreground"
										>
											<Check className="h-3 w-3 text-basalt-success shrink-0" />
											<span className="font-mono w-10 shrink-0">{p.port}</span>
											<span className="text-basalt-sm font-mono shrink-0">
												{p.bind} {p.protocol}
											</span>
											<span className="text-basalt-sm truncate">
												{formatProcess(p.process, p.pid)}
											</span>
										</div>
									))}
								</div>
							)}
							{listening.local.length > 0 && (
								<Collapsible>
									<CollapsibleTrigger>Local-only ({listening.local.length})</CollapsibleTrigger>
									<CollapsibleContent unstyled>
										<div className="mt-2 grid min-w-0 grid-cols-1 gap-1 pl-4">
											{listening.local.map((p) => (
												<div
													key={`lo-${p.port}-${p.bind}-${p.protocol}`}
													className="flex items-center gap-2 text-basalt-sm text-basalt-muted-foreground"
												>
													<span className="font-mono w-10 shrink-0">{p.port}</span>
													<span className="font-mono shrink-0">
														{p.bind} {p.protocol}
													</span>
													<span className="truncate">{formatProcess(p.process, p.pid)}</span>
												</div>
											))}
										</div>
									</CollapsibleContent>
								</Collapsible>
							)}
						</div>
					)}

					{alertingFallback.length > 0 && (
						<div className="space-y-2">
							<p className="text-basalt-sm font-medium text-basalt-muted-foreground uppercase tracking-wider">
								Unexpected Ports
							</p>
							{alertingFallback.map((port) => (
								<div key={port}>
									<div className="flex flex-wrap items-center gap-2 text-basalt-md">
										<span className="font-mono font-medium text-basalt-warning">{port}</span>
										{quickAllowPort === port ? (
											<div className="flex basis-full items-center gap-2 sm:basis-auto sm:flex-1">
												<Input
													type="text"
													aria-label="Allow port reason"
													placeholder="Reason (optional)…"
													value={quickAllowReason}
													onChange={(e) => setQuickAllowReason(e.target.value)}
													onKeyDown={(e) => {
														if (e.key === "Enter") {
															e.preventDefault();
															handleQuickAllow(port);
														}
														if (e.key === "Escape") {
															setQuickAllowPort(null);
															setQuickAllowReason("");
														}
													}}
													disabled={adding}
													size="sm"
													className="flex-1 min-w-0"
													maxLength={200}
												/>
												<Button
													type="button"
													onClick={() => handleQuickAllow(port)}
													disabled={adding}
													size="sm"
												>
													Allow
												</Button>
												<Button
													type="button"
													onClick={() => {
														setQuickAllowPort(null);
														setQuickAllowReason("");
													}}
													size="icon-sm"
													variant="ghost"
													aria-label="Cancel allow port"
													disabled={adding}
												>
													<X className="h-3 w-3" />
												</Button>
											</div>
										) : (
											<Button
												type="button"
												onClick={() => {
													setQuickAllowPort(port);
													setQuickAllowReason("");
												}}
												size="sm"
												variant="ghost"
											>
												<Plus className="h-3 w-3" />
												Allow
											</Button>
										)}
									</div>
								</div>
							))}
						</div>
					)}

					{allowedPorts && allowedPorts.length > 0 && (
						<div className="space-y-basalt-space-lg">
							<p className="text-basalt-sm font-medium text-basalt-muted-foreground uppercase tracking-wider">
								Allowlist
							</p>
							<div className="grid min-w-0 grid-cols-1 gap-y-basalt-space-sm">
								{allowedPorts.map((entry) => (
									<div
										key={entry.port}
										className="flex items-center justify-between gap-basalt-space-lg text-basalt-md"
									>
										<div className="flex min-w-0 items-center gap-basalt-space-lg">
											<span className="w-12 shrink-0 font-mono font-medium tabular-nums">
												{entry.port}
											</span>
											{entry.reason && (
												<span
													className="truncate text-basalt-muted-foreground"
													title={entry.reason}
												>
													{entry.reason}
												</span>
											)}
										</div>
										<div className="flex shrink-0 items-center gap-basalt-space-sm">
											<span className="text-basalt-sm text-basalt-muted-foreground tabular-nums">
												{relativeTime(entry.created_at)}
											</span>
											<Button
												type="button"
												onClick={() => removePort(entry.port)}
												size="icon-sm"
												variant="ghost"
												aria-label={`Remove port ${entry.port} from allowlist`}
												title="Remove from allowlist"
											>
												<X className="h-3.5 w-3.5" />
											</Button>
										</div>
									</div>
								))}
							</div>
						</div>
					)}

					<div className="flex items-center gap-basalt-space-lg">
						<Input
							type="number"
							size="sm"
							placeholder="Port"
							value={portInput}
							onChange={(e) => setPortInput(e.target.value)}
							disabled={adding}
							className="w-20 font-mono"
							aria-label="Port"
							min={1}
							max={65535}
						/>
						<Input
							type="text"
							size="sm"
							placeholder="Reason…"
							value={reasonInput}
							onChange={(e) => setReasonInput(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									handleManualAdd();
								}
							}}
							disabled={adding}
							className="flex-1 min-w-0"
							aria-label="Port reason"
							maxLength={200}
						/>
						<Button
							type="button"
							size="sm"
							onClick={handleManualAdd}
							disabled={adding || !portInput.trim()}
						>
							Add
						</Button>
					</div>
				</div>
			</LayerCard.Body>
		</LayerCard>
	);
}
