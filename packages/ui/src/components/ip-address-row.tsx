import { Button } from "@nocoo/basalt/components/button";
import { Check, Copy, TriangleAlert } from "@nocoo/basalt/icons";
import { Fragment, useEffect, useRef, useState } from "react";

import { abbreviateAddress } from "../lib/ip-abbreviation";

type CopyState = "idle" | "copied" | "failed";

const FEEDBACK_MS = 1400;

export function IpAddressRow({
	label,
	value,
	alignment = "left",
}: {
	label?: string;
	value: string | null | undefined;
	alignment?: "left" | "right";
}) {
	const [state, setState] = useState<CopyState>("idle");
	const [announcement, setAnnouncement] = useState("");
	const [request, setRequest] = useState<{ id: number; message: string } | null>(null);
	const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (feedbackTimer.current !== null) {
				clearTimeout(feedbackTimer.current);
				feedbackTimer.current = null;
			}
		};
	}, []);

	useEffect(() => {
		if (!request) {
			return;
		}
		setAnnouncement("");
		const id = setTimeout(() => setAnnouncement(request.message), 0);
		return () => clearTimeout(id);
	}, [request]);

	if (!value) {
		return null;
	}
	const address = value;

	function restartFeedback(next: CopyState) {
		if (feedbackTimer.current !== null) {
			clearTimeout(feedbackTimer.current);
		}
		setState(next);
		feedbackTimer.current = setTimeout(() => {
			setState("idle");
			feedbackTimer.current = null;
		}, FEEDBACK_MS);
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(address);
			restartFeedback("copied");
			setRequest((previous) => ({
				id: (previous?.id ?? 0) + 1,
				message: `Address copied: ${address}`,
			}));
		} catch {
			restartFeedback("failed");
			setRequest((previous) => ({
				id: (previous?.id ?? 0) + 1,
				message: `Could not copy address: ${address}`,
			}));
		}
	}

	return (
		<Fragment>
			<div
				className={`group relative flex min-h-basalt-6 max-w-full items-center gap-basalt-space-lg ${alignment === "right" ? "w-full justify-between" : "w-fit"}`}
				data-testid="ip-address-row"
				data-state={state}
				data-alignment={alignment}
			>
				{label ? (
					<span
						className={`shrink-0 text-basalt-muted-foreground ${
							alignment === "right" ? "text-basalt-sm" : "font-mono text-basalt-xs"
						}`}
					>
						{label}
					</span>
				) : null}
				<span
					className={`relative min-w-0 shrink overflow-hidden whitespace-nowrap font-mono text-basalt-md text-basalt-foreground tabular-nums ${
						// The copy button owns the row end only while it is visible.
						state === "idle"
							? "pr-0 group-hover:pr-basalt-control-sm group-focus-within:pr-basalt-control-sm"
							: "pr-basalt-control-sm"
					} ${alignment === "right" ? "ml-auto text-right" : "text-left"}`}
					data-testid="ip-address-row-value"
					title={address}
				>
					{abbreviateAddress(address)}
				</span>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					onClick={() => void copy()}
					title={address}
					aria-label={`Copy address ${address}`}
					data-testid="ip-address-row-copy"
					data-state={state}
					className={`absolute right-0 top-1/2 -translate-y-1/2 text-basalt-muted-foreground transition-opacity duration-basalt-normal ease-basalt group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none ${
						state === "idle" ? "opacity-0" : "opacity-100"
					}`}
				>
					{state === "copied" ? (
						<Check
							aria-hidden="true"
							className="size-basalt-icon text-basalt-success animate-fade-up motion-reduce:animate-none"
							strokeWidth={2}
						/>
					) : state === "failed" ? (
						<TriangleAlert
							aria-hidden="true"
							className="size-basalt-icon text-basalt-warning animate-fade-up motion-reduce:animate-none"
							strokeWidth={2}
						/>
					) : (
						<Copy aria-hidden="true" className="size-basalt-icon" strokeWidth={1.5} />
					)}
				</Button>
			</div>
			<span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
				{announcement}
			</span>
		</Fragment>
	);
}
